import { Router, type IRouter } from "express";
import {
  ListManuscriptAnalysesParams,
  RunManuscriptAnalysisParams,
  RunManuscriptAnalysisBody,
} from "@workspace/api-zod";
import { db, manuscriptAnalysesTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { callLlmJson } from "../lib/llm";
import {
  buildAnalysisPrompt,
  buildCraftContext,
  loadFullManuscript,
} from "../lib/manuscript-craft";

const router: IRouter = Router();
router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) return null;
  return loadOwnedProject(user.id, projectId);
}

router.get("/projects/:id/analyses", async (req, res) => {
  const { id } = ListManuscriptAnalysesParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(manuscriptAnalysesTable)
    .where(eq(manuscriptAnalysesTable.projectId, id))
    .orderBy(desc(manuscriptAnalysesTable.generatedAt))
    .limit(40);
  res.json(rows);
});

router.post("/projects/:id/analyses/:kind/run", async (req, res) => {
  const { id, kind } = RunManuscriptAnalysisParams.parse(req.params);
  const body = RunManuscriptAnalysisBody.parse(req.body ?? {});
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const ctx = await buildCraftContext(id);
  if (!ctx) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const ms = await loadFullManuscript(id, body.chapterId ?? null);
  if (!ms.block.trim()) {
    res.status(400).json({ error: "No manuscript prose to analyze yet" });
    return;
  }
  const { system, user } = buildAnalysisPrompt(kind, ctx, ms.block, body.instructions);
  let content: Record<string, unknown> = {};
  try {
    content = await callLlmJson<Record<string, unknown>>({
      system,
      user,
      tier: "quality",
      maxTokens: 4096,
      temperature: 0.4,
      projectId: id,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err: unknown) {
    req.log?.error({ err, kind }, "manuscript analysis failed");
    res.status(502).json({ error: "Analysis failed" });
    return;
  }
  const [created] = await db
    .insert(manuscriptAnalysesTable)
    .values({
      projectId: id,
      chapterId: body.chapterId ?? null,
      kind,
      content,
    })
    .returning();
  res.status(201).json(created);
});

export default router;
