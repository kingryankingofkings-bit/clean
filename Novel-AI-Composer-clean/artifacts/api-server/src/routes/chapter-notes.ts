import { Router, type IRouter } from "express";
import {
  ListChapterNotesParams,
  ListChapterNotesQueryParams,
  CreateChapterNoteParams,
  CreateChapterNoteBody,
  UpdateChapterNoteParams,
  UpdateChapterNoteBody,
  DeleteChapterNoteParams,
} from "@workspace/api-zod";
import { db, chapterNotesTable, chaptersTable } from "@workspace/db";
import { and, asc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) return null;
  return loadOwnedProject(user.id, projectId);
}

router.get("/projects/:id/chapter-notes", async (req, res) => {
  const { id } = ListChapterNotesParams.parse(req.params);
  const q = ListChapterNotesQueryParams.parse(req.query);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const where = q.chapterId
    ? and(
        eq(chapterNotesTable.projectId, id),
        eq(chapterNotesTable.chapterId, q.chapterId),
      )
    : eq(chapterNotesTable.projectId, id);
  const rows = await db
    .select()
    .from(chapterNotesTable)
    .where(where)
    .orderBy(asc(chapterNotesTable.id));
  res.json(rows);
});

router.post("/projects/:id/chapter-notes", async (req, res) => {
  const { id } = CreateChapterNoteParams.parse(req.params);
  const body = CreateChapterNoteBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [chapter] = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.id, body.chapterId));
  if (!chapter || chapter.projectId !== id) {
    res.status(404).json({ error: "Chapter not in this project" });
    return;
  }
  const [created] = await db
    .insert(chapterNotesTable)
    .values({
      projectId: id,
      chapterId: body.chapterId,
      sceneId: body.sceneId ?? null,
      anchorText: body.anchorText ?? "",
      comment: body.comment,
      color: body.color ?? "amber",
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/chapter-notes/:id", async (req, res) => {
  const { id } = UpdateChapterNoteParams.parse(req.params);
  const body = UpdateChapterNoteBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(chapterNotesTable)
    .where(eq(chapterNotesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Chapter note not found" });
    return;
  }
  const [updated] = await db
    .update(chapterNotesTable)
    .set({
      ...(body.anchorText !== undefined && { anchorText: body.anchorText }),
      ...(body.comment !== undefined && { comment: body.comment }),
      ...(body.color !== undefined && { color: body.color }),
      ...(body.resolved !== undefined && { resolved: body.resolved }),
    })
    .where(eq(chapterNotesTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/chapter-notes/:id", async (req, res) => {
  const { id } = DeleteChapterNoteParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(chapterNotesTable)
    .where(eq(chapterNotesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Chapter note not found" });
    return;
  }
  await db.delete(chapterNotesTable).where(eq(chapterNotesTable.id, id));
  res.json({ success: true });
});

export default router;
