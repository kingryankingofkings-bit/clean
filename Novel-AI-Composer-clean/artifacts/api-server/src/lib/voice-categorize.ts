import {
  db,
  charactersTable,
  locationsTable,
  infoDumpsTable,
  timelineEventsTable,
  noteBubblesTable,
  learnedPreferencesTable,
} from "@workspace/db";
import { invalidateLearnedPrefs } from "./llm";

export interface CategorizedItems {
  characters?: Array<{
    name?: string;
    role?: string;
    archetype?: string;
    importance?: number;
    tags?: string[];
    summary?: string;
    content?: Record<string, unknown>;
  }>;
  locations?: Array<{
    name?: string;
    locationType?: string;
    region?: string;
    tags?: string[];
    summary?: string;
    content?: Record<string, unknown>;
  }>;
  timelineEvents?: Array<{
    title?: string;
    year?: number;
    quarter?: number;
    eventType?: string;
    finerDate?: string;
    tags?: string[];
    summary?: string;
    content?: Record<string, unknown>;
  }>;
  infoDumps?: Array<{ title?: string; source?: string; content?: string }>;
  noteBubbles?: Array<{ text?: string }>;
  learnedPrefs?: Array<{ kind?: string; content?: string }>;
  summary?: string;
}

export interface CategorizeCounts {
  characters: number;
  locations: number;
  timelineEvents: number;
  infoDumps: number;
  noteBubbles: number;
  learnedPrefs: number;
  summary: string;
}

const BUBBLE_PALETTE = [
  "#fde68a",
  "#bbf7d0",
  "#bfdbfe",
  "#fbcfe8",
  "#fed7aa",
  "#e9d5ff",
];

export const VOICE_SYSTEM = `You are an expert story-bible archivist for a sci-fi/horror/action novel project.
You receive a raw voice transcript from the author (often rambling, partial, mid-thought).
Parse it and route every distinct piece of information into the correct category.
Never invent facts beyond what the author said. If something is uncertain, prefer noteBubbles.

Categories:
- characters: a person/being. {name, role?, summary}
- locations: a place. {name, locationType?, summary}
- timelineEvents: something that happens at a specific time. {title, year (int), quarter (1-4), summary}
- infoDumps: lore / world / research / scene fragments. {title, source ("voice"), content}
- noteBubbles: stray thoughts, vibes, reminders. {text}
- learnedPrefs: stylistic / process preferences for how the AI should help going forward.
  {kind: "style" | "tone" | "process" | "voice" | "other", content}

Return strict JSON of shape:
{
  "characters": [...], "locations": [...], "timelineEvents": [...],
  "infoDumps": [...], "noteBubbles": [...], "learnedPrefs": [...],
  "summary": "<one-sentence recap of what was captured>"
}
If a section has nothing, return [].`;

export async function persistCategorized(
  projectId: number,
  cat: CategorizedItems,
): Promise<CategorizeCounts> {
  const str = (v: unknown, max: number): string => {
    if (v == null) return "";
    if (typeof v === "string") return v.slice(0, max);
    if (typeof v === "number" || typeof v === "boolean")
      return String(v).slice(0, max);
    try {
      return JSON.stringify(v).slice(0, max);
    } catch {
      return "";
    }
  };
  const strArr = (v: unknown, max: number): string[] => {
    if (!Array.isArray(v)) return [];
    return v
      .filter((x) => typeof x === "string" && x.trim().length > 0)
      .slice(0, max) as string[];
  };
  const obj = (v: unknown): Record<string, unknown> => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    return v as Record<string, unknown>;
  };
  const num = (v: unknown, def: number, lo: number, hi: number): number => {
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.min(hi, Math.max(lo, n));
  };

  const charRows = (cat.characters ?? [])
    .filter((c) => typeof c.name === "string" && c.name.trim())
    .map((c) => ({
      projectId,
      name: str(c.name, 255).trim(),
      role: str(c.role, 128),
      archetype: str(c.archetype, 128),
      importance: c.importance == null ? 50 : num(c.importance, 50, 0, 100),
      tags: strArr(c.tags, 20),
      summary: str(c.summary, 8000),
      content: obj(c.content),
    }));

  const locRows = (cat.locations ?? [])
    .filter((l) => typeof l.name === "string" && l.name.trim())
    .map((l) => ({
      projectId,
      name: str(l.name, 255).trim(),
      locationType: str(l.locationType, 128),
      region: str(l.region, 128),
      tags: strArr(l.tags, 20),
      summary: str(l.summary, 8000),
      content: obj(l.content),
    }));

  const teRows = (cat.timelineEvents ?? [])
    .filter(
      (t) =>
        typeof t.title === "string" &&
        t.title.trim() &&
        Number.isFinite(Number(t.year)),
    )
    .map((t) => ({
      projectId,
      title: str(t.title, 255).trim(),
      year: Math.trunc(Number(t.year)),
      quarter: num(t.quarter, 1, 1, 4),
      eventType: str(t.eventType, 64),
      finerDate: str(t.finerDate, 64),
      tags: strArr(t.tags, 20),
      summary: str(t.summary, 8000),
      content: obj(t.content),
    }));

  const dumpRows = (cat.infoDumps ?? [])
    .map((d) => ({
      projectId,
      title: str(d.title, 255) || "Voice capture",
      source: "voice",
      content: str(d.content, 100000),
    }))
    .filter((d) => d.content.trim().length > 0);

  const bubbleRows = (cat.noteBubbles ?? [])
    .map((b, i) => ({
      projectId,
      x: 40 + (i % 5) * 240,
      y: 80 + Math.floor(i / 5) * 160,
      width: 220,
      height: 140,
      color: BUBBLE_PALETTE[i % BUBBLE_PALETTE.length]!,
      text: str(b.text, 4000),
    }))
    .filter((b) => b.text.trim().length > 0);

  const prefRows = (cat.learnedPrefs ?? [])
    .map((p) => ({
      projectId,
      kind: str(p.kind, 64) || "other",
      content: str(p.content, 4000),
    }))
    .filter((p) => p.content.trim().length > 0);

  await db.transaction(async (tx) => {
    if (charRows.length) await tx.insert(charactersTable).values(charRows);
    if (locRows.length) await tx.insert(locationsTable).values(locRows);
    if (teRows.length) await tx.insert(timelineEventsTable).values(teRows);
    if (dumpRows.length) await tx.insert(infoDumpsTable).values(dumpRows);
    if (bubbleRows.length) await tx.insert(noteBubblesTable).values(bubbleRows);
    if (prefRows.length) await tx.insert(learnedPreferencesTable).values(prefRows);
  });

  if (prefRows.length) invalidateLearnedPrefs(projectId);

  return {
    characters: charRows.length,
    locations: locRows.length,
    timelineEvents: teRows.length,
    infoDumps: dumpRows.length,
    noteBubbles: bubbleRows.length,
    learnedPrefs: prefRows.length,
    summary: cat.summary ?? "",
  };
}
