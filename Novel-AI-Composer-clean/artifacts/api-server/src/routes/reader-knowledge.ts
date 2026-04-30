import { Router, type IRouter } from "express";
import {
  ListReaderKnowledgeParams,
  CreateReaderKnowledgeParams,
  CreateReaderKnowledgeBody,
  UpdateReaderKnowledgeParams,
  UpdateReaderKnowledgeBody,
  DeleteReaderKnowledgeParams,
} from "@workspace/api-zod";
import { db, readerKnowledgeItemsTable } from "@workspace/db";
import { asc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) return null;
  return loadOwnedProject(user.id, projectId);
}

router.get("/projects/:id/reader-knowledge", async (req, res) => {
  const { id } = ListReaderKnowledgeParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(readerKnowledgeItemsTable)
    .where(eq(readerKnowledgeItemsTable.projectId, id))
    .orderBy(asc(readerKnowledgeItemsTable.id));
  res.json(rows);
});

router.post("/projects/:id/reader-knowledge", async (req, res) => {
  const { id } = CreateReaderKnowledgeParams.parse(req.params);
  const body = CreateReaderKnowledgeBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(readerKnowledgeItemsTable)
    .values({
      projectId: id,
      label: body.label,
      body: body.body ?? "",
      revealedToReaderChapterId: body.revealedToReaderChapterId ?? null,
      knownByCharacterIds: body.knownByCharacterIds ?? [],
      hiddenFromCharacterIds: body.hiddenFromCharacterIds ?? [],
      status: body.status ?? "hidden",
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/reader-knowledge/:id", async (req, res) => {
  const { id } = UpdateReaderKnowledgeParams.parse(req.params);
  const body = UpdateReaderKnowledgeBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(readerKnowledgeItemsTable)
    .where(eq(readerKnowledgeItemsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Reader knowledge item not found" });
    return;
  }
  const [updated] = await db
    .update(readerKnowledgeItemsTable)
    .set({
      ...(body.label !== undefined && { label: body.label }),
      ...(body.body !== undefined && { body: body.body }),
      ...(body.revealedToReaderChapterId !== undefined && {
        revealedToReaderChapterId: body.revealedToReaderChapterId,
      }),
      ...(body.knownByCharacterIds !== undefined && {
        knownByCharacterIds: body.knownByCharacterIds,
      }),
      ...(body.hiddenFromCharacterIds !== undefined && {
        hiddenFromCharacterIds: body.hiddenFromCharacterIds,
      }),
      ...(body.status !== undefined && { status: body.status }),
    })
    .where(eq(readerKnowledgeItemsTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/reader-knowledge/:id", async (req, res) => {
  const { id } = DeleteReaderKnowledgeParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(readerKnowledgeItemsTable)
    .where(eq(readerKnowledgeItemsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Reader knowledge item not found" });
    return;
  }
  await db
    .delete(readerKnowledgeItemsTable)
    .where(eq(readerKnowledgeItemsTable.id, id));
  res.json({ success: true });
});

export default router;
