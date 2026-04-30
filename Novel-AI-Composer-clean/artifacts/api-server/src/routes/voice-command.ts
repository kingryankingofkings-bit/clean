import { Router, type IRouter } from "express";
import { VoiceCommandParams, VoiceCommandBody } from "@workspace/api-zod";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { callLlmJson } from "../lib/llm";
import {
  persistCategorized,
  type CategorizedItems,
} from "../lib/voice-categorize";

const router: IRouter = Router();
router.use(requireAuth);

type CommandKind =
  | "character"
  | "location"
  | "event"
  | "info"
  | "note"
  | "preference";

const PREFIX_REGEX =
  /^\s*(characters?|chars?|persons?|people|locations?|locs?|places?|events?|timelines?|info\s*dumps?|info|lore|backgrounds?|notes?|reminders?|preferences?|prefs?|styles?|rules?)\s*[:,.\-—–]+\s*/i;

const PREFIX_TO_KIND: Record<string, CommandKind> = {
  character: "character",
  characters: "character",
  char: "character",
  chars: "character",
  person: "character",
  persons: "character",
  people: "character",
  location: "location",
  locations: "location",
  loc: "location",
  locs: "location",
  place: "location",
  places: "location",
  event: "event",
  events: "event",
  timeline: "event",
  timelines: "event",
  "info dump": "info",
  "info dumps": "info",
  "infodump": "info",
  "infodumps": "info",
  info: "info",
  lore: "info",
  background: "info",
  backgrounds: "info",
  note: "note",
  notes: "note",
  reminder: "note",
  reminders: "note",
  preference: "preference",
  preferences: "preference",
  pref: "preference",
  prefs: "preference",
  style: "preference",
  styles: "preference",
  rule: "preference",
  rules: "preference",
};

function detectCommand(transcript: string): {
  kind: CommandKind | null;
  rest: string;
} {
  const m = PREFIX_REGEX.exec(transcript);
  if (!m) return { kind: null, rest: transcript.trim() };
  const word = m[1]!.toLowerCase().replace(/\s+/g, " ").trim();
  const kind = PREFIX_TO_KIND[word] ?? null;
  if (!kind) return { kind: null, rest: transcript.trim() };
  return { kind, rest: transcript.slice(m[0].length).trim() };
}

const SYSTEM_BY_KIND: Record<CommandKind, string> = {
  character: `You are a story-bible archivist. The author has explicitly tagged this dictation as a CHARACTER entry. Extract every detail about the character(s) they describe. Output ONLY into the "characters" bucket (other buckets must be empty arrays). For each character produce:
  {
    "name": "<character name>",
    "role": "<short role e.g. 'protagonist' / 'antagonist' / 'mentor' / 'sidekick'>",
    "archetype": "<archetype label, e.g. 'reluctant hero', 'fallen knight', 'corporate spy'>",
    "importance": <integer 0-100 how central to the story>,
    "tags": ["<keyword>", ...],
    "summary": "<one paragraph synthesis>",
    "content": {
      "appearance": "<physical description>",
      "personality": "<personality / voice / mannerisms>",
      "background": "<history, origin, backstory>",
      "motivations": "<what they want, fear, need>",
      "relationships": "<freeform description of who they're tied to>",
      "skills": "<abilities, training, gear>",
      "secrets": "<hidden truths>",
      "arc": "<how they may change>",
      "notes": "<any other detail>"
    }
  }
Only fill content keys for which the author actually said something. Omit empty keys. If the author mentions multiple characters, return an array entry per character. Never invent facts.`,

  location: `You are a story-bible archivist. The author has explicitly tagged this dictation as a LOCATION entry. Extract every detail about the place(s) they describe. Output ONLY into the "locations" bucket (other buckets must be empty arrays). For each location:
  {
    "name": "<location name>",
    "locationType": "<short, e.g. 'city', 'space station', 'forest', 'derelict ship'>",
    "region": "<broader region or planet/zone>",
    "tags": ["<keyword>", ...],
    "summary": "<one paragraph>",
    "content": {
      "geography": "<terrain, layout>",
      "atmosphere": "<sensory details, mood, sounds, smells>",
      "history": "<who built it / what happened here>",
      "inhabitants": "<who lives there now>",
      "dangers": "<threats, hazards>",
      "resources": "<what's there worth taking or using>",
      "rules": "<laws, customs, taboos>",
      "secrets": "<hidden truths>",
      "notes": "<other details>"
    }
  }
Only include keys the author actually addressed. Never invent facts.`,

  event: `You are a story-bible archivist. The author has explicitly tagged this dictation as a TIMELINE EVENT. Output ONLY into the "timelineEvents" bucket (other buckets must be empty arrays). For each event:
  {
    "title": "<short title>",
    "year": <integer>,
    "quarter": <1-4>,
    "eventType": "<short, e.g. 'battle','death','discovery','catastrophe','meeting'>",
    "finerDate": "<optional more specific date or month>",
    "tags": ["<keyword>", ...],
    "summary": "<one paragraph>",
    "content": {
      "who": "<participants>",
      "where": "<place(s)>",
      "what": "<what happens, beat by beat>",
      "cause": "<what triggered it>",
      "consequence": "<aftermath, downstream effects>",
      "witnesses": "<known to whom>",
      "secrets": "<hidden truths>",
      "notes": "<other details>"
    }
  }
If the author didn't give a year, use your best inference from context; if you can't infer, set year=0. Only include content keys the author addressed. Never invent facts beyond reasonable inference of date.`,

  info: `You are a story-bible archivist. The author has explicitly tagged this dictation as an INFO DUMP / lore / world fact. Output ONLY into the "infoDumps" bucket (other buckets must be empty arrays). Produce ONE entry:
  {
    "title": "<short descriptive title>",
    "source": "voice",
    "content": "<the full body of the info dump, lightly cleaned up — keep the author's wording wherever possible>"
  }
Never invent facts.`,

  note: `You are a story-bible archivist. The author has explicitly tagged this dictation as a NOTE / reminder / vibe / sticky-note thought. Output ONLY into the "noteBubbles" bucket (other buckets must be empty arrays). Produce ONE entry per distinct thought:
  { "text": "<the note, in the author's voice>" }`,

  preference: `You are a story-bible archivist. The author has explicitly tagged this dictation as a PREFERENCE / style rule / process rule for the AI to follow going forward. Output ONLY into the "learnedPrefs" bucket (other buckets must be empty arrays). Produce one or more:
  {
    "kind": "style" | "tone" | "process" | "voice" | "other",
    "content": "<the rule, written as a clear directive the AI can follow>"
  }`,
};

const KIND_LABEL: Record<CommandKind, string> = {
  character: "character",
  location: "location",
  event: "timeline event",
  info: "info dump",
  note: "note",
  preference: "preference",
};

function summarize(kind: CommandKind, captured: {
  characters: number;
  locations: number;
  timelineEvents: number;
  infoDumps: number;
  noteBubbles: number;
  learnedPrefs: number;
  summary: string;
}): string {
  const total =
    captured.characters +
    captured.locations +
    captured.timelineEvents +
    captured.infoDumps +
    captured.noteBubbles +
    captured.learnedPrefs;
  if (total === 0) {
    return `No ${KIND_LABEL[kind]} could be extracted from that dictation.`;
  }
  const label = KIND_LABEL[kind];
  return `Saved ${total} ${label}${total === 1 ? "" : "s"}${captured.summary ? `: ${captured.summary}` : ""}`;
}

router.post("/projects/:id/voice-command", async (req, res) => {
  const { id } = VoiceCommandParams.parse(req.params);
  const body = VoiceCommandBody.parse(req.body);
  const userId = (req.user as { id?: string } | undefined)?.id;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  if (!(await loadOwnedProject(userId, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  const detected = detectCommand(body.transcript);
  const kind: CommandKind | null =
    (body.command as CommandKind | undefined) ?? detected.kind;
  // payload to send to LLM: when command was supplied via override AND no prefix detected, send full transcript
  const payload =
    detected.kind && (!body.command || body.command === detected.kind)
      ? detected.rest
      : body.transcript.trim();

  if (!kind || !payload) {
    res.json({
      recognized: false,
      command: null,
      captured: {
        characters: 0,
        locations: 0,
        timelineEvents: 0,
        infoDumps: 0,
        noteBubbles: 0,
        learnedPrefs: 0,
        summary: "",
      },
      message: "",
    });
    return;
  }

  let categorized: CategorizedItems = {};
  try {
    categorized = await callLlmJson<CategorizedItems>({
      system: SYSTEM_BY_KIND[kind],
      user: `AUTHOR DICTATION:\n${payload.slice(0, 16000)}`,
      tier: "default",
      maxTokens: 3000,
      temperature: 0.2,
      projectId: id,
      userId,
    });
  } catch (err) {
    req.log?.error({ err }, "voice-command LLM failed");
    res.status(502).json({ error: "Voice command failed" });
    return;
  }

  let counts;
  try {
    counts = await persistCategorized(id, categorized);
  } catch (err) {
    req.log?.error({ err }, "voice-command persistence failed");
    res.status(500).json({ error: "Failed to save voice command" });
    return;
  }

  res.json({
    recognized: true,
    command: kind,
    captured: counts,
    message: summarize(kind, counts),
  });
});

export default router;
