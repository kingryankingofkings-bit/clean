import { Router, type IRouter } from "express";
import {
  GetStoryStructureParams,
  UpdateStoryStructureParams,
  UpdateStoryStructureBody,
  SeedStoryStructureParams,
  SeedStoryStructureBody,
} from "@workspace/api-zod";
import { db, projectSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import {
  STRUCTURE_TEMPLATES,
  type StoryStructureBeat,
  type StoryStructureTemplate,
} from "../lib/manuscript-craft";

const router: IRouter = Router();
router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) return null;
  return loadOwnedProject(user.id, projectId);
}

interface StoryStructure {
  template:
    | "save-the-cat"
    | "heros-journey"
    | "seven-point"
    | "three-act"
    | "custom";
  beats: StoryStructureBeat[];
  notes?: string;
}

interface SettingsContent {
  storyStructure?: StoryStructure;
  [k: string]: unknown;
}

async function loadSettings(projectId: number) {
  const [row] = await db
    .select()
    .from(projectSettingsTable)
    .where(eq(projectSettingsTable.projectId, projectId));
  return row;
}

async function writeStructure(projectId: number, structure: StoryStructure) {
  const existing = await loadSettings(projectId);
  const content: SettingsContent = (existing?.content ?? {}) as SettingsContent;
  content.storyStructure = structure;
  if (existing) {
    await db
      .update(projectSettingsTable)
      .set({ content: content as Record<string, unknown> })
      .where(eq(projectSettingsTable.projectId, projectId));
  } else {
    await db
      .insert(projectSettingsTable)
      .values({ projectId, content: content as Record<string, unknown> });
  }
  return structure;
}

router.get("/projects/:id/structure", async (req, res) => {
  const { id } = GetStoryStructureParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const row = await loadSettings(id);
  const content = (row?.content ?? {}) as SettingsContent;
  const structure: StoryStructure = content.storyStructure ?? {
    template: "three-act",
    beats: STRUCTURE_TEMPLATES["three-act"],
    notes: "",
  };
  res.json({ projectId: id, ...structure });
});

router.put("/projects/:id/structure", async (req, res) => {
  const { id } = UpdateStoryStructureParams.parse(req.params);
  const body = UpdateStoryStructureBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const structure: StoryStructure = {
    template: body.template,
    beats: body.beats,
    notes: body.notes ?? "",
  };
  await writeStructure(id, structure);
  res.json({ projectId: id, ...structure });
});

router.post("/projects/:id/structure/seed", async (req, res) => {
  const { id } = SeedStoryStructureParams.parse(req.params);
  const body = SeedStoryStructureBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const template = body.template as StoryStructureTemplate;
  const structure: StoryStructure = {
    template,
    beats: STRUCTURE_TEMPLATES[template].map((b) => ({ ...b, done: false })),
    notes: "",
  };
  await writeStructure(id, structure);
  res.json({ projectId: id, ...structure });
});

export default router;
