import { Router, type IRouter } from "express";
import {
  InterviewCharacterParams,
  InterviewCharacterBody,
  InterrogatePassageParams,
  InterrogatePassageBody,
} from "@workspace/api-zod";
import { db, charactersTable, projectsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { callLlm } from "../lib/llm";
import {
  buildCraftContext,
  buildInterviewSystemPrompt,
  buildInterrogateSystemPrompt,
} from "../lib/manuscript-craft";

const router: IRouter = Router();
router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) return null;
  return loadOwnedProject(user.id, projectId);
}

function dossier(c: typeof charactersTable.$inferSelect): string {
  const content = (c.content ?? {}) as Record<string, unknown>;
  const get = (k: string): string => {
    const v = content[k];
    return typeof v === "string" ? v : "";
  };
  return [
    `Name: ${c.name}`,
    `Role: ${c.role || "—"}`,
    `Archetype: ${c.archetype || "—"}`,
    `Importance: ${c.importance}`,
    `Status: ${c.canonStatus}`,
    `Summary: ${c.summary}`,
    get("physicalDescription") && `Physical: ${get("physicalDescription")}`,
    get("voiceDescription") && `Voice: ${get("voiceDescription")}`,
    get("psychology") && `Psychology: ${get("psychology")}`,
    get("history") && `History: ${get("history")}`,
    get("flaws") && `Flaws: ${get("flaws")}`,
    get("wants") && `Wants: ${get("wants")}`,
    get("fears") && `Fears: ${get("fears")}`,
    get("speechStyle") && `Speech style: ${get("speechStyle")}`,
  ]
    .filter(Boolean)
    .join("\n");
}

router.post("/characters/:id/interview", async (req, res) => {
  const { id } = InterviewCharacterParams.parse(req.params);
  const body = InterviewCharacterBody.parse(req.body);
  const [character] = await db
    .select()
    .from(charactersTable)
    .where(eq(charactersTable.id, id));
  if (!character) {
    res.status(404).json({ error: "Character not found" });
    return;
  }
  const project = await ownProject(req, character.projectId);
  if (!project) {
    res.status(404).json({ error: "Character not found" });
    return;
  }
  const ctx = await buildCraftContext(character.projectId);
  if (!ctx) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const system = buildInterviewSystemPrompt({
    ctx,
    characterDossier: dossier(character),
  });
  const transcript = body.history
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n\n");
  const userPrompt = `${transcript}${transcript ? "\n\n" : ""}AUTHOR: ${body.message}`;
  let reply = "";
  try {
    reply = await callLlm({
      system,
      user: userPrompt,
      tier: "default",
      maxTokens: 1500,
      temperature: 0.85,
      projectId: character.projectId,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err: unknown) {
    req.log?.error({ err }, "interview character failed");
    res.status(502).json({ error: "Interview failed" });
    return;
  }
  res.json({ reply });
});

router.post("/projects/:id/passage/interrogate", async (req, res) => {
  const { id } = InterrogatePassageParams.parse(req.params);
  const body = InterrogatePassageBody.parse(req.body);
  const project = await ownProject(req, id);
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const ctx = await buildCraftContext(id);
  if (!ctx) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const system = buildInterrogateSystemPrompt({ ctx, passage: body.passage });
  const transcript = body.history
    .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
    .join("\n\n");
  const userPrompt = `${transcript}${transcript ? "\n\n" : ""}AUTHOR: ${body.message}`;
  let reply = "";
  try {
    reply = await callLlm({
      system,
      user: userPrompt,
      tier: "default",
      maxTokens: 1800,
      temperature: 0.6,
      projectId: id,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err: unknown) {
    req.log?.error({ err }, "interrogate passage failed");
    res.status(502).json({ error: "Interrogate failed" });
    return;
  }
  res.json({ reply });
});

void projectsTable;

export default router;
