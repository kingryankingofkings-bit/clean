import { Router, type IRouter } from "express";
import {
  CreateSeriesBody,
  GetSeriesParams,
  UpdateSeriesParams,
  UpdateSeriesBody,
  DeleteSeriesParams,
  AddSeriesCanonLockParams,
  AddSeriesCanonLockBody,
  DeleteSeriesCanonLockParams,
} from "@workspace/api-zod";
import {
  db,
  seriesTable,
  seriesCanonLocksTable,
  projectsTable,
} from "@workspace/db";
import { and, asc, eq } from "drizzle-orm";
import { requireAuth, getUserId } from "../lib/requireAuth";

const router: IRouter = Router();
router.use(requireAuth);

router.get("/series", async (req, res) => {
  const userId = getUserId(req);
  const rows = await db
    .select()
    .from(seriesTable)
    .where(eq(seriesTable.ownerId, userId))
    .orderBy(asc(seriesTable.id));
  res.json(rows);
});

router.post("/series", async (req, res) => {
  const userId = getUserId(req);
  const body = CreateSeriesBody.parse(req.body);
  const [created] = await db
    .insert(seriesTable)
    .values({
      ownerId: userId,
      name: body.name,
      codename: body.codename ?? "",
      premise: body.premise ?? "",
      tone: body.tone ?? "",
      arcSummary: body.arcSummary ?? "",
    })
    .returning();
  res.status(201).json(created);
});

router.get("/series/:id", async (req, res) => {
  const { id } = GetSeriesParams.parse(req.params);
  const userId = getUserId(req);
  const [series] = await db
    .select()
    .from(seriesTable)
    .where(and(eq(seriesTable.id, id), eq(seriesTable.ownerId, userId)));
  if (!series) {
    res.status(404).json({ error: "Series not found" });
    return;
  }
  const projects = await db
    .select()
    .from(projectsTable)
    .where(eq(projectsTable.seriesId, id))
    .orderBy(asc(projectsTable.seriesOrder));
  const canonLocks = await db
    .select()
    .from(seriesCanonLocksTable)
    .where(eq(seriesCanonLocksTable.seriesId, id))
    .orderBy(asc(seriesCanonLocksTable.id));
  res.json({ ...series, projects, canonLocks });
});

router.patch("/series/:id", async (req, res) => {
  const { id } = UpdateSeriesParams.parse(req.params);
  const body = UpdateSeriesBody.parse(req.body);
  const userId = getUserId(req);
  const [existing] = await db
    .select()
    .from(seriesTable)
    .where(and(eq(seriesTable.id, id), eq(seriesTable.ownerId, userId)));
  if (!existing) {
    res.status(404).json({ error: "Series not found" });
    return;
  }
  const [updated] = await db
    .update(seriesTable)
    .set({
      ...(body.name !== undefined && { name: body.name }),
      ...(body.codename !== undefined && { codename: body.codename }),
      ...(body.premise !== undefined && { premise: body.premise }),
      ...(body.tone !== undefined && { tone: body.tone }),
      ...(body.arcSummary !== undefined && { arcSummary: body.arcSummary }),
    })
    .where(eq(seriesTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/series/:id", async (req, res) => {
  const { id } = DeleteSeriesParams.parse(req.params);
  const userId = getUserId(req);
  const [existing] = await db
    .select()
    .from(seriesTable)
    .where(and(eq(seriesTable.id, id), eq(seriesTable.ownerId, userId)));
  if (!existing) {
    res.status(404).json({ error: "Series not found" });
    return;
  }
  await db.delete(seriesTable).where(eq(seriesTable.id, id));
  res.json({ success: true });
});

router.post("/series/:id/canon", async (req, res) => {
  const { id } = AddSeriesCanonLockParams.parse(req.params);
  const body = AddSeriesCanonLockBody.parse(req.body);
  const userId = getUserId(req);
  const [existing] = await db
    .select()
    .from(seriesTable)
    .where(and(eq(seriesTable.id, id), eq(seriesTable.ownerId, userId)));
  if (!existing) {
    res.status(404).json({ error: "Series not found" });
    return;
  }
  const [created] = await db
    .insert(seriesCanonLocksTable)
    .values({
      seriesId: id,
      kind: body.kind,
      title: body.title,
      body: body.body ?? "",
      fromProjectId: body.fromProjectId ?? null,
    })
    .returning();
  res.status(201).json(created);
});

router.delete("/series-canon/:id", async (req, res) => {
  const { id } = DeleteSeriesCanonLockParams.parse(req.params);
  const userId = getUserId(req);
  const [lock] = await db
    .select()
    .from(seriesCanonLocksTable)
    .where(eq(seriesCanonLocksTable.id, id));
  if (!lock) {
    res.status(404).json({ error: "Canon lock not found" });
    return;
  }
  const [series] = await db
    .select()
    .from(seriesTable)
    .where(and(eq(seriesTable.id, lock.seriesId), eq(seriesTable.ownerId, userId)));
  if (!series) {
    res.status(404).json({ error: "Canon lock not found" });
    return;
  }
  await db.delete(seriesCanonLocksTable).where(eq(seriesCanonLocksTable.id, id));
  res.json({ success: true });
});

export default router;
