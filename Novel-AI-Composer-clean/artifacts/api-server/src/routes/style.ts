import { Router, type IRouter } from "express";
import {
  GetStyleParams,
  UpdateStyleParams,
  UpdateStyleBody,
  ListContinuityWarningsParams,
  RunContinuityScanParams,
  RunContinuityAuditParams,
  ResolveContinuityWarningParams,
  ResolveContinuityWarningBody,
  SearchProjectParams,
  SearchProjectQueryParams,
  RunSceneAiActionParams,
  RunSceneAiActionBody,
  AiSuggestParams,
  AiSuggestBody,
  GenerateMasterOutlineParams,
} from "@workspace/api-zod";
import {
  db,
  stylesTable,
  continuityWarningsTable,
  charactersTable,
  locationsTable,
  chaptersTable,
  storyBiblesTable,
  worldsTable,
} from "@workspace/db";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { callLlm } from "../lib/llm";
import { loadProjectMemory, memoryToContextBlock } from "../lib/memory";
import { runContinuityScan, runContinuityAudit } from "../lib/continuity";

const router: IRouter = Router();

router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
    const user = req.user as { id?: string } | undefined;
    if (!user?.id) return null;
    return loadOwnedProject(user.id, projectId);
  }

// ========== STYLE ==========
router.get("/projects/:id/style", async (req, res) => {
  const { id } = GetStyleParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [row] = await db.select().from(stylesTable).where(eq(stylesTable.projectId, id));
  res.json({ projectId: id, content: row?.content ?? {} });
});

router.patch("/projects/:id/style", async (req, res) => {
  const { id } = UpdateStyleParams.parse(req.params);
  const body = UpdateStyleBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [existing] = await db.select().from(stylesTable).where(eq(stylesTable.projectId, id));
  const merged = { ...((existing?.content as object) ?? {}), ...(body.content as object) };
  if (existing) {
    await db.update(stylesTable).set({ content: merged }).where(eq(stylesTable.projectId, id));
  } else {
    await db.insert(stylesTable).values({ projectId: id, content: merged });
  }
  res.json({ projectId: id, content: merged });
});

// ========== CONTINUITY ==========
router.get("/projects/:id/continuity-warnings", async (req, res) => {
  const { id } = ListContinuityWarningsParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(continuityWarningsTable)
    .where(eq(continuityWarningsTable.projectId, id))
    .orderBy(desc(continuityWarningsTable.createdAt));
  res.json(rows);
});

router.post("/projects/:id/continuity/run", async (req, res) => {
  const { id } = RunContinuityScanParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  try {
    await runContinuityScan(id, (req.user as { id?: string } | undefined)?.id);
  } catch (err) {
    req.log?.error({ err }, "continuity scan failed");
  }
  const rows = await db
    .select()
    .from(continuityWarningsTable)
    .where(eq(continuityWarningsTable.projectId, id))
    .orderBy(desc(continuityWarningsTable.createdAt));
  res.json({
    scannedAt: new Date(),
    warningCount: rows.length,
    warnings: rows,
  });
});

router.post("/projects/:id/continuity/audit", async (req, res) => {
  const { id } = RunContinuityAuditParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  try {
    await runContinuityAudit(id, (req.user as { id?: string } | undefined)?.id);
  } catch (err) {
    req.log?.error({ err }, "continuity audit failed");
  }
  const rows = await db
    .select()
    .from(continuityWarningsTable)
    .where(eq(continuityWarningsTable.projectId, id))
    .orderBy(desc(continuityWarningsTable.createdAt));
  res.json({
    generatedAt: new Date(),
    warnings: rows,
  });
});

router.post("/continuity-warnings/:id/resolve", async (req, res) => {
  const { id } = ResolveContinuityWarningParams.parse(req.params);
  const body = ResolveContinuityWarningBody.parse(req.body ?? {});
  const [existing] = await db
    .select()
    .from(continuityWarningsTable)
    .where(eq(continuityWarningsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Warning not found" });
    return;
  }
  const [updated] = await db
    .update(continuityWarningsTable)
    .set({
      status: body.status ?? "resolved",
      resolutionNote: body.note ?? "",
    })
    .where(eq(continuityWarningsTable.id, id))
    .returning();
  res.json(updated);
});

// ========== SEARCH ==========
router.get("/projects/:id/search", async (req, res) => {
  const { id } = SearchProjectParams.parse(req.params);
  const { q, kinds } = SearchProjectQueryParams.parse(req.query);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const wantedKinds = new Set(
    (kinds ?? "character,location,chapter,storyBible,world").split(",").map((k) => k.trim()),
  );
  const term = `%${q}%`;
  const results: Array<{
    kind: string;
    id: number;
    title: string;
    snippet: string;
    score: number;
  }> = [];

  if (wantedKinds.has("character")) {
    const rows = await db
      .select()
      .from(charactersTable)
      .where(
        and(
          eq(charactersTable.projectId, id),
          or(ilike(charactersTable.name, term), ilike(charactersTable.summary, term)),
        ),
      )
      .limit(15);
    for (const r of rows) {
      results.push({
        kind: "character",
        id: r.id,
        title: r.name,
        snippet: r.summary || r.role,
        score: 1,
      });
    }
  }
  if (wantedKinds.has("location")) {
    const rows = await db
      .select()
      .from(locationsTable)
      .where(
        and(
          eq(locationsTable.projectId, id),
          or(ilike(locationsTable.name, term), ilike(locationsTable.summary, term)),
        ),
      )
      .limit(15);
    for (const r of rows) {
      results.push({
        kind: "location",
        id: r.id,
        title: r.name,
        snippet: r.summary,
        score: 1,
      });
    }
  }
  if (wantedKinds.has("chapter")) {
    const rows = await db
      .select()
      .from(chaptersTable)
      .where(
        and(
          eq(chaptersTable.projectId, id),
          or(
            ilike(chaptersTable.title, term),
            ilike(chaptersTable.summary, term),
            ilike(chaptersTable.manuscript, term),
          ),
        ),
      )
      .limit(15);
    for (const r of rows) {
      const idx = r.manuscript.toLowerCase().indexOf(q.toLowerCase());
      const snippet = idx >= 0
        ? r.manuscript.slice(Math.max(0, idx - 60), idx + 140)
        : r.summary;
      results.push({
        kind: "chapter",
        id: r.id,
        title: `Chapter ${r.orderIndex + 1}: ${r.title}`,
        snippet,
        score: 1,
      });
    }
  }
  if (wantedKinds.has("storyBible")) {
    const [row] = await db
      .select()
      .from(storyBiblesTable)
      .where(eq(storyBiblesTable.projectId, id));
    const text = JSON.stringify(row?.content ?? {});
    if (text.toLowerCase().includes(q.toLowerCase())) {
      const i = text.toLowerCase().indexOf(q.toLowerCase());
      results.push({
        kind: "storyBible",
        id,
        title: "Story Bible",
        snippet: text.slice(Math.max(0, i - 60), i + 140),
        score: 0.7,
      });
    }
  }
  if (wantedKinds.has("world")) {
    const [row] = await db.select().from(worldsTable).where(eq(worldsTable.projectId, id));
    const text = JSON.stringify(row?.content ?? {});
    if (text.toLowerCase().includes(q.toLowerCase())) {
      const i = text.toLowerCase().indexOf(q.toLowerCase());
      results.push({
        kind: "world",
        id,
        title: "World",
        snippet: text.slice(Math.max(0, i - 60), i + 140),
        score: 0.7,
      });
    }
  }
  res.json(results);
});

// ========== AI: scene action ==========
router.post("/projects/:id/ai/scene-action", async (req, res) => {
  const { id } = RunSceneAiActionParams.parse(req.params);
  const body = RunSceneAiActionBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const mem = await loadProjectMemory(id);
  if (!mem) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const actionInstructions: Record<string, string> = {
    expand: "Expand the passage with more sensory detail and momentum, preserving voice.",
    compress: "Compress this passage by half while preserving every essential beat and image.",
    "intensify-horror": "Heighten dread, body horror, and the wrongness of the scene. Lean into omniscient awareness of what the character cannot see.",
    "intensify-action": "Sharpen the choreography. Tight verbs, decisive geometry, time fracture in the heat moments.",
    "deepen-description": "Deepen the description with three-sense detail and atmosphere. Avoid purple prose.",
    "sharpen-dialogue": "Make the dialogue more distinct per speaker. Cut throat-clearing.",
    "fix-continuity": "Fix any continuity drift against the canon below. Do not invent new canon.",
    "increase-omniscient-reach": "Expand the omniscient reach: glide between minds, locations, or future shadows where it earns the moment.",
    "reduce-repetition": "Eliminate repeated words, phrases, and structural rhythms. Keep the meaning.",
    "strengthen-foreshadowing": "Plant or strengthen foreshadowing aligned with the prelude and plot architecture.",
    "preserve-canon-only": "Rewrite the passage so it strictly preserves canon — no new facts, names, or events.",
  };
  const action = body.action;
  const instruction = actionInstructions[action];
  const system = `You are the omniscient narrator's editorial assistant. Maintain strict third-person omniscient voice. Output ONLY the rewritten prose — no headings, no commentary, no quotes around it.`;
  const user = `${memoryToContextBlock(mem)}\n\nACTION: ${action}\nINSTRUCTION: ${instruction}\n\nORIGINAL PASSAGE:\n${body.text}`;
  let text = "";
  try {
    text = await callLlm({
      system,
      user,
      tier: "default",
      maxTokens: 3000,
      temperature: 0.7,
      projectId: id,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err) {
    req.log?.error({ err }, "scene-ai-action failed");
    res.status(502).json({ error: "Generation failed" });
    return;
  }
  res.json({ text, provenance: action });
});

// ========== AI: suggest ==========
router.post("/projects/:id/ai/suggest", async (req, res) => {
  const { id } = AiSuggestParams.parse(req.params);
  const body = AiSuggestBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const mem = await loadProjectMemory(id);
  if (!mem) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const topicGuidance: Record<string, string> = {
    plot: "propose three plot moves or twist candidates that fit the existing architecture",
    world: "propose three deepenings of the world (factions, lexicon, science, horror mechanism) that don't contradict canon",
    character: "propose three character beats, relationships, or backstory deepenings that fit canon",
    location: "propose three new locations or location reveals that pull the existing geography forward",
    prelude: "propose three prelude facts or memory hooks the narrator can pay off later",
    foreshadowing: "propose three foreshadowing seeds that align with the prelude and the planned ending",
    ending: "propose three candidate landing zones for the climax/ending that honor the architecture",
  };
  const system = `You generate proposals — never canon. Each suggestion is short, concrete, and labeled. Mark them as PROPOSAL. Reference canon by exact names. Return numbered list, no preamble.`;
  const user = `${memoryToContextBlock(mem)}\n\nTOPIC: ${body.topic} — ${topicGuidance[body.topic] ?? ""}\nAuthor prompt: ${body.prompt ?? "(none)"}`;
  let text = "";
  try {
    text = await callLlm({
      system,
      user,
      tier: "default",
      maxTokens: 1500,
      temperature: 0.95,
      projectId: id,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err) {
    req.log?.error({ err }, "ai-suggest failed");
    res.status(502).json({ error: "Generation failed" });
    return;
  }
  res.json({ text, provenance: body.topic });
});

// ========== AI: master outline ==========
router.post("/projects/:id/ai/outline", async (req, res) => {
  const { id } = GenerateMasterOutlineParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const mem = await loadProjectMemory(id);
  if (!mem) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const system = `You are the architect of a long-form omniscient sci-fi/horror novel. Produce a chapter-by-chapter master outline that lands the planned plot architecture. Each chapter entry: number, title, act, one-paragraph summary, and 3-5 beat bullets.`;
  const user = `${memoryToContextBlock(mem)}\n\nProduce a master outline of ~24 chapters across three acts that honors the architecture.`;
  let text = "";
  try {
    text = await callLlm({
      system,
      user,
      tier: "quality",
      maxTokens: 6000,
      temperature: 0.8,
      projectId: id,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err) {
    req.log?.error({ err }, "master-outline failed");
    res.status(502).json({ error: "Generation failed" });
    return;
  }
  res.json({ text, provenance: "master-outline" });
});

export default router;

// silence unused import linter for sql in case drizzle tree-shakes
void sql;
