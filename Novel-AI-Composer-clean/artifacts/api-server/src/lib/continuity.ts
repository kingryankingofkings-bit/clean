import {
  db,
  chaptersTable,
  scenesTable,
  continuityWarningsTable,
  infoDumpsTable,
  infoDumpDigestsTable,
} from "@workspace/db";
import { eq, asc, inArray, sql } from "drizzle-orm";
import { loadProjectMemory } from "./memory";
import { callLlmJson } from "./llm";

interface ScannerWarning {
  kind: string;
  severity: "blocking" | "important" | "suggestion";
  title: string;
  body: string;
  relatedIds?: string[];
}

const SYSTEM = `You are the continuity guardian for a long-form omniscient sci-fi/horror novel.
You read the canon (story bible, characters, locations, timeline, plot architecture, prelude) and the drafted manuscript.
You return a JSON array of continuity warnings ONLY for real, specific issues you can point to in the manuscript.
Do not invent warnings to look thorough; if the manuscript is clean, return an empty array.`;

const AUDIT_SYSTEM = `You are the continuity auditor for a long-form omniscient sci-fi/horror novel.
Run a full chronological / situational / location-based / character-based audit across ALL the author's writings:
- All drafted chapter manuscripts
- All drafted scene prose
- All raw "info dumps" the author has captured
- The chronological digest the author compiled from those dumps
Compare against canon (story bible, world, prelude, plot architecture, characters, locations, timeline events).
Classify every issue with one of: chronological | situational | location | character | other.
Return a JSON array of warnings; empty if there is nothing to flag. Quote specific contradictions, do NOT invent.`;

export async function runContinuityScan(
  projectId: number,
  userId?: string,
): Promise<void> {
  const mem = await loadProjectMemory(projectId);
  if (!mem) return;

  const chapters = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.projectId, projectId))
    .orderBy(asc(chaptersTable.orderIndex));

  const draftedManuscript = chapters
    .filter((c) => c.manuscript.trim().length > 0)
    .map(
      (c) =>
        `=== Chapter ${c.orderIndex + 1}: ${c.title} ===\n${c.manuscript.slice(0, 6000)}`,
    )
    .join("\n\n")
    .slice(0, 80000);

  if (!draftedManuscript) {
    await db.delete(continuityWarningsTable).where(eq(continuityWarningsTable.projectId, projectId));
    return;
  }

  const canonBlock = JSON.stringify({
    storyBible: mem.storyBible,
    world: mem.world,
    prelude: mem.prelude,
    plot: mem.plot,
    characters: mem.characters.map((c) => ({
      id: c.id,
      name: c.name,
      summary: c.summary,
    })),
    timeline: mem.timelineEvents.map((e) => ({
      title: e.title,
      year: e.year,
      quarter: e.quarter,
    })),
  }).slice(0, 40000);

  const prompt = `CANON:\n${canonBlock}\n\nMANUSCRIPT:\n${draftedManuscript}\n\nReturn JSON: { "warnings": [{ "kind": "character|timeline|location|plot|world|tone|other", "severity": "blocking|important|suggestion", "title": "<short>", "body": "<specific paragraph quoting the contradiction>", "relatedIds": ["chapter:<id>"] }] }`;

  let parsed: { warnings: ScannerWarning[] } = { warnings: [] };
  try {
    parsed = await callLlmJson<{ warnings: ScannerWarning[] }>({
      system: SYSTEM,
      user: prompt,
      tier: "default",
      maxTokens: 4096,
      temperature: 0.2,
      projectId,
      userId,
    });
  } catch {
    parsed = { warnings: [] };
  }

  // Replace existing scan results (keep manually resolved ones)
  await db
    .delete(continuityWarningsTable)
    .where(eq(continuityWarningsTable.projectId, projectId));

  if (parsed.warnings?.length) {
    await db.insert(continuityWarningsTable).values(
      parsed.warnings.map((w) => ({
        projectId,
        kind: w.kind ?? "other",
        severity: w.severity ?? "important",
        title: (w.title ?? "Continuity issue").slice(0, 250),
        body: w.body ?? "",
        relatedIds: Array.isArray(w.relatedIds) ? w.relatedIds : [],
        status: "open" as const,
      })),
    );
  }
}

export async function runContinuityAudit(
  projectId: number,
  userId?: string,
): Promise<void> {
  const mem = await loadProjectMemory(projectId);
  if (!mem) return;

  const chapters = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.projectId, projectId))
    .orderBy(asc(chaptersTable.orderIndex));

  const chapterIds = chapters.map((c) => c.id);
  const scenes = chapterIds.length
    ? await db
        .select()
        .from(scenesTable)
        .where(inArray(scenesTable.chapterId, chapterIds))
        .orderBy(asc(scenesTable.chapterId), asc(scenesTable.orderIndex))
    : [];

  const dumps = await db
    .select()
    .from(infoDumpsTable)
    .where(eq(infoDumpsTable.projectId, projectId))
    .orderBy(asc(infoDumpsTable.createdAt));

  const [digest] = await db
    .select()
    .from(infoDumpDigestsTable)
    .where(eq(infoDumpDigestsTable.projectId, projectId));

  const manuscriptBlock = chapters
    .filter((c) => c.manuscript.trim().length > 0)
    .map(
      (c) =>
        `=== Chapter ${c.orderIndex + 1}: ${c.title} ===\n${c.manuscript.slice(0, 6000)}`,
    )
    .join("\n\n")
    .slice(0, 60000);

  const sceneBlock = scenes
    .filter((s) => s.prose.trim().length > 0)
    .map(
      (s) =>
        `--- Scene #${s.id} (chapter ${s.chapterId}): ${s.title} ---\n${s.prose.slice(0, 3000)}`,
    )
    .join("\n\n")
    .slice(0, 30000);

  const dumpBlock = dumps
    .map((d) => {
      const when = d.occurredAt
        ? `[${d.occurredAt.toISOString().slice(0, 10)}]`
        : `[undated]`;
      return `${when} ${d.title || "(untitled)"}: ${d.content.slice(0, 2000)}`;
    })
    .join("\n\n")
    .slice(0, 20000);

  if (!manuscriptBlock && !sceneBlock && !dumpBlock) {
    await db
      .delete(continuityWarningsTable)
      .where(eq(continuityWarningsTable.projectId, projectId));
    return;
  }

  const canonBlock = JSON.stringify({
    storyBible: mem.storyBible,
    world: mem.world,
    prelude: mem.prelude,
    plot: mem.plot,
    characters: mem.characters.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      summary: c.summary,
      content: c.content,
    })),
    locations: mem.locations.map((l) => ({
      id: l.id,
      name: l.name,
      region: l.region,
      summary: l.summary,
    })),
    timeline: mem.timelineEvents.map((e) => ({
      id: e.id,
      title: e.title,
      year: e.year,
      quarter: e.quarter,
      finerDate: e.finerDate,
      summary: e.summary,
    })),
    digest: digest
      ? { narrative: digest.narrative, facts: digest.facts }
      : null,
  }).slice(0, 60000);

  const prompt = `CANON:\n${canonBlock}\n\nMANUSCRIPT (chapters):\n${manuscriptBlock || "(no chapter prose)"}\n\nSCENES (drafts):\n${sceneBlock || "(no scene prose)"}\n\nINFO DUMPS:\n${dumpBlock || "(no info dumps)"}\n\nReturn JSON: { "warnings": [{ "kind": "chronological|situational|location|character|other", "severity": "blocking|important|suggestion", "title": "<short>", "body": "<specific contradiction with quoted snippets>", "relatedIds": ["chapter:<id>" | "scene:<id>" | "info-dump:<id>" | "character:<id>" | "location:<id>" | "timeline:<id>"] }] }`;

  let parsed: { warnings: ScannerWarning[] } = { warnings: [] };
  try {
    parsed = await callLlmJson<{ warnings: ScannerWarning[] }>({
      system: AUDIT_SYSTEM,
      user: prompt,
      tier: "quality",
      maxTokens: 6000,
      temperature: 0.15,
      projectId,
      userId,
    });
  } catch {
    parsed = { warnings: [] };
  }

  const allowed = new Set([
    "chronological",
    "situational",
    "location",
    "character",
    "other",
  ]);

  await db
    .delete(continuityWarningsTable)
    .where(eq(continuityWarningsTable.projectId, projectId));

  if (parsed.warnings?.length) {
    await db.insert(continuityWarningsTable).values(
      parsed.warnings.map((w) => ({
        projectId,
        kind: allowed.has(w.kind) ? w.kind : "other",
        severity: w.severity ?? "important",
        title: (w.title ?? "Continuity issue").slice(0, 250),
        body: w.body ?? "",
        relatedIds: Array.isArray(w.relatedIds) ? w.relatedIds : [],
        status: "open" as const,
      })),
    );
  }
}

const CHAPTER_AUDIT_SYSTEM = `You are the continuity guardian auditing a single chapter that was just drafted.
You compare ONLY this chapter's manuscript against canon (story bible, world, characters, locations, timeline) and prior chapter summaries.
Classify each issue with one of: chronological | situational | location | character | other.
Return a JSON array of warnings; empty if the chapter is clean. Quote specific contradictions; do NOT invent issues.`;

export async function runChapterAudit(
  projectId: number,
  chapterId: number,
  userId?: string,
): Promise<{ warnings: typeof continuityWarningsTable.$inferSelect[] }> {
  const [chapter] = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.id, chapterId));
  if (!chapter || chapter.projectId !== projectId) {
    return { warnings: [] };
  }
  const manuscript = (chapter.manuscript ?? "").trim();
  if (!manuscript) {
    return { warnings: [] };
  }
  const mem = await loadProjectMemory(projectId);
  if (!mem) return { warnings: [] };

  const priorChapters = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.projectId, projectId))
    .orderBy(asc(chaptersTable.orderIndex));
  const priorSummaries = priorChapters
    .filter((c) => c.id !== chapterId && c.orderIndex < chapter.orderIndex)
    .map(
      (c) =>
        `Chapter ${c.orderIndex + 1} (${c.title}): ${(c.summary ?? "").slice(0, 600)}`,
    )
    .join("\n");

  const canonBlock = JSON.stringify({
    storyBible: mem.storyBible,
    world: mem.world,
    prelude: mem.prelude,
    plot: mem.plot,
    characters: mem.characters.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      summary: c.summary,
    })),
    locations: mem.locations.map((l) => ({
      id: l.id,
      name: l.name,
      summary: l.summary,
    })),
    timeline: mem.timelineEvents.map((e) => ({
      id: e.id,
      title: e.title,
      year: e.year,
      finerDate: e.finerDate,
      summary: e.summary,
    })),
  }).slice(0, 50000);

  const prompt = `CANON:\n${canonBlock}\n\nPRIOR CHAPTER SUMMARIES:\n${priorSummaries || "(none)"}\n\nCURRENT CHAPTER (#${chapter.orderIndex + 1} — ${chapter.title}):\n${manuscript.slice(0, 30000)}\n\nReturn JSON: { "warnings": [{ "kind": "chronological|situational|location|character|other", "severity": "blocking|important|suggestion", "title": "<short>", "body": "<specific contradiction with quoted snippets>", "relatedIds": ["chapter:${chapterId}"] }] }. Always include "chapter:${chapterId}" in relatedIds.`;

  let parsed: { warnings: ScannerWarning[] } = { warnings: [] };
  try {
    parsed = await callLlmJson<{ warnings: ScannerWarning[] }>({
      system: CHAPTER_AUDIT_SYSTEM,
      user: prompt,
      tier: "default",
      maxTokens: 3000,
      temperature: 0.15,
      projectId,
      userId,
    });
  } catch {
    parsed = { warnings: [] };
  }

  const allowed = new Set([
    "chronological",
    "situational",
    "location",
    "character",
    "other",
  ]);

  const chapterTag = `chapter:${chapterId}`;
  await db
    .delete(continuityWarningsTable)
    .where(
      sql`${continuityWarningsTable.projectId} = ${projectId} AND ${continuityWarningsTable.relatedIds} @> ${JSON.stringify([chapterTag])}::jsonb`,
    );

  if (parsed.warnings?.length) {
    const rows = parsed.warnings.map((w) => {
      const relatedIds = Array.isArray(w.relatedIds) ? [...w.relatedIds] : [];
      if (!relatedIds.includes(chapterTag)) relatedIds.push(chapterTag);
      return {
        projectId,
        kind: allowed.has(w.kind) ? w.kind : "other",
        severity: w.severity ?? "important",
        title: (w.title ?? "Continuity issue").slice(0, 250),
        body: w.body ?? "",
        relatedIds,
        status: "open" as const,
      };
    });
    const inserted = await db
      .insert(continuityWarningsTable)
      .values(rows)
      .returning();
    return { warnings: inserted };
  }
  return { warnings: [] };
}
