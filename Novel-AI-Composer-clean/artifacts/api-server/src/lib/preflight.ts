import { db, chaptersTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { loadProjectMemory } from "./memory";

export interface Finding {
  id: string;
  severity: "blocking" | "important" | "suggestion";
  kind: string;
  title: string;
  body: string;
  relatedIds?: string[];
}

export interface PreflightReport {
  generatedAt: Date;
  findings: Finding[];
  blockingCount: number;
  importantCount: number;
  suggestionCount: number;
  estimatedWords: number;
  estimatedPages: number;
  styleSummary: string;
}

function styleSummary(style: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(style ?? {})) {
    if (typeof v === "number") parts.push(`${k}=${v}`);
  }
  return parts.length ? parts.join(", ") : "default sliders";
}

export async function runPreflight(projectId: number): Promise<PreflightReport> {
  const findings: Finding[] = [];
  const mem = await loadProjectMemory(projectId);
  if (!mem) {
    return {
      generatedAt: new Date(),
      findings: [
        {
          id: "no-project",
          severity: "blocking",
          kind: "project",
          title: "Project not found",
          body: "No project memory could be loaded.",
        },
      ],
      blockingCount: 1,
      importantCount: 0,
      suggestionCount: 0,
      estimatedWords: 0,
      estimatedPages: 0,
      styleSummary: "n/a",
    };
  }

  const chapters = await db
    .select()
    .from(chaptersTable)
    .where(eq(chaptersTable.projectId, projectId));
  const planned = chapters.filter((c) => c.status !== "skipped");
  const drafted = chapters.filter((c) => c.status === "drafted" || c.status === "final" || c.status === "approved");

  if (planned.length === 0) {
    findings.push({
      id: "no-chapters",
      severity: "blocking",
      kind: "structure",
      title: "No chapters planned",
      body: "Add at least one chapter before running a Final compile.",
    });
  }

  for (const c of planned) {
    if (!c.title.trim()) {
      findings.push({
        id: `chapter-${c.id}-title`,
        severity: "important",
        kind: "chapter",
        title: `Chapter ${c.orderIndex + 1} has no title`,
        body: "Untitled chapters reduce structural memory and break exports.",
        relatedIds: [`chapter:${c.id}`],
      });
    }
    if (!c.summary.trim() && !c.plan.trim()) {
      findings.push({
        id: `chapter-${c.id}-plan`,
        severity: "important",
        kind: "chapter",
        title: `Chapter ${c.orderIndex + 1} has no plan or summary`,
        body: "The Final compile uses chapter plans to scaffold scenes. Add a plan or summary.",
        relatedIds: [`chapter:${c.id}`],
      });
    }
  }

  if (!mem.storyBible || Object.keys(mem.storyBible).length === 0) {
    findings.push({
      id: "story-bible-empty",
      severity: "important",
      kind: "canon",
      title: "Story bible is empty",
      body: "Without premise, themes, and omniscient narration rules the model improvises freely.",
    });
  }

  if (!mem.world || Object.keys(mem.world).length === 0) {
    findings.push({
      id: "world-empty",
      severity: "suggestion",
      kind: "canon",
      title: "World building is empty",
      body: "Sci-fi/horror benefits from explicit lexicon, factions, and tech rules.",
    });
  }

  if (mem.characters.length === 0) {
    findings.push({
      id: "no-characters",
      severity: "blocking",
      kind: "canon",
      title: "No characters defined",
      body: "Add at least one character before compiling.",
    });
  }

  for (const c of mem.characters) {
    if (c.canonStatus === "draft" && c.importance >= 70) {
      findings.push({
        id: `char-${c.id}-draft`,
        severity: "important",
        kind: "character",
        title: `Important character "${c.name}" is still a draft`,
        body: "Approve or lock high-importance characters before the Final pass.",
        relatedIds: [`character:${c.id}`],
      });
    }
  }

  if (!mem.prelude || Object.keys(mem.prelude).length === 0) {
    findings.push({
      id: "prelude-empty",
      severity: "suggestion",
      kind: "memory",
      title: "Prelude is empty",
      body: "A prelude gives the narrator a foundation of remembered events and reader promises.",
    });
  }

  if (!mem.plot || Object.keys(mem.plot).length === 0) {
    findings.push({
      id: "plot-empty",
      severity: "important",
      kind: "structure",
      title: "Plot architecture is empty",
      body: "Add at least the master plot, climax, and ending so the compile lands.",
    });
  }

  if (mem.timelineEvents.length === 0) {
    findings.push({
      id: "timeline-empty",
      severity: "suggestion",
      kind: "structure",
      title: "Timeline has no events",
      body: "Quarter-based events anchor the omniscient narrator's awareness of the future.",
    });
  }

  // Existing draft progress
  if (drafted.length > 0 && drafted.length < planned.length) {
    findings.push({
      id: "partial-draft",
      severity: "suggestion",
      kind: "progress",
      title: `${drafted.length} of ${planned.length} chapters already drafted`,
      body: "The Final pass will resume from the earliest non-final chapter.",
    });
  }

  const wordsPerChapter = Math.round(
    (mem.project.targetWordCount || 100000) / Math.max(planned.length, 1),
  );
  const estimatedWords = wordsPerChapter * planned.length;
  const estimatedPages = Math.round(estimatedWords / 275);

  const blockingCount = findings.filter((f) => f.severity === "blocking").length;
  const importantCount = findings.filter((f) => f.severity === "important").length;
  const suggestionCount = findings.filter((f) => f.severity === "suggestion").length;

  return {
    generatedAt: new Date(),
    findings,
    blockingCount,
    importantCount,
    suggestionCount,
    estimatedWords,
    estimatedPages,
    styleSummary: styleSummary(mem.style),
  };
}
