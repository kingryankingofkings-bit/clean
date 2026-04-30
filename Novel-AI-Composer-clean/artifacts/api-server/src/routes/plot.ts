import { Router, type IRouter } from "express";
import {
  GetPlotArchitectureParams,
  UpdatePlotArchitectureParams,
  UpdatePlotArchitectureBody,
  ListPlotlinesParams,
  CreatePlotlineParams,
  CreatePlotlineBody,
  UpdatePlotlineParams,
  UpdatePlotlineBody,
  DeletePlotlineParams,
  ListChaptersParams,
  CreateChapterParams,
  CreateChapterBody,
  GetChapterParams,
  UpdateChapterParams,
  UpdateChapterBody,
  DeleteChapterParams,
  ListScenesParams,
  CreateSceneParams,
  CreateSceneBody,
  UpdateSceneParams,
  UpdateSceneBody,
  DeleteSceneParams,
  GenerateChapterDraftParams,
  GenerateChapterDraftBody,
  AuditChapterParams,
  ContinueFromHereParams,
  ContinueFromHereBody,
  GenerateBeatSheetParams,
  GenerateBeatSheetBody,
  RewritePassageVariantsParams,
  RewritePassageVariantsBody,
} from "@workspace/api-zod";
import {
  db,
  plotArchitecturesTable,
  plotlinesTable,
  chaptersTable,
  scenesTable,
} from "@workspace/db";
import { asc, eq, max } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { callLlm, callLlmJson } from "../lib/llm";
import { runChapterAudit } from "../lib/continuity";
import {
  loadProjectMemory,
  loadPriorChapterMemory,
  loadChapterScenes,
  memoryToContextBlock,
  chapterMemorySummaries,
} from "../lib/memory";
import {
  buildContinuePrompt,
  buildBeatSheetPrompt,
  buildRewriteVariantsPrompt,
  buildCraftContext,
  OMNISCIENT_VOICE_LINE,
} from "../lib/manuscript-craft";

const router: IRouter = Router();

router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
    const user = req.user as { id?: string } | undefined;
    if (!user?.id) return null;
    return loadOwnedProject(user.id, projectId);
  }

// ========== PLOT ARCHITECTURE ==========
router.get("/projects/:id/plot", async (req, res) => {
  const { id } = GetPlotArchitectureParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [row] = await db
    .select()
    .from(plotArchitecturesTable)
    .where(eq(plotArchitecturesTable.projectId, id));
  res.json({ projectId: id, content: row?.content ?? {} });
});

router.patch("/projects/:id/plot", async (req, res) => {
  const { id } = UpdatePlotArchitectureParams.parse(req.params);
  const body = UpdatePlotArchitectureBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [existing] = await db
    .select()
    .from(plotArchitecturesTable)
    .where(eq(plotArchitecturesTable.projectId, id));
  const merged = { ...((existing?.content as object) ?? {}), ...(body.content as object) };
  if (existing) {
    await db
      .update(plotArchitecturesTable)
      .set({ content: merged })
      .where(eq(plotArchitecturesTable.projectId, id));
  } else {
    await db.insert(plotArchitecturesTable).values({ projectId: id, content: merged });
  }
  res.json({ projectId: id, content: merged });
});

// ========== PLOTLINES ==========
router.get("/projects/:id/plotlines", async (req, res) => {
  const { id } = ListPlotlinesParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(plotlinesTable)
    .where(eq(plotlinesTable.projectId, id));
  res.json(rows);
});

router.post("/projects/:id/plotlines", async (req, res) => {
  const { id } = CreatePlotlineParams.parse(req.params);
  const body = CreatePlotlineBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(plotlinesTable)
    .values({
      projectId: id,
      name: body.name,
      kind: body.kind ?? "subplot",
      importance: body.importance ?? 50,
      status: body.status ?? "planned",
      summary: body.summary ?? "",
      stakes: body.stakes ?? "",
      characterIds: body.characterIds ?? [],
      enterChapterId: body.enterChapterId ?? null,
      midpointChapterId: body.midpointChapterId ?? null,
      resolveChapterId: body.resolveChapterId ?? null,
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/plotlines/:id", async (req, res) => {
  const { id } = UpdatePlotlineParams.parse(req.params);
  const body = UpdatePlotlineBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(plotlinesTable)
    .where(eq(plotlinesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Plotline not found" });
    return;
  }
  const [updated] = await db
    .update(plotlinesTable)
    .set({
      ...(body.name !== undefined && { name: body.name }),
      ...(body.kind !== undefined && { kind: body.kind }),
      ...(body.importance !== undefined && { importance: body.importance }),
      ...(body.status !== undefined && { status: body.status }),
      ...(body.summary !== undefined && { summary: body.summary }),
      ...(body.stakes !== undefined && { stakes: body.stakes }),
      ...(body.characterIds !== undefined && { characterIds: body.characterIds }),
      ...(body.enterChapterId !== undefined && { enterChapterId: body.enterChapterId }),
      ...(body.midpointChapterId !== undefined && { midpointChapterId: body.midpointChapterId }),
      ...(body.resolveChapterId !== undefined && { resolveChapterId: body.resolveChapterId }),
    })
    .where(eq(plotlinesTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/plotlines/:id", async (req, res) => {
  const { id } = DeletePlotlineParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(plotlinesTable)
    .where(eq(plotlinesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Plotline not found" });
    return;
  }
  await db.delete(plotlinesTable).where(eq(plotlinesTable.id, id));
  res.status(204).end();
});

// ========== CHAPTERS ==========
router.get("/projects/:id/chapters", async (req, res) => {
  const { id } = ListChaptersParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.projectId, id))
    .orderBy(asc(chaptersTable.orderIndex));
  res.json(rows);
});

router.post("/projects/:id/chapters", async (req, res) => {
  const { id } = CreateChapterParams.parse(req.params);
  const body = CreateChapterBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  let orderIndex = body.orderIndex;
  if (orderIndex === undefined || orderIndex === null) {
    const [{ value }] = await db
      .select({ value: max(chaptersTable.orderIndex) })
      .from(chaptersTable)
      .where(eq(chaptersTable.projectId, id));
    orderIndex = (value ?? -1) + 1;
  }
  const [created] = await db
    .insert(chaptersTable)
    .values({
      projectId: id,
      orderIndex,
      title: body.title,
      actNumber: body.actNumber ?? 1,
      status: "planned" as const,
      summary: body.summary ?? "",
      plan: body.plan ?? "",
    })
    .returning();
  res.status(201).json(created);
});

router.get("/chapters/:id", async (req, res) => {
  const { id } = GetChapterParams.parse(req.params);
  const [row] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, id));
  if (!row || !(await ownProject(req, row.projectId))) {
    res.status(404).json({ error: "Chapter not found" });
    return;
  }
  res.json(row);
});

router.patch("/chapters/:id", async (req, res) => {
  const { id } = UpdateChapterParams.parse(req.params);
  const body = UpdateChapterBody.parse(req.body);
  const [existing] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Chapter not found" });
    return;
  }
  const newManuscript = body.manuscript ?? existing.manuscript;
  const wordCount = body.manuscript !== undefined
    ? newManuscript.split(/\s+/).filter(Boolean).length
    : existing.wordCount;
  const [updated] = await db
    .update(chaptersTable)
    .set({
      ...(body.orderIndex !== undefined && { orderIndex: body.orderIndex }),
      ...(body.title !== undefined && { title: body.title }),
      ...(body.actNumber !== undefined && { actNumber: body.actNumber }),
      ...(body.status !== undefined && { status: body.status }),
      ...(body.summary !== undefined && { summary: body.summary }),
      ...(body.plan !== undefined && { plan: body.plan }),
      ...(body.manuscript !== undefined && { manuscript: body.manuscript, wordCount }),
      ...(body.memorySummary !== undefined && { memorySummary: body.memorySummary }),
    })
    .where(eq(chaptersTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/chapters/:id", async (req, res) => {
  const { id } = DeleteChapterParams.parse(req.params);
  const [existing] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Chapter not found" });
    return;
  }
  await db.delete(chaptersTable).where(eq(chaptersTable.id, id));
  res.status(204).end();
});

// ========== SCENES ==========
router.get("/chapters/:id/scenes", async (req, res) => {
  const { id } = ListScenesParams.parse(req.params);
  const [chapter] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, id));
  if (!chapter || !(await ownProject(req, chapter.projectId))) {
    res.status(404).json({ error: "Chapter not found" });
    return;
  }
  const rows = await db
    .select()
    .from(scenesTable)
    .where(eq(scenesTable.chapterId, id))
    .orderBy(asc(scenesTable.orderIndex));
  res.json(rows);
});

router.post("/chapters/:id/scenes", async (req, res) => {
  const { id } = CreateSceneParams.parse(req.params);
  const body = CreateSceneBody.parse(req.body);
  const [chapter] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, id));
  if (!chapter || !(await ownProject(req, chapter.projectId))) {
    res.status(404).json({ error: "Chapter not found" });
    return;
  }
  let orderIndex = body.orderIndex;
  if (orderIndex === undefined || orderIndex === null) {
    const [{ value }] = await db
      .select({ value: max(scenesTable.orderIndex) })
      .from(scenesTable)
      .where(eq(scenesTable.chapterId, id));
    orderIndex = (value ?? -1) + 1;
  }
  const [created] = await db
    .insert(scenesTable)
    .values({
      chapterId: id,
      orderIndex,
      title: body.title,
      purpose: body.purpose ?? "",
      povCharacterId: body.povCharacterId ?? null,
      locationId: body.locationId ?? null,
      beats: body.beats ?? "",
      prose: "",
      status: "planned" as const,
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/scenes/:id", async (req, res) => {
  const { id } = UpdateSceneParams.parse(req.params);
  const body = UpdateSceneBody.parse(req.body);
  const [existing] = await db.select().from(scenesTable).where(eq(scenesTable.id, id));
  if (!existing) {
    res.status(404).json({ error: "Scene not found" });
    return;
  }
  const [chapter] = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.id, existing.chapterId));
  if (!chapter || !(await ownProject(req, chapter.projectId))) {
    res.status(404).json({ error: "Scene not found" });
    return;
  }
  const newProse = body.prose ?? existing.prose;
  const wordCount = body.prose !== undefined
    ? newProse.split(/\s+/).filter(Boolean).length
    : existing.wordCount;
  const [updated] = await db
    .update(scenesTable)
    .set({
      ...(body.orderIndex !== undefined && { orderIndex: body.orderIndex }),
      ...(body.title !== undefined && { title: body.title }),
      ...(body.purpose !== undefined && { purpose: body.purpose }),
      ...(body.povCharacterId !== undefined && { povCharacterId: body.povCharacterId }),
      ...(body.locationId !== undefined && { locationId: body.locationId }),
      ...(body.beats !== undefined && { beats: body.beats }),
      ...(body.prose !== undefined && { prose: body.prose, wordCount }),
      ...(body.status !== undefined && { status: body.status }),
    })
    .where(eq(scenesTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/scenes/:id", async (req, res) => {
  const { id } = DeleteSceneParams.parse(req.params);
  const [existing] = await db.select().from(scenesTable).where(eq(scenesTable.id, id));
  if (!existing) {
    res.status(404).json({ error: "Scene not found" });
    return;
  }
  const [chapter] = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.id, existing.chapterId));
  if (!chapter || !(await ownProject(req, chapter.projectId))) {
    res.status(404).json({ error: "Scene not found" });
    return;
  }
  await db.delete(scenesTable).where(eq(scenesTable.id, id));
  res.status(204).end();
});

// ========== CHAPTER DRAFT GENERATION ==========
router.post("/chapters/:id/draft", async (req, res) => {
  const { id } = GenerateChapterDraftParams.parse(req.params);
  const body = GenerateChapterDraftBody.parse(req.body ?? {});
  const [chapter] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, id));
  if (!chapter || !(await ownProject(req, chapter.projectId))) {
    res.status(404).json({ error: "Chapter not found" });
    return;
  }
  const mem = await loadProjectMemory(chapter.projectId);
  if (!mem) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const scenes = await loadChapterScenes(chapter.id);
  const priorChapters = await loadPriorChapterMemory(chapter.projectId, chapter.orderIndex, 3);
  const depth = body.depth ?? "standard";
  const targetWords = Math.max(
    1500,
    Math.min(
      6000,
      Math.round((mem.project.targetWordCount || 100000) / Math.max(20, 1)),
    ),
  );

  const system = `You are the omniscient narrator of a long-form sci-fi/horror/action novel. Strict third-person omniscient. Cinematic, sensory, unflinching. R-rated content is permitted, calibrated by the style sliders. Honor every canon detail. Use exact character and location names. Output flowing prose only, no headings, no bullets.`;
  const prompt = `${memoryToContextBlock(mem)}\n\n=== PRIOR CHAPTERS (memory) ===\n${chapterMemorySummaries(priorChapters)}\n\n=== CURRENT CHAPTER ===\nChapter ${chapter.orderIndex + 1}: ${chapter.title}\nAct ${chapter.actNumber}\nSummary: ${chapter.summary}\nPlan:\n${chapter.plan}\n\nScenes:\n${scenes
    .map(
      (s, i) =>
        `Scene ${i + 1} — ${s.title} (purpose: ${s.purpose}). Beats:\n${s.beats}\nExisting prose:\n${s.prose}`,
    )
    .join("\n\n")}\n\nAuthor instructions: ${body.instructions ?? "(none)"}\n\nWrite the FULL chapter prose, ~${targetWords} words. No title heading. Maintain omniscient narration throughout.`;

  let prose = "";
  try {
    prose = await callLlm({
      system,
      user: prompt,
      tier: depth === "deep" ? "quality" : depth === "light" ? "fast" : "default",
      maxTokens: Math.max(4096, Math.round(targetWords * 1.6)),
      temperature: 0.85,
      projectId: chapter.projectId,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err: unknown) {
    req.log?.error({ err }, "generate-draft failed");
    res.status(502).json({ error: "Generation failed" });
    return;
  }

  const wordCount = prose.split(/\s+/).filter(Boolean).length;
  await db
    .update(chaptersTable)
    .set({
      manuscript: prose,
      status: "drafted",
      wordCount,
      lastAiTouchedAt: new Date(),
    })
    .where(eq(chaptersTable.id, id));
  res.json({
    chapterId: id,
    wordCount,
    text: prose,
  });
});

// ========== AUTO CONTINUITY AUDIT (chapter-scoped) ==========
router.post("/chapters/:id/audit", async (req, res) => {
  const { id } = AuditChapterParams.parse(req.params);
  const [chapter] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, id));
  if (!chapter || !(await ownProject(req, chapter.projectId))) {
    res.status(404).json({ error: "Chapter not found" });
    return;
  }
  try {
    const result = await runChapterAudit(
      chapter.projectId,
      id,
      (req.user as { id?: string } | undefined)?.id,
    );
    res.json({
      generatedAt: new Date(),
      warnings: result.warnings,
    });
  } catch (err: unknown) {
    req.log?.error({ err }, "chapter audit failed");
    res.status(500).json({ error: "Audit failed" });
  }
});

// ========== CONTINUE-FROM-HERE (cursor-aware completion) ==========
router.post("/projects/:id/manuscript/continue", async (req, res) => {
  const { id } = ContinueFromHereParams.parse(req.params);
  const body = ContinueFromHereBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  let beforeOrderIndex: number | undefined;
  if (body.chapterId) {
    const [ch] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, body.chapterId));
    if (ch && ch.projectId === id) beforeOrderIndex = ch.orderIndex;
  }
  const ctx = await buildCraftContext(id, beforeOrderIndex);
  if (!ctx) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const targetWords = body.targetWords ?? 350;
  const prompt = buildContinuePrompt({
    ctx,
    beforeText: body.beforeText.slice(-3000),
    afterText: body.afterText?.slice(0, 1500),
    targetWords,
    instructions: body.instructions,
  });
  let text = "";
  try {
    text = await callLlm({
      system: `You are the omniscient narrator of a long-form sci-fi/horror/action novel. ${OMNISCIENT_VOICE_LINE}`,
      user: prompt,
      tier: "default",
      maxTokens: Math.max(1200, Math.round(targetWords * 1.8)),
      temperature: 0.85,
      projectId: id,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err: unknown) {
    req.log?.error({ err }, "continue-from-here failed");
    res.status(502).json({ error: "Generation failed" });
    return;
  }
  res.json({ text, provenance: `continue@p${id}` });
});

// ========== BEAT-SHEET → SCENE CARDS ==========
router.post("/chapters/:id/beat-sheet", async (req, res) => {
  const { id } = GenerateBeatSheetParams.parse(req.params);
  const body = GenerateBeatSheetBody.parse(req.body ?? {});
  const [chapter] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, id));
  if (!chapter || !(await ownProject(req, chapter.projectId))) {
    res.status(404).json({ error: "Chapter not found" });
    return;
  }
  const ctx = await buildCraftContext(chapter.projectId, chapter.orderIndex);
  if (!ctx) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const sceneCount = body.sceneCount ?? 5;
  const prompt = buildBeatSheetPrompt({
    ctx,
    chapter,
    sceneCount,
    instructions: body.instructions,
  });
  let parsed: { narrative?: string; scenes?: Array<{ title?: string; purpose?: string; beats?: string }> } = {};
  try {
    parsed = await callLlmJson({
      system: `You are a senior structural editor. ${OMNISCIENT_VOICE_LINE} Be specific and load-bearing — every scene must do work.`,
      user: prompt,
      tier: "quality",
      maxTokens: 3500,
      temperature: 0.6,
      projectId: chapter.projectId,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err: unknown) {
    req.log?.error({ err }, "beat-sheet failed");
    res.status(502).json({ error: "Beat-sheet generation failed" });
    return;
  }

  if (body.replaceExisting) {
    await db.delete(scenesTable).where(eq(scenesTable.chapterId, id));
  }
  const startIndexRow = await db
    .select({ m: max(scenesTable.orderIndex) })
    .from(scenesTable)
    .where(eq(scenesTable.chapterId, id));
  let nextIndex = (startIndexRow[0]?.m ?? -1) + 1;

  const created: Array<typeof scenesTable.$inferSelect> = [];
  for (const sc of parsed.scenes ?? []) {
    const title = String(sc.title ?? "").slice(0, 240) || `Scene ${nextIndex + 1}`;
    const [row] = await db
      .insert(scenesTable)
      .values({
        chapterId: id,
        orderIndex: nextIndex++,
        title,
        purpose: String(sc.purpose ?? ""),
        beats: String(sc.beats ?? ""),
        prose: "",
        status: "planned",
        wordCount: 0,
      })
      .returning();
    if (row) created.push(row);
  }
  res.json({ narrative: parsed.narrative ?? "", scenes: created });
});

// ========== REWRITE PASSAGE: 3 VARIANTS ==========
router.post("/projects/:id/passage/rewrite-variants", async (req, res) => {
  const { id } = RewritePassageVariantsParams.parse(req.params);
  const body = RewritePassageVariantsBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  let beforeOrderIndex: number | undefined;
  if (body.chapterId) {
    const [ch] = await db.select().from(chaptersTable).where(eq(chaptersTable.id, body.chapterId));
    if (ch && ch.projectId === id) beforeOrderIndex = ch.orderIndex;
  }
  const ctx = await buildCraftContext(id, beforeOrderIndex);
  if (!ctx) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const prompt = buildRewriteVariantsPrompt({
    ctx,
    text: body.text,
    instructions: body.instructions,
  });
  let parsed: { variants?: Array<{ angle?: string; text?: string }> } = {};
  try {
    parsed = await callLlmJson({
      system: `You are a master prose editor. ${OMNISCIENT_VOICE_LINE} Each variant must be a real rewrite, not a paraphrase.`,
      user: prompt,
      tier: "quality",
      maxTokens: 3000,
      temperature: 0.85,
      projectId: id,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err: unknown) {
    req.log?.error({ err }, "rewrite-variants failed");
    res.status(502).json({ error: "Rewrite failed" });
    return;
  }
  const variants = (parsed.variants ?? [])
    .filter((v) => typeof v.text === "string" && v.text.trim())
    .slice(0, 3)
    .map((v) => ({ angle: String(v.angle ?? "variant"), text: String(v.text ?? "") }));
  res.json({ variants });
});

// silence unused-import warnings if a future refactor drops these
void loadProjectMemory;
void memoryToContextBlock;
void chapterMemorySummaries;

export default router;
