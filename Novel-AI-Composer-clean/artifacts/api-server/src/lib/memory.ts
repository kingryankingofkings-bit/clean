import { db } from "@workspace/db";
import {
  charactersTable,
  uniqueCharactersTable,
  storyBiblesTable,
  worldsTable,
  preludesTable,
  plotArchitecturesTable,
  stylesTable,
  locationsTable,
  timelineEventsTable,
  chaptersTable,
  scenesTable,
  relationshipsTable,
  plotlinesTable,
  projectSettingsTable,
  projectsTable,
} from "@workspace/db";
import { and, asc, desc, eq, lt } from "drizzle-orm";

export interface ProjectMemory {
  project: typeof projectsTable.$inferSelect;
  storyBible: Record<string, unknown>;
  world: Record<string, unknown>;
  prelude: Record<string, unknown>;
  plot: Record<string, unknown>;
  style: Record<string, unknown>;
  settings: Record<string, unknown>;
  characters: Array<typeof charactersTable.$inferSelect>;
  uniqueCharacters: Array<typeof uniqueCharactersTable.$inferSelect>;
  locations: Array<typeof locationsTable.$inferSelect>;
  timelineEvents: Array<typeof timelineEventsTable.$inferSelect>;
  plotlines: Array<typeof plotlinesTable.$inferSelect>;
  relationships: Array<typeof relationshipsTable.$inferSelect>;
}

export async function loadProjectMemory(
  projectId: number,
): Promise<ProjectMemory | null> {
  const [project] = await db
    .select()
    .from(projectsTable)
    .where(eq(projectsTable.id, projectId));
  if (!project) return null;

  const [storyBible] = await db
    .select()
    .from(storyBiblesTable)
    .where(eq(storyBiblesTable.projectId, projectId));
  const [world] = await db
    .select()
    .from(worldsTable)
    .where(eq(worldsTable.projectId, projectId));
  const [prelude] = await db
    .select()
    .from(preludesTable)
    .where(eq(preludesTable.projectId, projectId));
  const [plot] = await db
    .select()
    .from(plotArchitecturesTable)
    .where(eq(plotArchitecturesTable.projectId, projectId));
  const [style] = await db
    .select()
    .from(stylesTable)
    .where(eq(stylesTable.projectId, projectId));
  const [settings] = await db
    .select()
    .from(projectSettingsTable)
    .where(eq(projectSettingsTable.projectId, projectId));

  const characters = await db
    .select()
    .from(charactersTable)
    .where(eq(charactersTable.projectId, projectId))
    .orderBy(desc(charactersTable.importance));
  const uniqueCharacters = await db
    .select()
    .from(uniqueCharactersTable)
    .where(eq(uniqueCharactersTable.projectId, projectId));
  const locations = await db
    .select()
    .from(locationsTable)
    .where(eq(locationsTable.projectId, projectId));
  const timelineEvents = await db
    .select()
    .from(timelineEventsTable)
    .where(eq(timelineEventsTable.projectId, projectId))
    .orderBy(asc(timelineEventsTable.year), asc(timelineEventsTable.quarter));
  const plotlines = await db
    .select()
    .from(plotlinesTable)
    .where(eq(plotlinesTable.projectId, projectId));
  const relationships = await db
    .select()
    .from(relationshipsTable)
    .where(eq(relationshipsTable.projectId, projectId));

  return {
    project,
    storyBible: (storyBible?.content ?? {}) as Record<string, unknown>,
    world: (world?.content ?? {}) as Record<string, unknown>,
    prelude: (prelude?.content ?? {}) as Record<string, unknown>,
    plot: (plot?.content ?? {}) as Record<string, unknown>,
    style: (style?.content ?? {}) as Record<string, unknown>,
    settings: (settings?.content ?? {}) as Record<string, unknown>,
    characters,
    uniqueCharacters,
    locations,
    timelineEvents,
    plotlines,
    relationships,
  };
}

export async function loadPriorChapterMemory(
  projectId: number,
  beforeOrderIndex: number,
  limit: number = 3,
): Promise<Array<typeof chaptersTable.$inferSelect>> {
  return db
    .select()
    .from(chaptersTable)
    .where(
      and(
        eq(chaptersTable.projectId, projectId),
        lt(chaptersTable.orderIndex, beforeOrderIndex),
      ),
    )
    .orderBy(desc(chaptersTable.orderIndex))
    .limit(limit);
}

export async function loadChapterScenes(chapterId: number) {
  return db
    .select()
    .from(scenesTable)
    .where(eq(scenesTable.chapterId, chapterId))
    .orderBy(asc(scenesTable.orderIndex));
}

function summarizeStyleSliders(style: Record<string, unknown>): string {
  if (!style || typeof style !== "object") return "balanced cinematic";
  const get = (k: string) => {
    const v = (style as Record<string, unknown>)[k];
    return typeof v === "number" ? v : null;
  };
  const parts: string[] = [];
  const horror = get("horrorDread");
  if (horror !== null && horror >= 60) parts.push(`horror dread ${horror}/100`);
  const action = get("actionChoreography");
  if (action !== null && action >= 60) parts.push(`action choreography ${action}/100`);
  const sensory = get("sensoryDensity");
  if (sensory !== null) parts.push(`sensory density ${sensory}/100`);
  const pacing = get("pacing");
  if (pacing !== null) parts.push(`pacing ${pacing}/100`);
  const philo = get("philosophicalDepth");
  if (philo !== null && philo >= 60) parts.push(`philosophical depth ${philo}/100`);
  const profanity = get("profanity");
  if (profanity !== null) parts.push(`profanity ${profanity}/100`);
  const sex = get("sexualityIntensity");
  if (sex !== null) parts.push(`sexuality intensity ${sex}/100`);
  return parts.join(", ") || "balanced cinematic";
}

export function memoryToContextBlock(mem: ProjectMemory): string {
  const lines: string[] = [];
  lines.push("=== PROJECT CANON ===");
  lines.push(`Title: ${mem.project.title}`);
  lines.push(`Codename: ${mem.project.codename}`);
  lines.push(
    `Genre: ${mem.project.genre} / ${mem.project.subgenre} (audience: ${mem.project.audience})`,
  );
  lines.push(`Target: ${mem.project.targetWordCount} words / ${mem.project.targetPages} pages`);
  lines.push(`Style sliders: ${summarizeStyleSliders(mem.style)}`);
  lines.push("");
  lines.push("=== STORY BIBLE ===");
  lines.push(JSON.stringify(mem.storyBible, null, 2));
  lines.push("");
  lines.push("=== WORLD ===");
  lines.push(JSON.stringify(mem.world, null, 2));
  lines.push("");
  lines.push("=== PRELUDE (reader memory of the past) ===");
  lines.push(JSON.stringify(mem.prelude, null, 2));
  lines.push("");
  lines.push("=== PLOT ARCHITECTURE ===");
  lines.push(JSON.stringify(mem.plot, null, 2));
  lines.push("");
  lines.push("=== CHARACTERS (top by importance) ===");
  for (const c of mem.characters.slice(0, 14)) {
    lines.push(
      `- [${c.id}] ${c.name} (${c.role || c.archetype || "?"}) — importance ${c.importance}, status ${c.canonStatus}`,
    );
    if (c.summary) lines.push(`  summary: ${c.summary}`);
  }
  lines.push("");
  if (mem.uniqueCharacters.length) {
    lines.push("=== UNIQUE / COSMIC / INHUMAN ===");
    for (const u of mem.uniqueCharacters) {
      lines.push(`- [${u.id}] ${u.name} — ${u.threatClassification}`);
      if (u.summary) lines.push(`  summary: ${u.summary}`);
    }
    lines.push("");
  }
  if (mem.relationships.length) {
    lines.push("=== KEY RELATIONSHIPS ===");
    for (const r of mem.relationships.slice(0, 30)) {
      lines.push(
        `- ${r.characterAId} <-> ${r.characterBId} ${r.relationType} (trust ${r.trustLevel}, hostility ${r.hostilityLevel}, intimacy ${r.intimacyLevel})`,
      );
    }
    lines.push("");
  }
  if (mem.locations.length) {
    lines.push("=== LOCATIONS ===");
    for (const l of mem.locations.slice(0, 20)) {
      lines.push(`- [${l.id}] ${l.name} (${l.locationType}) — ${l.summary}`);
    }
    lines.push("");
  }
  if (mem.timelineEvents.length) {
    lines.push("=== TIMELINE (year/quarter) ===");
    for (const e of mem.timelineEvents.slice(0, 40)) {
      lines.push(`- ${e.year} Q${e.quarter}: ${e.title} — ${e.summary}`);
    }
    lines.push("");
  }
  if (mem.plotlines.length) {
    lines.push("=== PLOTLINES ===");
    for (const p of mem.plotlines) {
      lines.push(`- [${p.id}] ${p.name} (${p.kind}, ${p.status}) — ${p.summary}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function chapterMemorySummaries(
  chapters: Array<typeof chaptersTable.$inferSelect>,
): string {
  if (!chapters.length) return "(no prior chapters yet — this is the opening)";
  const lines: string[] = [];
  for (const c of chapters.reverse()) {
    lines.push(`--- Chapter ${c.orderIndex + 1}: ${c.title} (status: ${c.status}) ---`);
    if (c.memorySummary) lines.push(c.memorySummary);
    else if (c.summary) lines.push(c.summary);
    if (c.manuscript) {
      const tail = c.manuscript.slice(-2000);
      lines.push(`Final passages:\n${tail}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}
