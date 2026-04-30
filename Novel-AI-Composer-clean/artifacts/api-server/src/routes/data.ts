import { Router, type IRouter } from "express";
import {
  CreateExportParams,
  CreateExportBody,
  ListSnapshotsParams,
  CreateSnapshotParams,
  CreateSnapshotBody,
  RestoreSnapshotParams,
  ImportProjectDataParams,
  ImportProjectDataBody,
} from "@workspace/api-zod";
import {
  db,
  projectsTable,
  projectSettingsTable,
  storyBiblesTable,
  worldsTable,
  preludesTable,
  plotArchitecturesTable,
  stylesTable,
  charactersTable,
  uniqueCharactersTable,
  relationshipsTable,
  locationsTable,
  timelineEventsTable,
  timelineNodesTable,
  plotlinesTable,
  chaptersTable,
  scenesTable,
  continuityWarningsTable,
  snapshotsTable,
} from "@workspace/db";
import { asc, desc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject, getUserId } from "../lib/requireAuth";
import { loadProjectMemory } from "../lib/memory";
import { renderDocxBase64, renderEpubBase64 } from "../lib/manuscript-export";

const router: IRouter = Router();

router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
    const user = req.user as { id?: string } | undefined;
    if (!user?.id) return null;
    return loadOwnedProject(user.id, projectId);
  }

async function gatherFullProject(projectId: number) {
  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));
  if (!project) return null;
  const [settings] = await db
    .select()
    .from(projectSettingsTable)
    .where(eq(projectSettingsTable.projectId, projectId));
  const [storyBible] = await db
    .select()
    .from(storyBiblesTable)
    .where(eq(storyBiblesTable.projectId, projectId));
  const [world] = await db.select().from(worldsTable).where(eq(worldsTable.projectId, projectId));
  const [prelude] = await db
    .select()
    .from(preludesTable)
    .where(eq(preludesTable.projectId, projectId));
  const [plot] = await db
    .select()
    .from(plotArchitecturesTable)
    .where(eq(plotArchitecturesTable.projectId, projectId));
  const [style] = await db.select().from(stylesTable).where(eq(stylesTable.projectId, projectId));
  const characters = await db
    .select()
    .from(charactersTable)
    .where(eq(charactersTable.projectId, projectId));
  const uniqueCharacters = await db
    .select()
    .from(uniqueCharactersTable)
    .where(eq(uniqueCharactersTable.projectId, projectId));
  const relationships = await db
    .select()
    .from(relationshipsTable)
    .where(eq(relationshipsTable.projectId, projectId));
  const locations = await db
    .select()
    .from(locationsTable)
    .where(eq(locationsTable.projectId, projectId));
  const timelineEvents = await db
    .select()
    .from(timelineEventsTable)
    .where(eq(timelineEventsTable.projectId, projectId))
    .orderBy(asc(timelineEventsTable.year), asc(timelineEventsTable.quarter));
  const timelineNodes = await db
    .select()
    .from(timelineNodesTable)
    .where(eq(timelineNodesTable.projectId, projectId));
  const plotlines = await db
    .select()
    .from(plotlinesTable)
    .where(eq(plotlinesTable.projectId, projectId));
  const chapters = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.projectId, projectId))
    .orderBy(asc(chaptersTable.orderIndex));
  const scenesByChapter: Record<number, Array<typeof scenesTable.$inferSelect>> = {};
  for (const ch of chapters) {
    scenesByChapter[ch.id] = await db
      .select()
      .from(scenesTable)
      .where(eq(scenesTable.chapterId, ch.id))
      .orderBy(asc(scenesTable.orderIndex));
  }
  const continuityWarnings = await db
    .select()
    .from(continuityWarningsTable)
    .where(eq(continuityWarningsTable.projectId, projectId));
  return {
    project,
    settings: settings?.content ?? {},
    storyBible: storyBible?.content ?? {},
    world: world?.content ?? {},
    prelude: prelude?.content ?? {},
    plot: plot?.content ?? {},
    style: style?.content ?? {},
    characters,
    uniqueCharacters,
    relationships,
    locations,
    timelineEvents,
    timelineNodes,
    plotlines,
    chapters,
    scenesByChapter,
    continuityWarnings,
  };
}

function manuscriptMarkdown(
  project: typeof projectsTable.$inferSelect,
  chapters: Array<typeof chaptersTable.$inferSelect>,
): string {
  const lines: string[] = [];
  lines.push(`# ${project.title}`);
  if (project.codename) lines.push(`*${project.codename}*`);
  lines.push("");
  for (const c of chapters) {
    lines.push(`## Chapter ${c.orderIndex + 1}: ${c.title}`);
    lines.push("");
    lines.push(c.manuscript || "*(unwritten)*");
    lines.push("");
  }
  return lines.join("\n");
}

function canonMarkdown(full: NonNullable<Awaited<ReturnType<typeof gatherFullProject>>>): string {
  const lines: string[] = [];
  lines.push(`# ${full.project.title} — Canon`);
  lines.push("");
  lines.push("## Story Bible");
  lines.push("```json");
  lines.push(JSON.stringify(full.storyBible, null, 2));
  lines.push("```");
  lines.push("## World");
  lines.push("```json");
  lines.push(JSON.stringify(full.world, null, 2));
  lines.push("```");
  lines.push("## Prelude");
  lines.push("```json");
  lines.push(JSON.stringify(full.prelude, null, 2));
  lines.push("```");
  lines.push("## Plot Architecture");
  lines.push("```json");
  lines.push(JSON.stringify(full.plot, null, 2));
  lines.push("```");
  lines.push("## Characters");
  for (const c of full.characters) {
    lines.push(`### ${c.name} (${c.role || c.archetype})`);
    lines.push(c.summary || "");
    lines.push("```json");
    lines.push(JSON.stringify(c.content, null, 2));
    lines.push("```");
  }
  lines.push("## Locations");
  for (const l of full.locations) {
    lines.push(`### ${l.name} (${l.locationType})`);
    lines.push(l.summary || "");
  }
  lines.push("## Timeline");
  for (const e of full.timelineEvents) {
    lines.push(`- ${e.year} Q${e.quarter} — ${e.title}: ${e.summary}`);
  }
  return lines.join("\n");
}

function outlineMarkdown(full: NonNullable<Awaited<ReturnType<typeof gatherFullProject>>>): string {
  const lines: string[] = [];
  lines.push(`# ${full.project.title} — Outline`);
  lines.push("");
  for (const c of full.chapters) {
    lines.push(`## Chapter ${c.orderIndex + 1}: ${c.title}`);
    lines.push(`*Act ${c.actNumber} — Status: ${c.status}*`);
    if (c.summary) lines.push(c.summary);
    if (c.plan) lines.push(`\n${c.plan}`);
    const scenes = full.scenesByChapter[c.id] ?? [];
    if (scenes.length) {
      lines.push("\n### Scenes");
      for (const s of scenes) {
        lines.push(`- **${s.title}** — ${s.purpose}`);
        if (s.beats) lines.push(`  ${s.beats.replace(/\n/g, "  \n  ")}`);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}

function continuityMarkdown(full: NonNullable<Awaited<ReturnType<typeof gatherFullProject>>>): string {
  const lines: string[] = [`# ${full.project.title} — Continuity Warnings`, ""];
  for (const w of full.continuityWarnings) {
    lines.push(`## [${w.severity}] ${w.title}`);
    lines.push(`*${w.kind} · ${w.status}*`);
    lines.push(w.body);
    if (w.resolutionNote) lines.push(`> Resolution: ${w.resolutionNote}`);
    lines.push("");
  }
  return lines.join("\n");
}

router.post("/projects/:id/export", async (req, res) => {
  const { id } = CreateExportParams.parse(req.params);
  const body = CreateExportBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const full = await gatherFullProject(id);
  if (!full) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const scope = body.scope ?? "manuscript";
  let data = "";
  let contentType = "text/plain";
  let encoding: "utf8" | "base64" = "utf8";
  let filename: string | undefined;

  if (body.format === "docx" || body.format === "epub") {
    if (scope !== "manuscript") {
      res.status(400).json({
        error: `Format ${body.format} only supports scope=manuscript`,
      });
      return;
    }
    const settingsContent =
      (full.settings as Record<string, unknown> | undefined) ?? {};
    const storyBibleContent =
      (full.storyBible as Record<string, unknown> | undefined) ?? {};
    const exportProject = {
      id: full.project.id,
      title: full.project.title,
      authorName:
        typeof settingsContent.authorName === "string"
          ? (settingsContent.authorName as string)
          : null,
      logline:
        typeof storyBibleContent.logline === "string"
          ? (storyBibleContent.logline as string)
          : null,
    };
    const exportChapters = full.chapters.map((c) => ({
      id: c.id,
      orderIndex: c.orderIndex,
      title: c.title,
      manuscript: c.manuscript ?? "",
    }));
    try {
      const result =
        body.format === "docx"
          ? await renderDocxBase64(exportProject, exportChapters)
          : await renderEpubBase64(exportProject, exportChapters);
      data = result.data;
      filename = result.filename;
      encoding = "base64";
      contentType =
        body.format === "docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "application/epub+zip";
    } catch (err: unknown) {
      req.log?.error({ err }, "binary export failed");
      res.status(500).json({ error: "Export failed" });
      return;
    }
  } else if (body.format === "json") {
    data = JSON.stringify(full, null, 2);
    contentType = "application/json";
  } else {
    let md = "";
    if (scope === "manuscript") md = manuscriptMarkdown(full.project, full.chapters);
    else if (scope === "canon") md = canonMarkdown(full);
    else if (scope === "outline") md = outlineMarkdown(full);
    else if (scope === "continuity") md = continuityMarkdown(full);
    else
      md = [
        manuscriptMarkdown(full.project, full.chapters),
        "\n\n",
        canonMarkdown(full),
        "\n\n",
        outlineMarkdown(full),
        "\n\n",
        continuityMarkdown(full),
      ].join("\n");
    if (body.format === "html") {
      data = `<!doctype html><html><head><meta charset="utf-8"><title>${full.project.title}</title></head><body><pre>${md.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre></body></html>`;
      contentType = "text/html";
    } else if (body.format === "txt") {
      data = md.replace(/[#*`>]/g, "");
      contentType = "text/plain";
    } else {
      data = md;
      contentType = "text/markdown";
    }
  }
  res.json({
    format: body.format,
    scope,
    contentType,
    data,
    encoding,
    filename,
    generatedAt: new Date(),
  });
});

router.get("/projects/:id/snapshots", async (req, res) => {
  const { id } = ListSnapshotsParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select({
      id: snapshotsTable.id,
      projectId: snapshotsTable.projectId,
      label: snapshotsTable.label,
      notes: snapshotsTable.notes,
      createdAt: snapshotsTable.createdAt,
    })
    .from(snapshotsTable)
    .where(eq(snapshotsTable.projectId, id))
    .orderBy(desc(snapshotsTable.createdAt));
  res.json(rows);
});

router.post("/projects/:id/snapshots", async (req, res) => {
  const { id } = CreateSnapshotParams.parse(req.params);
  const body = CreateSnapshotBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const full = await gatherFullProject(id);
  if (!full) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(snapshotsTable)
    .values({
      projectId: id,
      label: body.label,
      notes: body.notes ?? "",
      data: full as unknown as Record<string, unknown>,
    })
    .returning({
      id: snapshotsTable.id,
      projectId: snapshotsTable.projectId,
      label: snapshotsTable.label,
      notes: snapshotsTable.notes,
      createdAt: snapshotsTable.createdAt,
    });
  res.status(201).json(created);
});

async function replaceProjectData(
  projectId: number,
  data: NonNullable<Awaited<ReturnType<typeof gatherFullProject>>>,
) {
  // Wipe owned children (project itself stays)
  await db.delete(scenesTable).where(eq(scenesTable.chapterId, -1)); // no-op safety
  const oldChapters = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.projectId, projectId));
  for (const ch of oldChapters) {
    await db.delete(scenesTable).where(eq(scenesTable.chapterId, ch.id));
  }
  await db.delete(chaptersTable).where(eq(chaptersTable.projectId, projectId));
  await db.delete(charactersTable).where(eq(charactersTable.projectId, projectId));
  await db.delete(uniqueCharactersTable).where(eq(uniqueCharactersTable.projectId, projectId));
  await db.delete(relationshipsTable).where(eq(relationshipsTable.projectId, projectId));
  await db.delete(locationsTable).where(eq(locationsTable.projectId, projectId));
  await db.delete(timelineEventsTable).where(eq(timelineEventsTable.projectId, projectId));
  await db.delete(timelineNodesTable).where(eq(timelineNodesTable.projectId, projectId));
  await db.delete(plotlinesTable).where(eq(plotlinesTable.projectId, projectId));
  await db.delete(continuityWarningsTable).where(eq(continuityWarningsTable.projectId, projectId));

  // restore singleton tables (upsert via update or insert)
  const upsertSingleton = async (
    table:
      | typeof projectSettingsTable
      | typeof storyBiblesTable
      | typeof worldsTable
      | typeof preludesTable
      | typeof plotArchitecturesTable
      | typeof stylesTable,
    key: keyof typeof data,
  ) => {
    const content = (data[key] as Record<string, unknown>) ?? {};
    const [existing] = await db.select().from(table).where(eq(table.projectId, projectId));
    if (existing) {
      await db.update(table).set({ content }).where(eq(table.projectId, projectId));
    } else {
      await db.insert(table).values({ projectId, content });
    }
  };
  await upsertSingleton(projectSettingsTable, "settings");
  await upsertSingleton(storyBiblesTable, "storyBible");
  await upsertSingleton(worldsTable, "world");
  await upsertSingleton(preludesTable, "prelude");
  await upsertSingleton(plotArchitecturesTable, "plot");
  await upsertSingleton(stylesTable, "style");

  // restore arrays
  const characterIdMap = new Map<number, number>();
  for (const c of data.characters) {
    const [created] = await db
      .insert(charactersTable)
      .values({ ...c, id: undefined as unknown as number, projectId })
      .returning();
    characterIdMap.set(c.id, created!.id);
  }
  for (const c of data.uniqueCharacters) {
    await db.insert(uniqueCharactersTable).values({ ...c, id: undefined as unknown as number, projectId });
  }
  for (const r of data.relationships) {
    await db.insert(relationshipsTable).values({
      ...r,
      id: undefined as unknown as number,
      projectId,
      characterAId: characterIdMap.get(r.characterAId) ?? r.characterAId,
      characterBId: characterIdMap.get(r.characterBId) ?? r.characterBId,
    });
  }
  const locationIdMap = new Map<number, number>();
  for (const l of data.locations) {
    const [created] = await db
      .insert(locationsTable)
      .values({ ...l, id: undefined as unknown as number, projectId })
      .returning();
    locationIdMap.set(l.id, created!.id);
  }
  for (const e of data.timelineEvents) {
    await db.insert(timelineEventsTable).values({ ...e, id: undefined as unknown as number, projectId });
  }
  for (const n of data.timelineNodes) {
    await db.insert(timelineNodesTable).values({
      ...n,
      id: undefined as unknown as number,
      projectId,
      locationId: locationIdMap.get(n.locationId) ?? n.locationId,
    });
  }
  for (const p of data.plotlines) {
    await db.insert(plotlinesTable).values({ ...p, id: undefined as unknown as number, projectId });
  }
  for (const ch of data.chapters) {
    const [createdCh] = await db
      .insert(chaptersTable)
      .values({ ...ch, id: undefined as unknown as number, projectId })
      .returning();
    const oldScenes = data.scenesByChapter[ch.id] ?? [];
    for (const s of oldScenes) {
      await db.insert(scenesTable).values({
        ...s,
        id: undefined as unknown as number,
        chapterId: createdCh!.id,
        povCharacterId: s.povCharacterId
          ? (characterIdMap.get(s.povCharacterId) ?? s.povCharacterId)
          : null,
        locationId: s.locationId ? (locationIdMap.get(s.locationId) ?? s.locationId) : null,
      });
    }
  }
  for (const w of data.continuityWarnings) {
    await db.insert(continuityWarningsTable).values({
      ...w,
      id: undefined as unknown as number,
      projectId,
    });
  }
}

router.post("/snapshots/:id/restore", async (req, res) => {
  const { id } = RestoreSnapshotParams.parse(req.params);
  const [snapshot] = await db.select().from(snapshotsTable).where(eq(snapshotsTable.id, id));
  if (!snapshot || !(await ownProject(req, snapshot.projectId))) {
    res.status(404).json({ error: "Snapshot not found" });
    return;
  }
  const data = snapshot.data as unknown as NonNullable<
    Awaited<ReturnType<typeof gatherFullProject>>
  >;
  try {
    await replaceProjectData(snapshot.projectId, data);
  } catch (err) {
    req.log?.error({ err }, "snapshot restore failed");
    res.status(500).json({ error: "Restore failed" });
    return;
  }
  res.json({ snapshotId: id, projectId: snapshot.projectId, restoredAt: new Date() });
});

router.post("/projects/:id/import", async (req, res) => {
  const { id } = ImportProjectDataParams.parse(req.params);
  const body = ImportProjectDataBody.parse(req.body);
  const project = req.isAuthenticated() ? await loadOwnedProject(getUserId(req), id) : null;
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  let parsed: NonNullable<Awaited<ReturnType<typeof gatherFullProject>>>;
  try {
    parsed = JSON.parse(body.data) as NonNullable<
      Awaited<ReturnType<typeof gatherFullProject>>
    >;
  } catch {
    res.status(400).json({ error: "Invalid JSON" });
    return;
  }
  if (body.mode === "replace") {
    await replaceProjectData(id, parsed);
  } else {
    // merge: just append characters, locations, chapters, etc. without wiping
    for (const c of parsed.characters ?? []) {
      await db.insert(charactersTable).values({ ...c, id: undefined as unknown as number, projectId: id });
    }
    for (const l of parsed.locations ?? []) {
      await db.insert(locationsTable).values({ ...l, id: undefined as unknown as number, projectId: id });
    }
    for (const ch of parsed.chapters ?? []) {
      await db.insert(chaptersTable).values({ ...ch, id: undefined as unknown as number, projectId: id });
    }
  }
  const [refreshed] = await db.select().from(projectsTable).where(eq(projectsTable.id, id));
  res.json(refreshed);
});

export default router;

void loadProjectMemory;
