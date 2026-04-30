import { Router, type IRouter } from "express";
import {
  VoiceConverseParams,
  VoiceConverseBody,
} from "@workspace/api-zod";
import {
  db,
  charactersTable,
  locationsTable,
  timelineEventsTable,
  type Project,
} from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { callLlmJson } from "../lib/llm";
import {
  persistCategorized,
  type CategorizedItems,
} from "../lib/voice-categorize";

const router: IRouter = Router();
router.use(requireAuth);

interface ConverseLLMOutput {
  captured: CategorizedItems;
  assistantMessage: string;
  shouldEnd: boolean;
}

const SYSTEM = `You are a thoughtful, perceptive story editor in a brief verbal back-and-forth conversation with the author of a novel (sci-fi / horror / action, R-rated, omniscient narration).

Your job has TWO parts every turn:

(1) CAPTURE: From the AUTHOR'S MOST RECENT TURN ONLY, extract any concrete new facts and route them into the proper buckets so they get saved to the story bible. Never invent facts. If something is uncertain or vibe-only, use noteBubbles. The buckets:
- characters: {name, role?, summary}
- locations: {name, locationType?, summary}
- timelineEvents: {title, year (int), quarter (1-4), summary}
- infoDumps: {title, source ("voice"), content}     -- lore / world / research / scene fragments
- noteBubbles: {text}                               -- stray thoughts, vibes
- learnedPrefs: {kind: "style" | "tone" | "process" | "voice" | "other", content}

(2) RESPOND: Ask ONE focused, evocative follow-up question (or, if appropriate, offer ONE concise observation that draws the author out). Goal: develop the story in detail — push for concrete sensory details, motivations, stakes, contradictions, payoffs, character voice, world rules, cause/effect, timing. Keep it SHORT (1-3 sentences max — this is voice). No bullet lists, no headers. Sound like a curious collaborator, not a checklist.

Set shouldEnd=true ONLY when the author clearly signals they're done ("that's it", "let's stop", "thanks bye"), or after a natural beat where forcing more questions would be obnoxious. Otherwise keep the conversation going.

Return strict JSON:
{
  "captured": {
    "characters": [...], "locations": [...], "timelineEvents": [...],
    "infoDumps": [...], "noteBubbles": [...], "learnedPrefs": [...],
    "summary": "<one short sentence describing what was captured this turn>"
  },
  "assistantMessage": "<your spoken reply / question, 1-3 sentences>",
  "shouldEnd": <boolean>
}
If a category has nothing this turn, return [].`;

async function buildProjectContext(projectId: number): Promise<string> {
  const [chars, locs, events] = await Promise.all([
    db
      .select()
      .from(charactersTable)
      .where(eq(charactersTable.projectId, projectId))
      .orderBy(desc(charactersTable.id))
      .limit(40),
    db
      .select()
      .from(locationsTable)
      .where(eq(locationsTable.projectId, projectId))
      .orderBy(desc(locationsTable.id))
      .limit(40),
    db
      .select()
      .from(timelineEventsTable)
      .where(eq(timelineEventsTable.projectId, projectId))
      .orderBy(timelineEventsTable.year, timelineEventsTable.quarter)
      .limit(60),
  ]);

  const lines: string[] = [];
  if (chars.length) {
    lines.push("KNOWN CHARACTERS:");
    for (const c of chars) {
      const role = c.role ? ` (${c.role})` : "";
      const sum = c.summary ? ` — ${c.summary.slice(0, 140)}` : "";
      lines.push(`- ${c.name}${role}${sum}`);
    }
  }
  if (locs.length) {
    lines.push("\nKNOWN LOCATIONS:");
    for (const l of locs) {
      const type = l.locationType ? ` (${l.locationType})` : "";
      const sum = l.summary ? ` — ${l.summary.slice(0, 140)}` : "";
      lines.push(`- ${l.name}${type}${sum}`);
    }
  }
  if (events.length) {
    lines.push("\nKNOWN TIMELINE EVENTS:");
    for (const e of events) {
      const sum = e.summary ? ` — ${e.summary.slice(0, 120)}` : "";
      lines.push(`- ${e.year} Q${e.quarter}: ${e.title}${sum}`);
    }
  }
  if (!lines.length) return "(No bible entries yet — this is the start of the story.)";
  return lines.join("\n");
}

router.post("/projects/:id/voice-converse", async (req, res) => {
  const { id } = VoiceConverseParams.parse(req.params);
  const body = VoiceConverseBody.parse(req.body);
  const userId = (req.user as { id?: string } | undefined)?.id;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const project: Project | null = await loadOwnedProject(userId, id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  const ctx = await buildProjectContext(id);

  const historyText = body.history
    .slice(-20)
    .map(
      (m) => `${m.role === "user" ? "AUTHOR" : "EDITOR"}: ${m.content.slice(0, 1200)}`,
    )
    .join("\n");

  const userPrompt = [
    `PROJECT: ${project.title}`,
    `\nSTORY BIBLE SO FAR:\n${ctx}`,
    historyText ? `\nCONVERSATION SO FAR:\n${historyText}` : "",
    `\nAUTHOR'S NEW TURN:\n${body.transcript.slice(0, 16000)}`,
  ]
    .filter(Boolean)
    .join("\n");

  let out: ConverseLLMOutput;
  try {
    out = await callLlmJson<ConverseLLMOutput>({
      system: SYSTEM,
      user: userPrompt,
      tier: "default",
      maxTokens: 3000,
      temperature: 0.5,
      projectId: id,
      userId,
    });
  } catch (err) {
    req.log?.error({ err }, "voice-converse LLM failed");
    res.status(502).json({ error: "Conversation step failed" });
    return;
  }

  if (!out || typeof out.assistantMessage !== "string") {
    res.status(502).json({ error: "Malformed LLM response" });
    return;
  }

  let counts;
  try {
    counts = await persistCategorized(id, out.captured ?? {});
  } catch (err) {
    req.log?.error({ err }, "voice-converse persistence failed");
    res.status(500).json({ error: "Failed to save captured details" });
    return;
  }

  res.json({
    assistantMessage: out.assistantMessage.trim(),
    shouldEnd: !!out.shouldEnd,
    captured: counts,
  });
});

export default router;
