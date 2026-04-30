import { Router, type IRouter } from "express";
import {
  ListForeshadowingParams,
  CreateForeshadowingParams,
  CreateForeshadowingBody,
  UpdateForeshadowingParams,
  UpdateForeshadowingBody,
  DeleteForeshadowingParams,
  ScanForeshadowingParams,
} from "@workspace/api-zod";
import { db, foreshadowingItemsTable } from "@workspace/db";
import { asc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { callLlmJson } from "../lib/llm";
import { buildCraftContext, loadFullManuscript } from "../lib/manuscript-craft";

const router: IRouter = Router();
router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) return null;
  return loadOwnedProject(user.id, projectId);
}

router.get("/projects/:id/foreshadowing", async (req, res) => {
  const { id } = ListForeshadowingParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(foreshadowingItemsTable)
    .where(eq(foreshadowingItemsTable.projectId, id))
    .orderBy(asc(foreshadowingItemsTable.id));
  res.json(rows);
});

router.post("/projects/:id/foreshadowing", async (req, res) => {
  const { id } = CreateForeshadowingParams.parse(req.params);
  const body = CreateForeshadowingBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(foreshadowingItemsTable)
    .values({
      projectId: id,
      kind: body.kind ?? "setup",
      title: body.title,
      body: body.body ?? "",
      notes: body.notes ?? "",
      status: body.status ?? "open",
      setupChapterId: body.setupChapterId ?? null,
      setupSceneId: body.setupSceneId ?? null,
      payoffChapterId: body.payoffChapterId ?? null,
      payoffSceneId: body.payoffSceneId ?? null,
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/foreshadowing/:id", async (req, res) => {
  const { id } = UpdateForeshadowingParams.parse(req.params);
  const body = UpdateForeshadowingBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(foreshadowingItemsTable)
    .where(eq(foreshadowingItemsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Foreshadowing item not found" });
    return;
  }
  const [updated] = await db
    .update(foreshadowingItemsTable)
    .set({
      ...(body.title !== undefined && { title: body.title }),
      ...(body.kind !== undefined && { kind: body.kind }),
      ...(body.body !== undefined && { body: body.body }),
      ...(body.notes !== undefined && { notes: body.notes }),
      ...(body.status !== undefined && { status: body.status }),
      ...(body.setupChapterId !== undefined && { setupChapterId: body.setupChapterId }),
      ...(body.setupSceneId !== undefined && { setupSceneId: body.setupSceneId }),
      ...(body.payoffChapterId !== undefined && { payoffChapterId: body.payoffChapterId }),
      ...(body.payoffSceneId !== undefined && { payoffSceneId: body.payoffSceneId }),
    })
    .where(eq(foreshadowingItemsTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/foreshadowing/:id", async (req, res) => {
  const { id } = DeleteForeshadowingParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(foreshadowingItemsTable)
    .where(eq(foreshadowingItemsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Foreshadowing item not found" });
    return;
  }
  await db.delete(foreshadowingItemsTable).where(eq(foreshadowingItemsTable.id, id));
  res.json({ success: true });
});

router.post("/projects/:id/foreshadowing/scan", async (req, res) => {
  const { id } = ScanForeshadowingParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const ctx = await buildCraftContext(id);
  if (!ctx) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const ms = await loadFullManuscript(id);
  if (!ms.block.trim()) {
    res.status(400).json({ error: "No manuscript prose to scan yet" });
    return;
  }
  const system = `You are a senior developmental editor specializing in setups and payoffs (Chekhov's gun). Identify every setup that hints at a future payoff, every payoff that lands a setup, and every Chekhov item (objects/lines/skills introduced with promise). Output STRICT JSON only.`;
  const user = `${ctx.contextBlock}

Manuscript:
"""
${ms.block.slice(0, 90000)}
"""

Return:
{
  "items": [
    { "kind": "setup|payoff|chekhov", "title": "...", "body": "what the moment is and what it promises/pays", "quote": "5-15 word quote", "chapterNumber": N, "linkedSetupTitle": "if payoff, name of the setup it pays" }
  ]
}`;
  let parsed: { items?: Array<{ kind?: string; title?: string; body?: string; chapterNumber?: number }> } = {};
  try {
    parsed = await callLlmJson({
      system,
      user,
      tier: "quality",
      maxTokens: 4096,
      temperature: 0.3,
      projectId: id,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err: unknown) {
    req.log?.error({ err }, "foreshadowing scan failed");
    res.status(502).json({ error: "Scan failed" });
    return;
  }
  const items = Array.isArray(parsed.items) ? parsed.items : [];
  const inserted: Array<typeof foreshadowingItemsTable.$inferSelect> = [];
  for (const it of items) {
    const kind = (it.kind === "payoff" || it.kind === "chekhov" ? it.kind : "setup") as
      | "setup"
      | "payoff"
      | "chekhov";
    const title = String(it.title ?? "").slice(0, 240);
    if (!title) continue;
    const [row] = await db
      .insert(foreshadowingItemsTable)
      .values({
        projectId: id,
        kind,
        title,
        body: String(it.body ?? ""),
        status: kind === "payoff" ? "paid" : "open",
        notes: "[ai-scanned]",
      })
      .returning();
    if (row) inserted.push(row);
  }
  res.json(inserted);
});

export default router;
