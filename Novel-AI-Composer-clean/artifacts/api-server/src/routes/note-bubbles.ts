import { Router, type IRouter } from "express";
import {
  ListNoteBubblesParams,
  CreateNoteBubbleParams,
  CreateNoteBubbleBody,
  UpdateNoteBubbleParams,
  UpdateNoteBubbleBody,
  DeleteNoteBubbleParams,
} from "@workspace/api-zod";
import { db, noteBubblesTable } from "@workspace/db";
import { asc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";

const router: IRouter = Router();

router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) return null;
  return loadOwnedProject(user.id, projectId);
}

router.get("/projects/:id/note-bubbles", async (req, res) => {
  const { id } = ListNoteBubblesParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(noteBubblesTable)
    .where(eq(noteBubblesTable.projectId, id))
    .orderBy(asc(noteBubblesTable.createdAt));
  res.json(rows);
});

router.post("/projects/:id/note-bubbles", async (req, res) => {
  const { id } = CreateNoteBubbleParams.parse(req.params);
  const body = CreateNoteBubbleBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(noteBubblesTable)
    .values({
      projectId: id,
      x: body.x ?? 100,
      y: body.y ?? 100,
      width: body.width ?? 220,
      height: body.height ?? 120,
      color: body.color ?? "amber",
      text: body.text ?? "",
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/note-bubbles/:id", async (req, res) => {
  const { id } = UpdateNoteBubbleParams.parse(req.params);
  const body = UpdateNoteBubbleBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(noteBubblesTable)
    .where(eq(noteBubblesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Bubble not found" });
    return;
  }
  const [updated] = await db
    .update(noteBubblesTable)
    .set({
      ...(body.x !== undefined && { x: body.x }),
      ...(body.y !== undefined && { y: body.y }),
      ...(body.width !== undefined && { width: body.width }),
      ...(body.height !== undefined && { height: body.height }),
      ...(body.color !== undefined && { color: body.color }),
      ...(body.text !== undefined && { text: body.text }),
    })
    .where(eq(noteBubblesTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/note-bubbles/:id", async (req, res) => {
  const { id } = DeleteNoteBubbleParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(noteBubblesTable)
    .where(eq(noteBubblesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Bubble not found" });
    return;
  }
  await db.delete(noteBubblesTable).where(eq(noteBubblesTable.id, id));
  res.status(204).end();
});

export default router;
