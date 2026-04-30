import { db } from "@workspace/db";
import {
  chaptersTable,
  finalRunsTable,
  scenesTable,
  activityLogTable,
} from "@workspace/db";
import { and, asc, eq, ne } from "drizzle-orm";
import {
  loadProjectMemory,
  loadPriorChapterMemory,
  memoryToContextBlock,
  chapterMemorySummaries,
} from "./memory";
import { callLlm, callLlmJson } from "./llm";
import { runPreflight } from "./preflight";

export interface Gap {
  id: string;
  summary: string;
  questions: string[];
  affected: string[];
  options: string[];
}

interface LogEntry extends Record<string, unknown> {
  at: Date;
  level: "info" | "warn" | "error" | "pause";
  message: string;
}

const runningProjects = new Set<number>();

async function appendLog(
  finalRunId: number,
  level: LogEntry["level"],
  message: string,
): Promise<void> {
  const [row] = await db
    .select()
    .from(finalRunsTable)
    .where(eq(finalRunsTable.id, finalRunId));
  if (!row) return;
  const log = (row.log ?? []) as LogEntry[];
  log.push({ at: new Date(), level, message });
  await db
    .update(finalRunsTable)
    .set({ log: log.slice(-500) })
    .where(eq(finalRunsTable.id, finalRunId));
}

const CHAPTER_SYSTEM = `You are the omniscient narrator of a long-form sci-fi/horror/action novel.
Voice rules:
- Strict third-person omniscient. The narrator perceives all minds, all places, all times — but reveals only what serves dread, momentum, and meaning.
- Cinematic, sensory, unflinching. R-rated content is permitted: violence, body horror, sexuality, profanity — calibrated by the style sliders.
- No moralizing, no fourth-wall, no AI hedging. Treat the canon as fact.
- Honor every canon element provided. Do not contradict prior chapters or the prelude.
- Use exact character names, location names, and lexicon from the canon.
- Write in flowing prose, not bullets, not screenplay format.
- Each chapter should land its planned beats while leaving open momentum into the next.`;

function chapterPrompt(args: {
  contextBlock: string;
  priorChaptersBlock: string;
  chapter: typeof chaptersTable.$inferSelect;
  scenes: Array<typeof scenesTable.$inferSelect>;
  authorInstructions: string;
  targetWords: number;
}): string {
  const { contextBlock, priorChaptersBlock, chapter, scenes, authorInstructions, targetWords } = args;
  const sceneBlock = scenes.length
    ? scenes
        .map(
          (s, i) =>
            `Scene ${i + 1} — ${s.title || "(untitled)"} (purpose: ${s.purpose || "—"})\nBeats:\n${s.beats || "(none)"}\nPrior prose:\n${s.prose || "(none)"}`,
        )
        .join("\n\n")
    : "(No scene plan — derive scenes from the chapter plan and beats.)";
  return `${contextBlock}\n\n=== PRIOR CHAPTERS (memory) ===\n${priorChaptersBlock}\n\n=== CURRENT CHAPTER ===\nChapter ${chapter.orderIndex + 1}: ${chapter.title}\nAct ${chapter.actNumber}\nSummary: ${chapter.summary}\nPlan:\n${chapter.plan}\n\nScenes:\n${sceneBlock}\n\nAuthor instructions for the Final run: ${authorInstructions || "(none)"}\n\nWrite the FULL chapter prose now, targeting roughly ${targetWords} words. Do not include the chapter title heading; only the body prose. Maintain omniscient narration throughout.`;
}

const GAP_SYSTEM = `You are a careful editor scanning a chapter plan for blocking gaps before drafting.
A "gap" is a piece of essential information the narrator would need to invent without canon support.
Return JSON: { "hasGap": boolean, "gap": { "summary": string, "questions": string[], "affected": string[], "options": string[] } }
Return hasGap=false if no real blocker exists. Be conservative — a gap pause interrupts the author.`;

async function detectGap(
  contextBlock: string,
  chapter: typeof chaptersTable.$inferSelect,
  scenes: Array<typeof scenesTable.$inferSelect>,
  userId?: string,
): Promise<Gap | null> {
  if (!chapter.plan?.trim() && !chapter.summary?.trim() && scenes.length === 0) {
    return {
      id: `gap-empty-${chapter.id}`,
      summary: `Chapter ${chapter.orderIndex + 1} "${chapter.title}" has no plan, summary, or scenes.`,
      questions: ["What should happen in this chapter?", "Which characters drive it?", "Where does it take place?"],
      affected: [`chapter:${chapter.id}`],
      options: [
        "Skip this chapter for now",
        "Auto-improvise from canon (loose)",
        "Write a one-paragraph plan and continue",
      ],
    };
  }
  try {
    const prompt = `CANON CONTEXT:\n${contextBlock.slice(0, 30000)}\n\nCHAPTER ${chapter.orderIndex + 1}: ${chapter.title}\nSummary: ${chapter.summary}\nPlan:\n${chapter.plan}\nScenes: ${scenes.length}\n\nIs there a blocking gap?`;
    const result = await callLlmJson<{ hasGap: boolean; gap?: Omit<Gap, "id"> }>({
      system: GAP_SYSTEM,
      user: prompt,
      tier: "fast",
      maxTokens: 1024,
      temperature: 0.1,
      projectId: chapter.projectId,
      userId,
    });
    if (result.hasGap && result.gap) {
      return {
        id: `gap-${chapter.id}-${Date.now()}`,
        summary: result.gap.summary ?? "Unspecified gap.",
        questions: result.gap.questions ?? [],
        affected: result.gap.affected ?? [`chapter:${chapter.id}`],
        options: result.gap.options ?? ["Continue anyway", "Skip chapter"],
      };
    }
  } catch {
    /* ignore */
  }
  return null;
}

async function chapterMemorySummary(
  text: string,
  projectId: number,
  userId?: string,
): Promise<string> {
  if (!text.trim()) return "";
  const trimmed = text.length > 14000 ? text.slice(-14000) : text;
  try {
    return await callLlm({
      system: "You distill chapter prose into a concise omniscient memory note: events that occurred, characters present, what changed, what was hinted, what was set up. Return ~200 words of plain prose, no headings.",
      user: trimmed,
      tier: "fast",
      maxTokens: 600,
      temperature: 0.2,
      projectId,
      userId,
    });
  } catch {
    return text.slice(0, 800);
  }
}

async function logActivity(projectId: number, label: string): Promise<void> {
  try {
    await db.insert(activityLogTable).values({ projectId, kind: "final-run", label });
  } catch {
    /* ignore */
  }
}

export async function getOrCreateFinalRun(projectId: number) {
  const [existing] = await db
    .select()
    .from(finalRunsTable)
    .where(eq(finalRunsTable.projectId, projectId));
  if (existing) return existing;
  const [created] = await db
    .insert(finalRunsTable)
    .values({ projectId, status: "idle" })
    .returning();
  return created!;
}

export async function startFinalRun(
  projectId: number,
  options: { ignoreNonBlocking?: boolean; instructions?: string },
) {
  const preflight = await runPreflight(projectId);
  const blocking = preflight.findings.filter((f) => f.severity === "blocking");
  if (blocking.length > 0) {
    const run = await getOrCreateFinalRun(projectId);
    await db
      .update(finalRunsTable)
      .set({
        status: "preflight",
        log: [
          ...((run.log ?? []) as LogEntry[]),
          {
            at: new Date(),
            level: "error",
            message: `Preflight blocked: ${blocking.length} blocking issue(s).`,
          },
        ],
      })
      .where(eq(finalRunsTable.id, run.id));
    const [updated] = await db.select().from(finalRunsTable).where(eq(finalRunsTable.id, run.id));
    return updated!;
  }

  const run = await getOrCreateFinalRun(projectId);
  const totalChapters = (
    await db
      .select()
      .from(chaptersTable)
      .where(
        and(eq(chaptersTable.projectId, projectId), ne(chaptersTable.status, "skipped")),
      )
  ).length;

  await db
    .update(finalRunsTable)
    .set({
      status: "running",
      currentChapterIndex: 0,
      totalChapters,
      gap: null,
      instructions: options.instructions ?? "",
      log: [
        {
          at: new Date(),
          level: "info",
          message: `Final run started. ${totalChapters} chapters queued.${options.ignoreNonBlocking ? " (Ignoring non-blocking findings.)" : ""}`,
        },
      ],
    })
    .where(eq(finalRunsTable.id, run.id));

  await logActivity(projectId, "Final run started");
  void runFinalLoop(projectId).catch(async (err) => {
    await appendLog(run.id, "error", `Runner crashed: ${err?.message ?? "unknown"}`);
    await db
      .update(finalRunsTable)
      .set({ status: "error" })
      .where(eq(finalRunsTable.id, run.id));
    runningProjects.delete(projectId);
  });
  const [updated] = await db.select().from(finalRunsTable).where(eq(finalRunsTable.id, run.id));
  return updated!;
}

async function runFinalLoop(projectId: number): Promise<void> {
  if (runningProjects.has(projectId)) return;
  runningProjects.add(projectId);
  try {
    const [run0] = await db.select().from(finalRunsTable).where(eq(finalRunsTable.projectId, projectId));
    if (!run0) return;
    const runId = run0.id;

    const mem = await loadProjectMemory(projectId);
    if (!mem) {
      await appendLog(runId, "error", "Project memory failed to load.");
      await db.update(finalRunsTable).set({ status: "error" }).where(eq(finalRunsTable.id, runId));
      return;
    }
    const ownerId = mem.project.ownerId ?? undefined;
    const contextBlock = memoryToContextBlock(mem);

    const chapters = await db
      .select()
      .from(chaptersTable)
      .where(
        and(eq(chaptersTable.projectId, projectId), ne(chaptersTable.status, "skipped")),
      )
      .orderBy(asc(chaptersTable.orderIndex));

    const wordsPerChapter = Math.max(
      1500,
      Math.min(
        7000,
        Math.round((mem.project.targetWordCount || 100000) / Math.max(chapters.length, 1)),
      ),
    );

    for (let i = 0; i < chapters.length; i++) {
      const chapter = chapters[i]!;

      // Re-read run between chapters to detect pause/cancel
      const [latest] = await db.select().from(finalRunsTable).where(eq(finalRunsTable.id, runId));
      if (!latest || latest.status === "cancelled" || latest.status === "paused") {
        return;
      }

      await db
        .update(finalRunsTable)
        .set({ currentChapterIndex: i })
        .where(eq(finalRunsTable.id, runId));

      // Skip already-final chapters
      if (chapter.status === "final" || chapter.status === "approved") {
        await appendLog(runId, "info", `Chapter ${i + 1} already final — skipping.`);
        continue;
      }

      const scenes = await db
        .select()
        .from(scenesTable)
        .where(eq(scenesTable.chapterId, chapter.id))
        .orderBy(asc(scenesTable.orderIndex));

      // Gap detection
      const gap = await detectGap(contextBlock, chapter, scenes, ownerId);
      if (gap) {
        await db
          .update(finalRunsTable)
          .set({
            status: "paused",
            gap: gap as unknown as Record<string, unknown>,
            log: [
              ...((latest.log ?? []) as LogEntry[]),
              { at: new Date(), level: "pause", message: `Paused on chapter ${i + 1}: ${gap.summary}` },
            ],
          })
          .where(eq(finalRunsTable.id, runId));
        return;
      }

      const priorChapters = await loadPriorChapterMemory(projectId, chapter.orderIndex, 3);
      const priorChaptersBlock = chapterMemorySummaries(priorChapters);

      await appendLog(runId, "info", `Drafting chapter ${i + 1}: ${chapter.title}…`);

      const prose = await callLlm({
        system: CHAPTER_SYSTEM,
        user: chapterPrompt({
          contextBlock,
          priorChaptersBlock,
          chapter,
          scenes,
          authorInstructions: latest.instructions ?? "",
          targetWords: wordsPerChapter,
        }),
        tier: "quality",
        maxTokens: Math.max(4096, Math.round(wordsPerChapter * 1.6)),
        temperature: 0.85,
        projectId,
        userId: ownerId,
      });

      const memorySummary = await chapterMemorySummary(prose, projectId, ownerId);

      await db
        .update(chaptersTable)
        .set({
          manuscript: prose,
          memorySummary,
          status: "final",
          wordCount: prose.split(/\s+/).filter(Boolean).length,
          lastAiTouchedAt: new Date(),
        })
        .where(eq(chaptersTable.id, chapter.id));

      await appendLog(runId, "info", `Chapter ${i + 1} complete (${prose.split(/\s+/).length} words).`);
    }

    await db
      .update(finalRunsTable)
      .set({ status: "completed", currentChapterIndex: chapters.length, gap: null })
      .where(eq(finalRunsTable.id, runId));
    await appendLog(runId, "info", "Final run completed.");
    await logActivity(projectId, "Final run completed");
  } finally {
    runningProjects.delete(projectId);
  }
}

export async function resolveGap(projectId: number, resolution: string, choice?: string) {
  const run = await getOrCreateFinalRun(projectId);
  const note = [choice && `Chose: ${choice}`, resolution && `Note: ${resolution}`]
    .filter(Boolean)
    .join(" — ");
  await db
    .update(finalRunsTable)
    .set({
      status: "running",
      gap: null,
      instructions: `${run.instructions}\nGap resolution: ${note}`.slice(0, 8000),
      log: [
        ...((run.log ?? []) as LogEntry[]),
        { at: new Date(), level: "info", message: `Gap resolved. Resuming. ${note}` },
      ],
    })
    .where(eq(finalRunsTable.id, run.id));
  void runFinalLoop(projectId).catch(async (err) => {
    await appendLog(run.id, "error", `Runner crashed: ${err?.message ?? "unknown"}`);
    await db.update(finalRunsTable).set({ status: "error" }).where(eq(finalRunsTable.id, run.id));
    runningProjects.delete(projectId);
  });
  const [updated] = await db.select().from(finalRunsTable).where(eq(finalRunsTable.id, run.id));
  return updated!;
}

export async function cancelFinalRun(projectId: number) {
  const run = await getOrCreateFinalRun(projectId);
  await db
    .update(finalRunsTable)
    .set({
      status: "cancelled",
      gap: null,
      log: [
        ...((run.log ?? []) as LogEntry[]),
        { at: new Date(), level: "warn", message: "Final run cancelled by author." },
      ],
    })
    .where(eq(finalRunsTable.id, run.id));
  runningProjects.delete(projectId);
  const [updated] = await db.select().from(finalRunsTable).where(eq(finalRunsTable.id, run.id));
  return updated!;
}

export async function advanceFinalRun(projectId: number) {
  const run = await getOrCreateFinalRun(projectId);
  await db
    .update(finalRunsTable)
    .set({
      currentChapterIndex: run.currentChapterIndex + 1,
      log: [
        ...((run.log ?? []) as LogEntry[]),
        { at: new Date(), level: "info", message: `Author advanced past chapter ${run.currentChapterIndex + 1}.` },
      ],
    })
    .where(eq(finalRunsTable.id, run.id));
  if (run.status === "running" || run.status === "paused") {
    await db
      .update(finalRunsTable)
      .set({ status: "running", gap: null })
      .where(eq(finalRunsTable.id, run.id));
    void runFinalLoop(projectId);
  }
  const [updated] = await db.select().from(finalRunsTable).where(eq(finalRunsTable.id, run.id));
  return updated!;
}
