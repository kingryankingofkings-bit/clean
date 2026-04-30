import { Router, type IRouter } from "express";
import {
  ListInfoDumpsParams,
  CreateInfoDumpParams,
  CreateInfoDumpBody,
  UpdateInfoDumpParams,
  UpdateInfoDumpBody,
  DeleteInfoDumpParams,
  GetInfoDumpDigestParams,
  CompileInfoDumpsParams,
} from "@workspace/api-zod";
import {
  db,
  infoDumpsTable,
  infoDumpDigestsTable,
} from "@workspace/db";
import { asc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject, getUserId } from "../lib/requireAuth";
import { callLlmJson } from "../lib/llm";

const router: IRouter = Router();

router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) return null;
  return loadOwnedProject(user.id, projectId);
}

router.get("/projects/:id/info-dumps", async (req, res) => {
  const { id } = ListInfoDumpsParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(infoDumpsTable)
    .where(eq(infoDumpsTable.projectId, id))
    .orderBy(asc(infoDumpsTable.createdAt));
  res.json(rows);
});

router.post("/projects/:id/info-dumps", async (req, res) => {
  const { id } = CreateInfoDumpParams.parse(req.params);
  const body = CreateInfoDumpBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(infoDumpsTable)
    .values({
      projectId: id,
      title: body.title ?? "",
      source: body.source ?? "note",
      occurredAt: body.occurredAt ? new Date(body.occurredAt) : null,
      content: body.content,
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/info-dumps/:id", async (req, res) => {
  const { id } = UpdateInfoDumpParams.parse(req.params);
  const body = UpdateInfoDumpBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(infoDumpsTable)
    .where(eq(infoDumpsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Info dump not found" });
    return;
  }
  const [updated] = await db
    .update(infoDumpsTable)
    .set({
      ...(body.title !== undefined && { title: body.title }),
      ...(body.source !== undefined && { source: body.source }),
      ...(body.occurredAt !== undefined && {
        occurredAt: body.occurredAt ? new Date(body.occurredAt) : null,
      }),
      ...(body.content !== undefined && { content: body.content }),
    })
    .where(eq(infoDumpsTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/info-dumps/:id", async (req, res) => {
  const { id } = DeleteInfoDumpParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(infoDumpsTable)
    .where(eq(infoDumpsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Info dump not found" });
    return;
  }
  await db.delete(infoDumpsTable).where(eq(infoDumpsTable.id, id));
  res.status(204).end();
});

router.get("/projects/:id/info-dumps/digest", async (req, res) => {
  const { id } = GetInfoDumpDigestParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [row] = await db
    .select()
    .from(infoDumpDigestsTable)
    .where(eq(infoDumpDigestsTable.projectId, id));
  res.json({
    projectId: id,
    narrative: row?.narrative ?? "",
    facts: row?.facts ?? [],
    generatedAt: row?.generatedAt?.toISOString() ?? new Date(0).toISOString(),
  });
});

const COMPILE_SYSTEM = `You are an archivist for a sci-fi/horror novel.
Read all of the author's raw "info dumps" (notes, lore fragments, research, half-formed ideas).
Reorganize them into a single coherent CHRONOLOGICAL narrative summary AND extract a deduplicated list of crisp atomic facts.
Preserve every concrete detail; do not invent. If chronology is uncertain, label it.
Return strict JSON: { "narrative": "<long prose>", "facts": ["<fact>", ...] }`;

router.post("/projects/:id/info-dumps/compile", async (req, res) => {
  const { id } = CompileInfoDumpsParams.parse(req.params);
  const userId = getUserId(req);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const dumps = await db
    .select()
    .from(infoDumpsTable)
    .where(eq(infoDumpsTable.projectId, id))
    .orderBy(asc(infoDumpsTable.createdAt));

  if (dumps.length === 0) {
    res.status(400).json({ error: "No info dumps to compile" });
    return;
  }

  const blob = dumps
    .map((d, i) => {
      const when = d.occurredAt
        ? `[${d.occurredAt.toISOString().slice(0, 10)}]`
        : `[undated]`;
      return `--- DUMP #${i + 1} ${when} ${d.title || "(untitled)"} (${d.source}) ---\n${d.content}`;
    })
    .join("\n\n")
    .slice(0, 80000);

  let result: { narrative: string; facts: string[] } = { narrative: "", facts: [] };
  try {
    result = await callLlmJson<{ narrative: string; facts: string[] }>({
      system: COMPILE_SYSTEM,
      user: `INFO DUMPS:\n${blob}`,
      tier: "quality",
      maxTokens: 6000,
      temperature: 0.3,
      projectId: id,
      userId,
    });
  } catch (e) {
    res.status(500).json({ error: `Compile failed: ${(e as Error).message}` });
    return;
  }

  const facts = Array.isArray(result.facts) ? result.facts.map(String).slice(0, 500) : [];
  const narrative = String(result.narrative ?? "");
  const generatedAt = new Date();

  const [existing] = await db
    .select()
    .from(infoDumpDigestsTable)
    .where(eq(infoDumpDigestsTable.projectId, id));
  if (existing) {
    await db
      .update(infoDumpDigestsTable)
      .set({ narrative, facts, generatedAt })
      .where(eq(infoDumpDigestsTable.projectId, id));
  } else {
    await db.insert(infoDumpDigestsTable).values({
      projectId: id,
      narrative,
      facts,
      generatedAt,
    });
  }

  res.json({
    projectId: id,
    narrative,
    facts,
    generatedAt: generatedAt.toISOString(),
  });
});

export default router;
