import { db, chaptersTable, scenesTable } from "@workspace/db";
import { asc, eq } from "drizzle-orm";
import {
  loadProjectMemory,
  loadPriorChapterMemory,
  loadChapterScenes,
  memoryToContextBlock,
  chapterMemorySummaries,
} from "./memory";

export const OMNISCIENT_VOICE_LINE =
  "Strict third-person omniscient narrator. Cinematic, sensory, unflinching. R-rated content permitted, calibrated by the project's style sliders. Honor every canon detail. Use exact character and location names. No headings, no bullets — flowing prose only.";

export interface CraftContext {
  projectId: number;
  contextBlock: string;
  priorChaptersBlock: string;
  manuscriptText: string;
}

export async function loadFullManuscript(
  projectId: number,
  scopeChapterId?: number | null,
): Promise<{ block: string; words: number; chapters: Array<typeof chaptersTable.$inferSelect> }> {
  const chs = scopeChapterId
    ? await db.select().from(chaptersTable).where(eq(chaptersTable.id, scopeChapterId))
    : await db
        .select()
        .from(chaptersTable)
        .where(eq(chaptersTable.projectId, projectId))
        .orderBy(asc(chaptersTable.orderIndex));
  const parts: string[] = [];
  let words = 0;
  for (const c of chs) {
    if (c.manuscript && c.manuscript.trim()) {
      parts.push(`### Chapter ${c.orderIndex + 1}: ${c.title}\n${c.manuscript}`);
      words += c.manuscript.split(/\s+/).filter(Boolean).length;
    } else {
      const scenes = await loadChapterScenes(c.id);
      const proseParts = scenes.filter((s) => s.prose && s.prose.trim()).map((s) => s.prose);
      if (proseParts.length) {
        const text = proseParts.join("\n\n");
        parts.push(`### Chapter ${c.orderIndex + 1}: ${c.title}\n${text}`);
        words += text.split(/\s+/).filter(Boolean).length;
      }
    }
  }
  return { block: parts.join("\n\n"), words, chapters: chs };
}

export async function buildCraftContext(
  projectId: number,
  beforeOrderIndex?: number,
): Promise<CraftContext | null> {
  const mem = await loadProjectMemory(projectId);
  if (!mem) return null;
  const prior = beforeOrderIndex !== undefined
    ? await loadPriorChapterMemory(projectId, beforeOrderIndex, 3)
    : [];
  return {
    projectId,
    contextBlock: memoryToContextBlock(mem),
    priorChaptersBlock: chapterMemorySummaries(prior),
    manuscriptText: "",
  };
}

export function buildContinuePrompt(args: {
  ctx: CraftContext;
  beforeText: string;
  afterText?: string;
  targetWords: number;
  instructions?: string;
}): string {
  const { ctx, beforeText, afterText, targetWords, instructions } = args;
  return `${ctx.contextBlock}

=== PRIOR CHAPTERS (memory) ===
${ctx.priorChaptersBlock}

=== TEXT IMMEDIATELY BEFORE CURSOR ===
${beforeText}

${afterText ? `=== TEXT AFTER CURSOR (must lead naturally into this) ===\n${afterText}\n` : ""}

Continue the prose from the cursor. Match voice, POV, tense, and sensory register exactly. ~${targetWords} words. Do not summarize. Do not add chapter headings. Do not repeat the "before" text.${instructions ? `\n\nAuthor instructions: ${instructions}` : ""}`;
}

export function buildBeatSheetPrompt(args: {
  ctx: CraftContext;
  chapter: typeof chaptersTable.$inferSelect;
  sceneCount: number;
  instructions?: string;
}): string {
  const { ctx, chapter, sceneCount, instructions } = args;
  return `${ctx.contextBlock}

=== PRIOR CHAPTERS (memory) ===
${ctx.priorChaptersBlock}

=== CURRENT CHAPTER ===
Chapter ${chapter.orderIndex + 1}: ${chapter.title}
Act ${chapter.actNumber}
Summary: ${chapter.summary}
Plan:
${chapter.plan}

Break this chapter into exactly ${sceneCount} scene cards. Each scene must escalate stakes or shift the situation. Output STRICT JSON:
{
  "narrative": "<3-5 sentence chapter narrative arc>",
  "scenes": [
    { "title": "...", "purpose": "...", "beats": "- beat 1\\n- beat 2\\n- beat 3" }
  ]
}
${instructions ? `\nAuthor instructions: ${instructions}` : ""}`;
}

export function buildRewriteVariantsPrompt(args: {
  ctx: CraftContext;
  text: string;
  instructions?: string;
}): string {
  const { ctx, text, instructions } = args;
  return `${ctx.contextBlock}

Rewrite the following passage into THREE distinct variants, each taking a different craft angle. Output STRICT JSON:
{
  "variants": [
    { "angle": "tight & propulsive — cut everything that doesn't drive forward", "text": "..." },
    { "angle": "deep interiority & sensory — slow the moment, expand the perception", "text": "..." },
    { "angle": "harder edge — heighten dread / threat / consequence; sharper diction", "text": "..." }
  ]
}

Original passage:
"""
${text}
"""
${instructions ? `\nAuthor instructions: ${instructions}` : ""}`;
}

export interface AnalysisKind {
  kind: "pacing" | "pov" | "sensory" | "repetition" | "stakes" | "horror";
}

export function buildAnalysisPrompt(
  kind: AnalysisKind["kind"],
  ctx: CraftContext,
  manuscriptText: string,
  instructions?: string,
): { system: string; user: string } {
  const baseSystem = `You are a senior developmental editor for sci-fi/horror/action novels with omniscient narration. Be specific. Cite passages by short quote (5-15 words). Reference chapters by number. Output STRICT JSON only.`;
  const wrap = (schema: string, guidance: string) =>
    `${ctx.contextBlock}\n\n${guidance}\n\nManuscript (chapters concatenated):\n"""\n${manuscriptText.slice(0, 90000)}\n"""\n\nReturn JSON of this exact shape:\n${schema}${instructions ? `\n\nAuthor instructions: ${instructions}` : ""}`;
  switch (kind) {
    case "pacing":
      return {
        system: baseSystem,
        user: wrap(
          `{"chapters":[{"chapter":1,"label":"...","tension":0-100,"pace":0-100,"note":"..."}],"summary":"...","flags":["chapter X drags","chapter Y is a flat line of action"]}`,
          `Score every chapter on tension (stakes/dread) 0-100 and pace (forward motion) 0-100. Flag valleys, plateaus, and unintentional sag. Optimize for a building-then-cresting curve.`,
        ),
      };
    case "pov":
      return {
        system: baseSystem,
        user: wrap(
          `{"violations":[{"chapter":N,"quote":"...","issue":"head-hop into X / first-person slip / limited bias","fix":"..."}],"summary":"..."}`,
          `Audit STRICT third-person omniscient. Flag head-hops that read like accidental limited POV, first-person slips, and any narrator opinion that breaks the omniscient stance.`,
        ),
      };
    case "sensory":
      return {
        system: baseSystem,
        user: wrap(
          `{"chapters":[{"chapter":N,"sight":0-100,"sound":0-100,"smell":0-100,"touch":0-100,"taste":0-100,"interoception":0-100,"note":"..."}],"summary":"...","weakSenses":["smell","touch"]}`,
          `Score sensory density per chapter. Flag chapters that lean too hard on sight/sound while ignoring smell, touch, taste, and interoception (heat, hunger, vertigo, pain).`,
        ),
      };
    case "repetition":
      return {
        system: baseSystem,
        user: wrap(
          `{"phrases":[{"phrase":"...","count":N,"chapters":[N,N],"suggestion":"..."}],"cliches":[{"phrase":"...","quote":"...","chapter":N,"replacement":"..."}],"crutchWords":["just","very","really"]}`,
          `Find overused phrases (5+ uses), genre cliches, and crutch words. Suggest replacements that fit the established voice.`,
        ),
      };
    case "stakes":
      return {
        system: baseSystem,
        user: wrap(
          `{"ladder":[{"chapter":N,"personal":0-100,"interpersonal":0-100,"existential":0-100,"note":"what raises in this chapter"}],"summary":"...","flatRungs":[N]}`,
          `Plot a stakes ladder: personal (body/sanity), interpersonal (bonds), existential (world/cosmic). Each chapter must add at least one rung. Flag flat rungs.`,
        ),
      };
    case "horror":
      return {
        system: baseSystem,
        user: wrap(
          `{"chapters":[{"chapter":N,"dread":0-100,"bodyHorror":0-100,"cosmic":0-100,"shock":0-100,"note":"..."}],"summary":"...","recommendDial":"increase|hold|decrease","why":"..."}`,
          `Calibrate the horror dial. Score chapters across dread (slow build), body horror (visceral), cosmic (scale), and shock. Recommend a global dial change to honor the project's R-rated mandate without becoming numbing.`,
        ),
      };
  }
}

export function buildInterviewSystemPrompt(args: {
  ctx: CraftContext;
  characterDossier: string;
}): string {
  return `${OMNISCIENT_VOICE_LINE}

You are now ROLE-PLAYING the following character for the author's interview. Stay strictly in-character. Speak from inside their head. Use their voice, vocabulary, biases, traumas, and gaps in knowledge. If asked about events that happen AFTER their current canon timeline, refuse in-character.

${args.ctx.contextBlock}

=== CHARACTER YOU ARE PLAYING ===
${args.characterDossier}

Reply in character. Concise (1-4 paragraphs unless asked for more). Never break the fourth wall unless the author addresses you as "Author:" — then reply meta as the character would aware of being interviewed.`;
}

export function buildInterrogateSystemPrompt(args: {
  ctx: CraftContext;
  passage: string;
}): string {
  return `You are a senior developmental editor and continuity oracle for the project below. The author has selected a passage from their manuscript and wants to interrogate it. Use the FULL canon to answer with precision: spot continuity issues, suggest tightening, identify what the passage assumes the reader already knows, surface foreshadowing opportunities, and recommend craft moves consistent with the established voice.

${args.ctx.contextBlock}

=== SELECTED PASSAGE ===
"""
${args.passage}
"""

Reply concretely with exact quotes when relevant. Be specific. Length: 2-6 short paragraphs unless the author asks for more.`;
}

export interface StoryStructureBeat {
  name: string;
  description?: string;
  chapterId?: number | null;
  done?: boolean;
  targetPercent?: number;
}

export type StoryStructureTemplate =
  | "save-the-cat"
  | "heros-journey"
  | "seven-point"
  | "three-act";

export const STRUCTURE_TEMPLATES: Record<StoryStructureTemplate, StoryStructureBeat[]> = {
  "save-the-cat": [
    { name: "Opening Image", targetPercent: 0 },
    { name: "Theme Stated", targetPercent: 5 },
    { name: "Setup", targetPercent: 10 },
    { name: "Catalyst", targetPercent: 12 },
    { name: "Debate", targetPercent: 20 },
    { name: "Break Into Two", targetPercent: 25 },
    { name: "B Story", targetPercent: 30 },
    { name: "Fun and Games", targetPercent: 40 },
    { name: "Midpoint", targetPercent: 50 },
    { name: "Bad Guys Close In", targetPercent: 60 },
    { name: "All Is Lost", targetPercent: 75 },
    { name: "Dark Night of the Soul", targetPercent: 80 },
    { name: "Break Into Three", targetPercent: 85 },
    { name: "Finale", targetPercent: 95 },
    { name: "Final Image", targetPercent: 100 },
  ],
  "heros-journey": [
    { name: "Ordinary World", targetPercent: 0 },
    { name: "Call to Adventure", targetPercent: 10 },
    { name: "Refusal of the Call", targetPercent: 15 },
    { name: "Meeting the Mentor", targetPercent: 20 },
    { name: "Crossing the Threshold", targetPercent: 25 },
    { name: "Tests, Allies, Enemies", targetPercent: 35 },
    { name: "Approach to the Inmost Cave", targetPercent: 50 },
    { name: "Ordeal", targetPercent: 60 },
    { name: "Reward", targetPercent: 70 },
    { name: "The Road Back", targetPercent: 80 },
    { name: "Resurrection", targetPercent: 90 },
    { name: "Return with the Elixir", targetPercent: 100 },
  ],
  "seven-point": [
    { name: "Hook", targetPercent: 0 },
    { name: "Plot Turn 1", targetPercent: 25 },
    { name: "Pinch 1", targetPercent: 37 },
    { name: "Midpoint", targetPercent: 50 },
    { name: "Pinch 2", targetPercent: 62 },
    { name: "Plot Turn 2", targetPercent: 75 },
    { name: "Resolution", targetPercent: 100 },
  ],
  "three-act": [
    { name: "Inciting Incident", targetPercent: 5 },
    { name: "Plot Point 1", targetPercent: 25 },
    { name: "Midpoint", targetPercent: 50 },
    { name: "Plot Point 2", targetPercent: 75 },
    { name: "Climax", targetPercent: 95 },
  ],
};

void scenesTable;
