import { Router, type IRouter } from "express";
import {
  RunFinalPreflightParams,
  StartFinalRunParams,
  StartFinalRunBody,
  GetFinalRunStatusParams,
  ResolveFinalGapParams,
  ResolveFinalGapBody,
  CancelFinalRunParams,
  AdvanceFinalRunParams,
} from "@workspace/api-zod";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { runPreflight } from "../lib/preflight";
import {
  getOrCreateFinalRun,
  startFinalRun,
  resolveGap,
  cancelFinalRun,
  advanceFinalRun,
} from "../lib/finalRunner";

const router: IRouter = Router();

router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
    const user = req.user as { id?: string } | undefined;
    if (!user?.id) return null;
    return loadOwnedProject(user.id, projectId);
  }

router.post("/projects/:id/final/preflight", async (req, res) => {
  const { id } = RunFinalPreflightParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const report = await runPreflight(id);
  res.json(report);
});

router.post("/projects/:id/final/start", async (req, res) => {
  const { id } = StartFinalRunParams.parse(req.params);
  const body = StartFinalRunBody.parse(req.body ?? {});
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const run = await startFinalRun(id, {
    ignoreNonBlocking: body.ignoreNonBlocking ?? false,
    instructions: body.instructions ?? "",
  });
  res.json(run);
});

router.get("/projects/:id/final/status", async (req, res) => {
  const { id } = GetFinalRunStatusParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const run = await getOrCreateFinalRun(id);
  res.json(run);
});

router.post("/projects/:id/final/resolve-gap", async (req, res) => {
  const { id } = ResolveFinalGapParams.parse(req.params);
  const body = ResolveFinalGapBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const run = await resolveGap(id, body.resolution ?? "", body.chosenOption ?? undefined);
  res.json(run);
});

router.post("/projects/:id/final/cancel", async (req, res) => {
  const { id } = CancelFinalRunParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const run = await cancelFinalRun(id);
  res.json(run);
});

router.post("/projects/:id/final/advance", async (req, res) => {
  const { id } = AdvanceFinalRunParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const run = await advanceFinalRun(id);
  res.json(run);
});

export default router;
