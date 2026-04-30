import { Router, type IRouter } from "express";
import {
  ListTimelineEventsParams,
  CreateTimelineEventParams,
  CreateTimelineEventBody,
  UpdateTimelineEventParams,
  UpdateTimelineEventBody,
  DeleteTimelineEventParams,
  ListTimelineNodesParams,
  CreateTimelineNodeParams,
  CreateTimelineNodeBody,
  UpdateTimelineNodeParams,
  UpdateTimelineNodeBody,
  DeleteTimelineNodeParams,
  GetPreludeParams,
  UpdatePreludeParams,
  UpdatePreludeBody,
} from "@workspace/api-zod";
import {
  db,
  timelineEventsTable,
  timelineNodesTable,
  preludesTable,
} from "@workspace/db";
import { asc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";

const router: IRouter = Router();

router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
    const user = req.user as { id?: string } | undefined;
    if (!user?.id) return null;
    return loadOwnedProject(user.id, projectId);
  }

// ========== TIMELINE EVENTS ==========
router.get("/projects/:id/timeline", async (req, res) => {
  const { id } = ListTimelineEventsParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(timelineEventsTable)
    .where(eq(timelineEventsTable.projectId, id))
    .orderBy(asc(timelineEventsTable.year), asc(timelineEventsTable.quarter));
  res.json(rows);
});

router.post("/projects/:id/timeline", async (req, res) => {
  const { id } = CreateTimelineEventParams.parse(req.params);
  const body = CreateTimelineEventBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(timelineEventsTable)
    .values({
      projectId: id,
      title: body.title,
      eventType: body.eventType ?? "",
      year: body.year,
      quarter: body.quarter,
      finerDate: body.finerDate ?? "",
      summary: body.summary ?? "",
      certainty: body.certainty ?? "fixed",
      visibility: body.visibility ?? "on-page",
      tags: body.tags ?? [],
      content: (body.content ?? {}) as Record<string, unknown>,
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/timeline-events/:id", async (req, res) => {
  const { id } = UpdateTimelineEventParams.parse(req.params);
  const body = UpdateTimelineEventBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(timelineEventsTable)
    .where(eq(timelineEventsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  const mergedContent = body.content
    ? { ...(existing.content as object), ...(body.content as object) }
    : existing.content;
  const [updated] = await db
    .update(timelineEventsTable)
    .set({
      ...(body.title !== undefined && { title: body.title }),
      ...(body.eventType !== undefined && { eventType: body.eventType }),
      ...(body.year !== undefined && { year: body.year }),
      ...(body.quarter !== undefined && { quarter: body.quarter }),
      ...(body.finerDate !== undefined && { finerDate: body.finerDate }),
      ...(body.summary !== undefined && { summary: body.summary }),
      ...(body.certainty !== undefined && { certainty: body.certainty }),
      ...(body.visibility !== undefined && { visibility: body.visibility }),
      ...(body.tags !== undefined && { tags: body.tags }),
      content: mergedContent as Record<string, unknown>,
    })
    .where(eq(timelineEventsTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/timeline-events/:id", async (req, res) => {
  const { id } = DeleteTimelineEventParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(timelineEventsTable)
    .where(eq(timelineEventsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Event not found" });
    return;
  }
  await db.delete(timelineEventsTable).where(eq(timelineEventsTable.id, id));
  res.status(204).end();
});

// ========== TIMELINE NODES (location placement on timeline) ==========
router.get("/projects/:id/timeline-nodes", async (req, res) => {
  const { id } = ListTimelineNodesParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(timelineNodesTable)
    .where(eq(timelineNodesTable.projectId, id))
    .orderBy(asc(timelineNodesTable.year), asc(timelineNodesTable.quarter));
  res.json(rows);
});

router.post("/projects/:id/timeline-nodes", async (req, res) => {
  const { id } = CreateTimelineNodeParams.parse(req.params);
  const body = CreateTimelineNodeBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(timelineNodesTable)
    .values({
      projectId: id,
      locationId: body.locationId,
      year: body.year,
      quarter: body.quarter,
      x: body.x ?? 0,
      y: body.y ?? 0,
      status: body.status ?? "active",
      notes: body.notes ?? "",
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/timeline-nodes/:id", async (req, res) => {
  const { id } = UpdateTimelineNodeParams.parse(req.params);
  const body = UpdateTimelineNodeBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(timelineNodesTable)
    .where(eq(timelineNodesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Node not found" });
    return;
  }
  const [updated] = await db
    .update(timelineNodesTable)
    .set({
      ...(body.locationId !== undefined && { locationId: body.locationId }),
      ...(body.year !== undefined && { year: body.year }),
      ...(body.quarter !== undefined && { quarter: body.quarter }),
      ...(body.x !== undefined && { x: body.x }),
      ...(body.y !== undefined && { y: body.y }),
      ...(body.status !== undefined && { status: body.status }),
      ...(body.notes !== undefined && { notes: body.notes }),
    })
    .where(eq(timelineNodesTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/timeline-nodes/:id", async (req, res) => {
  const { id } = DeleteTimelineNodeParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(timelineNodesTable)
    .where(eq(timelineNodesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Node not found" });
    return;
  }
  await db.delete(timelineNodesTable).where(eq(timelineNodesTable.id, id));
  res.status(204).end();
});

// ========== PRELUDE ==========
router.get("/projects/:id/prelude", async (req, res) => {
  const { id } = GetPreludeParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [row] = await db.select().from(preludesTable).where(eq(preludesTable.projectId, id));
  res.json({ projectId: id, content: row?.content ?? {} });
});

router.patch("/projects/:id/prelude", async (req, res) => {
  const { id } = UpdatePreludeParams.parse(req.params);
  const body = UpdatePreludeBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [existing] = await db.select().from(preludesTable).where(eq(preludesTable.projectId, id));
  const merged = { ...((existing?.content as object) ?? {}), ...(body.content as object) };
  if (existing) {
    await db
      .update(preludesTable)
      .set({ content: merged })
      .where(eq(preludesTable.projectId, id));
  } else {
    await db.insert(preludesTable).values({ projectId: id, content: merged });
  }
  res.json({ projectId: id, content: merged });
});

export default router;
