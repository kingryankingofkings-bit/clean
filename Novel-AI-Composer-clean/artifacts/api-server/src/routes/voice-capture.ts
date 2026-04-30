import { Router, type IRouter } from "express";
import { VoiceCaptureParams, VoiceCaptureBody } from "@workspace/api-zod";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { callLlmJson } from "../lib/llm";
import {
  persistCategorized,
  type CategorizedItems,
  VOICE_SYSTEM,
} from "../lib/voice-categorize";

const router: IRouter = Router();
router.use(requireAuth);

router.post("/projects/:id/voice-capture", async (req, res) => {
  const { id } = VoiceCaptureParams.parse(req.params);
  const body = VoiceCaptureBody.parse(req.body);
  const userId = (req.user as { id?: string } | undefined)?.id;
  if (!userId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  if (!(await loadOwnedProject(userId, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }

  let categorized: CategorizedItems = {};
  try {
    categorized = await callLlmJson<CategorizedItems>({
      system: VOICE_SYSTEM,
      user: `TRANSCRIPT:\n${body.transcript.slice(0, 16000)}`,
      tier: "default",
      maxTokens: 3000,
      temperature: 0.2,
      projectId: id,
      userId,
    });
  } catch (err) {
    req.log?.error({ err }, "voice-capture categorize failed");
    res.status(502).json({ error: "Categorization failed" });
    return;
  }

  try {
    const counts = await persistCategorized(id, categorized);
    res.json(counts);
  } catch (err) {
    req.log?.error({ err }, "voice-capture persistence failed");
    res.status(500).json({ error: "Failed to save categorized voice capture" });
  }
});

export default router;
