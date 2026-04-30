import { Router, type IRouter } from "express";
import {
  ListGlossaryParams,
  CreateGlossaryEntryParams,
  CreateGlossaryEntryBody,
  UpdateGlossaryEntryParams,
  UpdateGlossaryEntryBody,
  DeleteGlossaryEntryParams,
  ExtractGlossaryParams,
} from "@workspace/api-zod";
import { db, glossaryEntriesTable } from "@workspace/db";
import { asc, eq, sql } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";
import { callLlmJson } from "../lib/llm";
import { buildCraftContext, loadFullManuscript } from "../lib/manuscript-craft";

const router: IRouter = Router();
router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
  const user = req.user as { id?: string } | undefined;
  if (!user?.id) return null;
  return loadOwnedProject(user.id, projectId);
}

router.get("/projects/:id/glossary", async (req, res) => {
  const { id } = ListGlossaryParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(glossaryEntriesTable)
    .where(eq(glossaryEntriesTable.projectId, id))
    .orderBy(asc(glossaryEntriesTable.term));
  res.json(rows);
});

router.post("/projects/:id/glossary", async (req, res) => {
  const { id } = CreateGlossaryEntryParams.parse(req.params);
  const body = CreateGlossaryEntryBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(glossaryEntriesTable)
    .values({
      projectId: id,
      term: body.term,
      pronunciation: body.pronunciation ?? "",
      meaning: body.meaning ?? "",
      kind: body.kind ?? "term",
      firstSeenChapterId: body.firstSeenChapterId ?? null,
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/glossary/:id", async (req, res) => {
  const { id } = UpdateGlossaryEntryParams.parse(req.params);
  const body = UpdateGlossaryEntryBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(glossaryEntriesTable)
    .where(eq(glossaryEntriesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Glossary entry not found" });
    return;
  }
  const [updated] = await db
    .update(glossaryEntriesTable)
    .set({
      ...(body.term !== undefined && { term: body.term }),
      ...(body.pronunciation !== undefined && { pronunciation: body.pronunciation }),
      ...(body.meaning !== undefined && { meaning: body.meaning }),
      ...(body.kind !== undefined && { kind: body.kind }),
      ...(body.firstSeenChapterId !== undefined && {
        firstSeenChapterId: body.firstSeenChapterId,
      }),
    })
    .where(eq(glossaryEntriesTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/glossary/:id", async (req, res) => {
  const { id } = DeleteGlossaryEntryParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(glossaryEntriesTable)
    .where(eq(glossaryEntriesTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Glossary entry not found" });
    return;
  }
  await db.delete(glossaryEntriesTable).where(eq(glossaryEntriesTable.id, id));
  res.json({ success: true });
});

router.post("/projects/:id/glossary/extract", async (req, res) => {
  const { id } = ExtractGlossaryParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const ctx = await buildCraftContext(id);
  if (!ctx) {
    res.status(404).json({ error: "Project memory missing" });
    return;
  }
  const ms = await loadFullManuscript(id);
  if (!ms.block.trim()) {
    res.status(400).json({ error: "No manuscript prose to extract from yet" });
    return;
  }
  const system = `You extract a glossary / pronunciation guide from the author's manuscript. Find invented terms, proper nouns, technologies, places, and concepts the reader would benefit from a reference for. Provide pronunciation in plain English (e.g. "kah-NAH-ree-uhn"). Output STRICT JSON only.`;
  const user = `${ctx.contextBlock}

Manuscript (excerpt):
"""
${ms.block.slice(0, 90000)}
"""

Return:
{
  "entries": [
    { "term": "...", "pronunciation": "...", "meaning": "1-2 sentence definition grounded in this story", "kind": "term|name|place|tech|concept" }
  ]
}
Skip everyday English. Skip terms already obvious from canon names already known.`;
  let parsed: { entries?: Array<{ term?: string; pronunciation?: string; meaning?: string; kind?: string }> } = {};
  try {
    parsed = await callLlmJson({
      system,
      user,
      tier: "quality",
      maxTokens: 3000,
      temperature: 0.2,
      projectId: id,
      userId: (req.user as { id?: string } | undefined)?.id,
    });
  } catch (err: unknown) {
    req.log?.error({ err }, "glossary extract failed");
    res.status(502).json({ error: "Extract failed" });
    return;
  }
  const inserted: Array<typeof glossaryEntriesTable.$inferSelect> = [];
  for (const e of parsed.entries ?? []) {
    const term = String(e.term ?? "").trim().slice(0, 240);
    if (!term) continue;
    const [exists] = await db
      .select()
      .from(glossaryEntriesTable)
      .where(
        sql`${glossaryEntriesTable.projectId} = ${id} AND lower(${glossaryEntriesTable.term}) = lower(${term})`,
      );
    if (exists) continue;
    const kind = (["term", "name", "place", "tech", "concept"].includes(String(e.kind))
      ? e.kind
      : "term") as "term" | "name" | "place" | "tech" | "concept";
    const [row] = await db
      .insert(glossaryEntriesTable)
      .values({
        projectId: id,
        term,
        pronunciation: String(e.pronunciation ?? ""),
        meaning: String(e.meaning ?? ""),
        kind,
      })
      .returning();
    if (row) inserted.push(row);
  }
  res.json(inserted);
});

export default router;
