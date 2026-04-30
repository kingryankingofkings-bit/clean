import { Router, type IRouter } from "express";
import {
  ListCharactersParams,
  CreateCharacterParams,
  CreateCharacterBody,
  GetCharacterParams,
  UpdateCharacterParams,
  UpdateCharacterBody,
  DeleteCharacterParams,
  ListUniqueCharactersParams,
  CreateUniqueCharacterParams,
  CreateUniqueCharacterBody,
  GetUniqueCharacterParams,
  UpdateUniqueCharacterParams,
  UpdateUniqueCharacterBody,
  DeleteUniqueCharacterParams,
  ListRelationshipsParams,
  CreateRelationshipParams,
  CreateRelationshipBody,
  UpdateRelationshipParams,
  UpdateRelationshipBody,
  GetWorldParams,
  UpdateWorldParams,
  UpdateWorldBody,
  ListLocationsParams,
  CreateLocationParams,
  CreateLocationBody,
  GetLocationParams,
  UpdateLocationParams,
  UpdateLocationBody,
  DeleteLocationParams,
} from "@workspace/api-zod";
import {
  db,
  charactersTable,
  uniqueCharactersTable,
  relationshipsTable,
  worldsTable,
  locationsTable,
} from "@workspace/db";
import { and, desc, eq } from "drizzle-orm";
import { requireAuth, loadOwnedProject } from "../lib/requireAuth";

const router: IRouter = Router();

router.use(requireAuth);

async function ownProject(req: { user?: unknown }, projectId: number) {
    const user = req.user as { id?: string } | undefined;
    if (!user?.id) return null;
    return loadOwnedProject(user.id, projectId);
  }

// ========== CHARACTERS ==========
router.get("/projects/:id/characters", async (req, res) => {
  const { id } = ListCharactersParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(charactersTable)
    .where(eq(charactersTable.projectId, id))
    .orderBy(desc(charactersTable.importance), desc(charactersTable.updatedAt));
  res.json(rows);
});

router.post("/projects/:id/characters", async (req, res) => {
  const { id } = CreateCharacterParams.parse(req.params);
  const body = CreateCharacterBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(charactersTable)
    .values({
      projectId: id,
      name: body.name,
      slug: body.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64),
      archetype: body.archetype ?? "",
      role: body.role ?? "",
      importance: body.importance ?? 50,
      tags: body.tags ?? [],
      summary: body.summary ?? "",
      canonStatus: "draft" as const,
      canonLocked: false,
      content: (body.content ?? {}) as Record<string, unknown>,
    })
    .returning();
  res.status(201).json(created);
});

router.get("/characters/:id", async (req, res) => {
  const { id } = GetCharacterParams.parse(req.params);
  const [row] = await db.select().from(charactersTable).where(eq(charactersTable.id, id));
  if (!row || !(await ownProject(req, row.projectId))) {
    res.status(404).json({ error: "Character not found" });
    return;
  }
  res.json(row);
});

router.patch("/characters/:id", async (req, res) => {
  const { id } = UpdateCharacterParams.parse(req.params);
  const body = UpdateCharacterBody.parse(req.body);
  const [existing] = await db.select().from(charactersTable).where(eq(charactersTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Character not found" });
    return;
  }
  const mergedContent = body.content
    ? { ...(existing.content as object), ...(body.content as object) }
    : existing.content;
  const [updated] = await db
    .update(charactersTable)
    .set({
      ...(body.name !== undefined && { name: body.name }),
      ...(body.archetype !== undefined && { archetype: body.archetype }),
      ...(body.role !== undefined && { role: body.role }),
      ...(body.importance !== undefined && { importance: body.importance }),
      ...(body.tags !== undefined && { tags: body.tags }),
      ...(body.summary !== undefined && { summary: body.summary }),
      ...(body.canonStatus !== undefined && { canonStatus: body.canonStatus }),
      ...(body.canonLocked !== undefined && { canonLocked: body.canonLocked }),
      content: mergedContent as Record<string, unknown>,
    })
    .where(eq(charactersTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/characters/:id", async (req, res) => {
  const { id } = DeleteCharacterParams.parse(req.params);
  const [existing] = await db.select().from(charactersTable).where(eq(charactersTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Character not found" });
    return;
  }
  await db.delete(charactersTable).where(eq(charactersTable.id, id));
  res.status(204).end();
});

// ========== UNIQUE CHARACTERS ==========
router.get("/projects/:id/unique-characters", async (req, res) => {
  const { id } = ListUniqueCharactersParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(uniqueCharactersTable)
    .where(eq(uniqueCharactersTable.projectId, id))
    .orderBy(desc(uniqueCharactersTable.updatedAt));
  res.json(rows);
});

router.post("/projects/:id/unique-characters", async (req, res) => {
  const { id } = CreateUniqueCharacterParams.parse(req.params);
  const body = CreateUniqueCharacterBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(uniqueCharactersTable)
    .values({
      projectId: id,
      name: body.name,
      threatClassification: body.threatClassification ?? "",
      symbolicMeaning: body.symbolicMeaning ?? "",
      tags: body.tags ?? [],
      summary: body.summary ?? "",
      canonStatus: "draft" as const,
      canonLocked: false,
      content: (body.content ?? {}) as Record<string, unknown>,
    })
    .returning();
  res.status(201).json(created);
});

router.get("/unique-characters/:id", async (req, res) => {
  const { id } = GetUniqueCharacterParams.parse(req.params);
  const [row] = await db
    .select()
    .from(uniqueCharactersTable)
    .where(eq(uniqueCharactersTable.id, id));
  if (!row || !(await ownProject(req, row.projectId))) {
    res.status(404).json({ error: "Unique character not found" });
    return;
  }
  res.json(row);
});

router.patch("/unique-characters/:id", async (req, res) => {
  const { id } = UpdateUniqueCharacterParams.parse(req.params);
  const body = UpdateUniqueCharacterBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(uniqueCharactersTable)
    .where(eq(uniqueCharactersTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Unique character not found" });
    return;
  }
  const mergedContent = body.content
    ? { ...(existing.content as object), ...(body.content as object) }
    : existing.content;
  const [updated] = await db
    .update(uniqueCharactersTable)
    .set({
      ...(body.name !== undefined && { name: body.name }),
      ...(body.threatClassification !== undefined && {
        threatClassification: body.threatClassification,
      }),
      ...(body.symbolicMeaning !== undefined && { symbolicMeaning: body.symbolicMeaning }),
      ...(body.tags !== undefined && { tags: body.tags }),
      ...(body.summary !== undefined && { summary: body.summary }),
      ...(body.canonStatus !== undefined && { canonStatus: body.canonStatus }),
      ...(body.canonLocked !== undefined && { canonLocked: body.canonLocked }),
      content: mergedContent as Record<string, unknown>,
    })
    .where(eq(uniqueCharactersTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/unique-characters/:id", async (req, res) => {
  const { id } = DeleteUniqueCharacterParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(uniqueCharactersTable)
    .where(eq(uniqueCharactersTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Unique character not found" });
    return;
  }
  await db.delete(uniqueCharactersTable).where(eq(uniqueCharactersTable.id, id));
  res.status(204).end();
});

// ========== RELATIONSHIPS ==========
router.get("/projects/:id/relationships", async (req, res) => {
  const { id } = ListRelationshipsParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(relationshipsTable)
    .where(eq(relationshipsTable.projectId, id));
  res.json(rows);
});

router.post("/projects/:id/relationships", async (req, res) => {
  const { id } = CreateRelationshipParams.parse(req.params);
  const body = CreateRelationshipBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(relationshipsTable)
    .values({
      projectId: id,
      characterAId: body.characterAId,
      characterBId: body.characterBId,
      relationType: body.relationType,
      isPublic: body.isPublic ?? true,
      trustLevel: body.trustLevel ?? 0,
      hostilityLevel: body.hostilityLevel ?? 0,
      intimacyLevel: body.intimacyLevel ?? 0,
      dependency: body.dependency ?? "",
      historySummary: body.historySummary ?? "",
      content: (body.content ?? {}) as Record<string, unknown>,
    })
    .returning();
  res.status(201).json(created);
});

router.patch("/relationships/:id", async (req, res) => {
  const { id } = UpdateRelationshipParams.parse(req.params);
  const body = UpdateRelationshipBody.parse(req.body);
  const [existing] = await db
    .select()
    .from(relationshipsTable)
    .where(eq(relationshipsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Relationship not found" });
    return;
  }
  const mergedContent = body.content
    ? { ...(existing.content as object), ...(body.content as object) }
    : existing.content;
  const [updated] = await db
    .update(relationshipsTable)
    .set({
      ...(body.relationType !== undefined && { relationType: body.relationType }),
      ...(body.isPublic !== undefined && { isPublic: body.isPublic }),
      ...(body.trustLevel !== undefined && { trustLevel: body.trustLevel }),
      ...(body.hostilityLevel !== undefined && { hostilityLevel: body.hostilityLevel }),
      ...(body.intimacyLevel !== undefined && { intimacyLevel: body.intimacyLevel }),
      ...(body.dependency !== undefined && { dependency: body.dependency }),
      ...(body.historySummary !== undefined && { historySummary: body.historySummary }),
      content: mergedContent as Record<string, unknown>,
    })
    .where(eq(relationshipsTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/relationships/:id", async (req, res) => {
  const { id } = UpdateRelationshipParams.parse(req.params);
  const [existing] = await db
    .select()
    .from(relationshipsTable)
    .where(eq(relationshipsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Relationship not found" });
    return;
  }
  await db.delete(relationshipsTable).where(eq(relationshipsTable.id, id));
  res.status(204).end();
});

// ========== WORLD ==========
router.get("/projects/:id/world", async (req, res) => {
  const { id } = GetWorldParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [row] = await db.select().from(worldsTable).where(eq(worldsTable.projectId, id));
  res.json({ projectId: id, content: row?.content ?? {} });
});

router.patch("/projects/:id/world", async (req, res) => {
  const { id } = UpdateWorldParams.parse(req.params);
  const body = UpdateWorldBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [existing] = await db.select().from(worldsTable).where(eq(worldsTable.projectId, id));
  const merged = { ...((existing?.content as object) ?? {}), ...(body.content as object) };
  if (existing) {
    await db.update(worldsTable).set({ content: merged }).where(eq(worldsTable.projectId, id));
  } else {
    await db.insert(worldsTable).values({ projectId: id, content: merged });
  }
  res.json({ projectId: id, content: merged });
});

// ========== LOCATIONS ==========
router.get("/projects/:id/locations", async (req, res) => {
  const { id } = ListLocationsParams.parse(req.params);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const rows = await db
    .select()
    .from(locationsTable)
    .where(eq(locationsTable.projectId, id))
    .orderBy(desc(locationsTable.strategicImportance));
  res.json(rows);
});

router.post("/projects/:id/locations", async (req, res) => {
  const { id } = CreateLocationParams.parse(req.params);
  const body = CreateLocationBody.parse(req.body);
  if (!(await ownProject(req, id))) {
    res.status(404).json({ error: "Project not found" });
    return;
  }
  const [created] = await db
    .insert(locationsTable)
    .values({
      projectId: id,
      name: body.name,
      alternateNames: body.alternateNames ?? [],
      locationType: body.locationType ?? "",
      region: body.region ?? "",
      parentLocationId: body.parentLocationId ?? null,
      coordinates: body.coordinates ?? "",
      dangerRating: body.dangerRating ?? 0,
      strategicImportance: body.strategicImportance ?? 0,
      symbolicImportance: body.symbolicImportance ?? 0,
      currentStatus: body.currentStatus ?? "active",
      tags: body.tags ?? [],
      summary: body.summary ?? "",
      content: (body.content ?? {}) as Record<string, unknown>,
    })
    .returning();
  res.status(201).json(created);
});

router.get("/locations/:id", async (req, res) => {
  const { id } = GetLocationParams.parse(req.params);
  const [row] = await db.select().from(locationsTable).where(eq(locationsTable.id, id));
  if (!row || !(await ownProject(req, row.projectId))) {
    res.status(404).json({ error: "Location not found" });
    return;
  }
  res.json(row);
});

router.patch("/locations/:id", async (req, res) => {
  const { id } = UpdateLocationParams.parse(req.params);
  const body = UpdateLocationBody.parse(req.body);
  const [existing] = await db.select().from(locationsTable).where(eq(locationsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Location not found" });
    return;
  }
  const mergedContent = body.content
    ? { ...(existing.content as object), ...(body.content as object) }
    : existing.content;
  const [updated] = await db
    .update(locationsTable)
    .set({
      ...(body.name !== undefined && { name: body.name }),
      ...(body.alternateNames !== undefined && { alternateNames: body.alternateNames }),
      ...(body.locationType !== undefined && { locationType: body.locationType }),
      ...(body.region !== undefined && { region: body.region }),
      ...(body.parentLocationId !== undefined && { parentLocationId: body.parentLocationId }),
      ...(body.coordinates !== undefined && { coordinates: body.coordinates }),
      ...(body.dangerRating !== undefined && { dangerRating: body.dangerRating }),
      ...(body.strategicImportance !== undefined && {
        strategicImportance: body.strategicImportance,
      }),
      ...(body.symbolicImportance !== undefined && {
        symbolicImportance: body.symbolicImportance,
      }),
      ...(body.currentStatus !== undefined && { currentStatus: body.currentStatus }),
      ...(body.tags !== undefined && { tags: body.tags }),
      ...(body.summary !== undefined && { summary: body.summary }),
      content: mergedContent as Record<string, unknown>,
    })
    .where(eq(locationsTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/locations/:id", async (req, res) => {
  const { id } = DeleteLocationParams.parse(req.params);
  const [existing] = await db.select().from(locationsTable).where(eq(locationsTable.id, id));
  if (!existing || !(await ownProject(req, existing.projectId))) {
    res.status(404).json({ error: "Location not found" });
    return;
  }
  await db.delete(locationsTable).where(eq(locationsTable.id, id));
  res.status(204).end();
});

export default router;
