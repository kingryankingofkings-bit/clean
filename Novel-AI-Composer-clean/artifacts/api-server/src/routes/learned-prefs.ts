import { Router, type IRouter } from "express";
import {
  ListLearnedPreferencesParams,
  CreateLearnedPreferenceParams,
  CreateLearnedPreferenceBody,
  DeleteLearnedPreferenceParams,
} from "@workspace/api-zod";
import { db, learnedPreferencesTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { invalidateLearnedPrefs } from "../lib/llm";

const router: IRouter = Router();

router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) return null;
  return loadOwnedProject(user.id, projectId);
}

router.get("/projects/:id/learned-prefs", async (req, res) => {
  const { id } = ListLearnedPreferencesParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(learnedPreferencesTable)
    .where(eq(learnedPreferencesTable.projectId, id))
    .orderBy(desc(learnedPreferencesTable.createdAt));
  res.json(rows);
});

router.post("/projects/:id/learned-prefs", async (req, res) => {
  const { id } = CreateLearnedPreferenceParams.parse(req.params);
  const body = CreateLearnedPreferenceBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(learnedPreferencesTable)
    .values({
      projectId: id,
      kind: body.kind ?? "preference",
      content: body.content,
    })
    .returning();
  invalidateLearnedPrefs(id);
  res.status(201).json(created);
});

router.delete("/learned-prefs/:id", async (req, res) => {
  const { id } = DeleteLearnedPreferenceParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(learnedPreferencesTable)
    .where(eq(learnedPreferencesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Preference not found" });
    return;
  }
  await db.delete(learnedPreferencesTable).where(eq(learnedPreferencesTable.id, id));
  invalidateLearnedPrefs(existing.projectId);
  res.status(204).end();
});

export default router;
