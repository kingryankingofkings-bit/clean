import { Router, type IRouter } from "express";
import {
  CreateProjectBody,
  UpdateProjectBody,
  UpdateProjectParams,
  GetProjectParams,
  DeleteProjectParams,
  GetProjectDashboardParams,
  GetProjectSettingsParams,
  UpdateProjectSettingsParams,
  UpdateProjectSettingsBody,
  GetStoryBibleParams,
  UpdateStoryBibleParams,
  UpdateStoryBibleBody,
} from "@workspace/api-zod";
import {
  db,
  projectsTable,
  projectSettingsTable,
  storyBiblesTable,
  charactersTable,
  uniqueCharactersTable,
  relationshipsTable,
  locationsTable,
  timelineEventsTable,
  plotlinesTable,
  scenesTable,
  chaptersTable,
  worldsTable,
  preludesTable,
  plotArchitecturesTable,
  stylesTable,
  continuityWarningsTable,
  activityLogTable,
} from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject, getUserId } from "../lib/requireAuth";
import { invalidateProjectLlm } from "../lib/llm";

const router: IRouter = Router();

router.use(requireAuth);

router.get("/projects", async (req, res) => {
  const rows = await db
    .select()
    .from(projectsTable)
    .where(eq(projectsTable.ownerId, getUserId(req)))
    .orderBy(desc(projectsTable.updatedAt));
  res.json(rows);
});

router.post("/projects", async (req, res) => {
  const body = CreateProjectBody.parse(req.body);
  const [created] = await db
    .insert(projectsTable)
    .values({
      ownerId: getUserId(req),
      title: body.title,
      codename: body.codename ?? "",
      genre: body.genre ?? "sci-fi",
      subgenre: body.subgenre ?? "horror",
      audience: body.audience ?? "adult",
      targetPages: body.targetPages ?? 400,
      targetWordCount: body.targetWordCount ?? 110000,
      seriesId: body.seriesId ?? null,
      seriesOrder: body.seriesOrder ?? 0,
    })
    .returning();
  await db.insert(projectSettingsTable).values({ projectId: created!.id, content: {} });
  await db.insert(storyBiblesTable).values({ projectId: created!.id, content: {} });
  await db.insert(worldsTable).values({ projectId: created!.id, content: {} });
  await db.insert(preludesTable).values({ projectId: created!.id, content: {} });
  await db.insert(plotArchitecturesTable).values({ projectId: created!.id, content: {} });
  await db.insert(stylesTable).values({ projectId: created!.id, content: {} });
  await db
    .insert(activityLogTable)
    .values({ projectId: created!.id, kind: "project", label: `Project "${created!.title}" created` });
  res.status(201).json(created);
});

router.get("/projects/:id", async (req, res) => {
  const { id } = GetProjectParams.parse(req.params);
  const project = await loadOwnedProject(getUserId(req), id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  res.json(project);
});

router.patch("/projects/:id", async (req, res) => {
  const { id } = UpdateProjectParams.parse(req.params);
  const body = UpdateProjectBody.parse(req.body);
  const project = await loadOwnedProject(getUserId(req), id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [updated] = await db
    .update(projectsTable)
    .set(body)
    .where(eq(projectsTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/projects/:id", async (req, res) => {
  const { id } = DeleteProjectParams.parse(req.params);
  const project = await loadOwnedProject(getUserId(req), id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  await db.delete(projectsTable).where(eq(projectsTable.id, id));
  res.status(204).end();
});

router.get("/projects/:id/dashboard", async (req, res) => {
  const { id } = GetProjectDashboardParams.parse(req.params);
  const project = await loadOwnedProject(getUserId(req), id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [
    characters,
    uniqueCharacters,
    locations,
    timelineEvents,
    plotlines,
    chapters,
    scenes,
    relationships,
    continuityWarnings,
    recent,
  ] = await Promise.all([
    db.select().from(charactersTable).where(eq(charactersTable.projectId, id)),
    db
      .select()
      .from(uniqueCharactersTable)
      .where(eq(uniqueCharactersTable.projectId, id)),
    db.select().from(locationsTable).where(eq(locationsTable.projectId, id)),
    db
      .select()
      .from(timelineEventsTable)
      .where(eq(timelineEventsTable.projectId, id)),
    db.select().from(plotlinesTable).where(eq(plotlinesTable.projectId, id)),
    db.select().from(chaptersTable).where(eq(chaptersTable.projectId, id)),
    db
      .select({ id: scenesTable.id })
      .from(scenesTable)
      .innerJoin(chaptersTable, eq(scenesTable.chapterId, chaptersTable.id))
      .where(eq(chaptersTable.projectId, id)),
    db
      .select()
      .from(relationshipsTable)
      .where(eq(relationshipsTable.projectId, id)),
    db
      .select()
      .from(continuityWarningsTable)
      .where(eq(continuityWarningsTable.projectId, id)),
    db
      .select()
      .from(activityLogTable)
      .where(eq(activityLogTable.projectId, id))
      .orderBy(desc(activityLogTable.createdAt))
      .limit(20),
  ]);
  const wordsWritten = chapters.reduce((s, c) => s + (c.wordCount ?? 0), 0);
  const chaptersDrafted = chapters.filter(
    (c) =>
      c.status === "drafted" ||
      c.status === "final" ||
      c.status === "approved",
  ).length;
  const totalChaptersPlanned =
    chapters.length || Math.max(1, Math.round(project.targetPages / 18));
  const targetWords = project.targetWordCount ?? 0;
  const estimatedPages = Math.round(wordsWritten / 275);
  res.json({
    projectId: id,
    counts: {
      characters: characters.length,
      uniqueCharacters: uniqueCharacters.length,
      locations: locations.length,
      timelineEvents: timelineEvents.length,
      plotlines: plotlines.length,
      chapters: chapters.length,
      scenes: scenes.length,
      relationships: relationships.length,
      continuityWarnings: continuityWarnings.length,
    },
    progress: {
      outlineComplete: chapters.length > 0,
      chaptersDrafted,
      totalChaptersPlanned,
      wordsWritten,
      targetWords,
      estimatedPages,
    },
    recent: recent.map((r) => ({
      id: r.id,
      kind: r.kind,
      label: r.label,
      at:
        r.createdAt instanceof Date
          ? r.createdAt.toISOString()
          : String(r.createdAt),
    })),
  });
});

router.get("/projects/:id/settings", async (req, res) => {
  const { id } = GetProjectSettingsParams.parse(req.params);
  const project = await loadOwnedProject(getUserId(req), id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [row] = await db
    .select()
    .from(projectSettingsTable)
    .where(eq(projectSettingsTable.projectId, id));
  res.json({ projectId: id, content: row?.content ?? {} });
});

router.patch("/projects/:id/settings", async (req, res) => {
  const { id } = UpdateProjectSettingsParams.parse(req.params);
  const body = UpdateProjectSettingsBody.parse(req.body);
  const project = await loadOwnedProject(getUserId(req), id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [existing] = await db
    .select()
    .from(projectSettingsTable)
    .where(eq(projectSettingsTable.projectId, id));
  const merged = { ...((existing?.content as object) ?? {}), ...(body.content as object) };
  if (existing) {
    await db
      .update(projectSettingsTable)
      .set({ content: merged })
      .where(eq(projectSettingsTable.projectId, id));
  } else {
    await db.insert(projectSettingsTable).values({ projectId: id, content: merged });
  }
  invalidateProjectLlm(id);
  res.json({ projectId: id, content: merged });
});

router.get("/projects/:id/bible", async (req, res) => {
  const { id } = GetStoryBibleParams.parse(req.params);
  const project = await loadOwnedProject(getUserId(req), id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [row] = await db
    .select()
    .from(storyBiblesTable)
    .where(eq(storyBiblesTable.projectId, id));
  res.json({ projectId: id, content: row?.content ?? {} });
});

router.patch("/projects/:id/bible", async (req, res) => {
  const { id } = UpdateStoryBibleParams.parse(req.params);
  const body = UpdateStoryBibleBody.parse(req.body);
  const project = await loadOwnedProject(getUserId(req), id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [existing] = await db
    .select()
    .from(storyBiblesTable)
    .where(eq(storyBiblesTable.projectId, id));
  const merged = { ...((existing?.content as object) ?? {}), ...(body.content as object) };
  if (existing) {
    await db
      .update(storyBiblesTable)
      .set({ content: merged })
      .where(eq(storyBiblesTable.projectId, id));
  } else {
    await db.insert(storyBiblesTable).values({ projectId: id, content: merged });
  }
  res.json({ projectId: id, content: merged });
});

export default router;
