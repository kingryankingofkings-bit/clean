import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { usersTable } from "./auth";

export const projectsTable = pgTable("projects", {
  id: serial("id").primaryKey(),
  ownerId: varchar("owner_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 255 }).notNull(),
  codename: varchar("codename", { length: 64 }).notNull().default(""),
  genre: varchar("genre", { length: 64 }).notNull().default("sci-fi"),
  subgenre: varchar("subgenre", { length: 64 }).notNull().default("horror"),
  audience: varchar("audience", { length: 64 }).notNull().default("adult"),
  targetPages: integer("target_pages").notNull().default(400),
  targetWordCount: integer("target_word_count").notNull().default(110000),
  canonLocked: boolean("canon_locked").notNull().default(false),
  seriesId: integer("series_id"),
  seriesOrder: integer("series_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type Project = typeof projectsTable.$inferSelect;
export type InsertProject = typeof projectsTable.$inferInsert;

export const projectSettingsTable = pgTable("project_settings", {
  projectId: integer("project_id")
    .primaryKey()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const storyBiblesTable = pgTable("story_bibles", {
  projectId: integer("project_id")
    .primaryKey()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const worldsTable = pgTable("worlds", {
  projectId: integer("project_id")
    .primaryKey()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const preludesTable = pgTable("preludes", {
  projectId: integer("project_id")
    .primaryKey()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const plotArchitecturesTable = pgTable("plot_architectures", {
  projectId: integer("project_id")
    .primaryKey()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const stylesTable = pgTable("styles", {
  projectId: integer("project_id")
    .primaryKey()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const charactersTable = pgTable("characters", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 255 }).notNull().default(""),
  archetype: varchar("archetype", { length: 128 }).notNull().default(""),
  role: varchar("role", { length: 128 }).notNull().default(""),
  importance: integer("importance").notNull().default(50),
  tags: jsonb("tags").notNull().$type<string[]>().default([]),
  summary: text("summary").notNull().default(""),
  canonStatus: varchar("canon_status", { length: 32 }).notNull().default("draft"),
  canonLocked: boolean("canon_locked").notNull().default(false),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  lastAiTouchedAt: timestamp("last_ai_touched_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const uniqueCharactersTable = pgTable("unique_characters", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  threatClassification: varchar("threat_classification", { length: 128 })
    .notNull()
    .default(""),
  symbolicMeaning: text("symbolic_meaning").notNull().default(""),
  tags: jsonb("tags").notNull().$type<string[]>().default([]),
  summary: text("summary").notNull().default(""),
  canonStatus: varchar("canon_status", { length: 32 }).notNull().default("draft"),
  canonLocked: boolean("canon_locked").notNull().default(false),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const relationshipsTable = pgTable("relationships", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  characterAId: integer("character_a_id").notNull(),
  characterBId: integer("character_b_id").notNull(),
  relationType: varchar("relation_type", { length: 128 }).notNull(),
  isPublic: boolean("is_public").notNull().default(true),
  trustLevel: integer("trust_level").notNull().default(0),
  hostilityLevel: integer("hostility_level").notNull().default(0),
  intimacyLevel: integer("intimacy_level").notNull().default(0),
  dependency: varchar("dependency", { length: 128 }).notNull().default(""),
  historySummary: text("history_summary").notNull().default(""),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const locationsTable = pgTable("locations", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  alternateNames: jsonb("alternate_names").notNull().$type<string[]>().default([]),
  locationType: varchar("location_type", { length: 128 }).notNull().default(""),
  region: varchar("region", { length: 128 }).notNull().default(""),
  parentLocationId: integer("parent_location_id"),
  coordinates: varchar("coordinates", { length: 128 }).notNull().default(""),
  dangerRating: integer("danger_rating").notNull().default(0),
  strategicImportance: integer("strategic_importance").notNull().default(0),
  symbolicImportance: integer("symbolic_importance").notNull().default(0),
  currentStatus: varchar("current_status", { length: 64 }).notNull().default("active"),
  tags: jsonb("tags").notNull().$type<string[]>().default([]),
  summary: text("summary").notNull().default(""),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const timelineEventsTable = pgTable("timeline_events", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 255 }).notNull(),
  eventType: varchar("event_type", { length: 64 }).notNull().default(""),
  year: integer("year").notNull(),
  quarter: integer("quarter").notNull(),
  finerDate: varchar("finer_date", { length: 64 }).notNull().default(""),
  summary: text("summary").notNull().default(""),
  certainty: varchar("certainty", { length: 32 }).notNull().default("fixed"),
  visibility: varchar("visibility", { length: 32 }).notNull().default("on-page"),
  tags: jsonb("tags").notNull().$type<string[]>().default([]),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const timelineNodesTable = pgTable("timeline_nodes", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  locationId: integer("location_id").notNull(),
  year: integer("year").notNull(),
  quarter: integer("quarter").notNull(),
  x: integer("x").notNull().default(0),
  y: integer("y").notNull().default(0),
  status: varchar("status", { length: 64 }).notNull().default("active"),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const plotlinesTable = pgTable("plotlines", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  kind: varchar("kind", { length: 64 }).notNull().default("subplot"),
  importance: integer("importance").notNull().default(50),
  status: varchar("status", { length: 32 }).notNull().default("planned"),
  summary: text("summary").notNull().default(""),
  characterIds: jsonb("character_ids").notNull().$type<number[]>().default([]),
  enterChapterId: integer("enter_chapter_id"),
  midpointChapterId: integer("midpoint_chapter_id"),
  resolveChapterId: integer("resolve_chapter_id"),
  stakes: text("stakes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const chaptersTable = pgTable("chapters", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  orderIndex: integer("order_index").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  actNumber: integer("act_number").notNull().default(1),
  status: varchar("status", { length: 32 }).notNull().default("planned"),
  wordCount: integer("word_count").notNull().default(0),
  summary: text("summary").notNull().default(""),
  plan: text("plan").notNull().default(""),
  manuscript: text("manuscript").notNull().default(""),
  memorySummary: text("memory_summary").notNull().default(""),
  lastAiTouchedAt: timestamp("last_ai_touched_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const scenesTable = pgTable("scenes", {
  id: serial("id").primaryKey(),
  chapterId: integer("chapter_id")
    .notNull()
    .references(() => chaptersTable.id, { onDelete: "cascade" }),
  orderIndex: integer("order_index").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  purpose: text("purpose").notNull().default(""),
  povCharacterId: integer("pov_character_id"),
  locationId: integer("location_id"),
  beats: text("beats").notNull().default(""),
  prose: text("prose").notNull().default(""),
  status: varchar("status", { length: 32 }).notNull().default("planned"),
  wordCount: integer("word_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const continuityWarningsTable = pgTable("continuity_warnings", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 64 }).notNull(),
  severity: varchar("severity", { length: 32 }).notNull().default("important"),
  title: varchar("title", { length: 255 }).notNull(),
  body: text("body").notNull().default(""),
  relatedIds: jsonb("related_ids").notNull().$type<string[]>().default([]),
  status: varchar("status", { length: 32 }).notNull().default("open"),
  resolutionNote: text("resolution_note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const finalRunsTable = pgTable("final_runs", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .unique()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  status: varchar("status", { length: 32 }).notNull().default("idle"),
  currentChapterIndex: integer("current_chapter_index").notNull().default(0),
  totalChapters: integer("total_chapters").notNull().default(0),
  log: jsonb("log").notNull().$type<Array<Record<string, unknown>>>().default([]),
  gap: jsonb("gap").$type<Record<string, unknown> | null>(),
  instructions: text("instructions").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const snapshotsTable = pgTable("snapshots", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 255 }).notNull(),
  notes: text("notes").notNull().default(""),
  data: jsonb("data").notNull().$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const activityLogTable = pgTable("activity_log", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 64 }).notNull(),
  label: varchar("label", { length: 512 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const infoDumpsTable = pgTable("info_dumps", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 255 }).notNull().default(""),
  source: varchar("source", { length: 128 }).notNull().default("note"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }),
  content: text("content").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const infoDumpDigestsTable = pgTable("info_dump_digests", {
  projectId: integer("project_id")
    .primaryKey()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  narrative: text("narrative").notNull().default(""),
  facts: jsonb("facts").notNull().$type<string[]>().default([]),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const noteBubblesTable = pgTable("note_bubbles", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  x: integer("x").notNull().default(0),
  y: integer("y").notNull().default(0),
  width: integer("width").notNull().default(220),
  height: integer("height").notNull().default(120),
  color: varchar("color", { length: 32 }).notNull().default("amber"),
  text: text("text").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const userSecretsTable = pgTable("user_secrets", {
  userId: varchar("user_id")
    .primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  openaiApiKey: text("openai_api_key").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const learnedPreferencesTable = pgTable("learned_preferences", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 64 }).notNull().default("preference"),
  content: text("content").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ===== Foreshadowing & Chekhov ledger =====
export const foreshadowingItemsTable = pgTable("foreshadowing_items", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 32 }).notNull().default("setup"), // setup | payoff | chekhov
  title: varchar("title", { length: 255 }).notNull(),
  body: text("body").notNull().default(""),
  setupChapterId: integer("setup_chapter_id"),
  setupSceneId: integer("setup_scene_id"),
  payoffChapterId: integer("payoff_chapter_id"),
  payoffSceneId: integer("payoff_scene_id"),
  status: varchar("status", { length: 32 }).notNull().default("open"), // open | paid | broken | dropped
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// ===== Manuscript analyses (pacing, POV, sensory, repetition, stakes, horror) =====
export const manuscriptAnalysesTable = pgTable("manuscript_analyses", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  chapterId: integer("chapter_id"),
  kind: varchar("kind", { length: 64 }).notNull(), // pacing | pov | sensory | repetition | stakes | horror | structure
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ===== Chapter notes (sticky notes / inline comments on the manuscript) =====
export const chapterNotesTable = pgTable("chapter_notes", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  chapterId: integer("chapter_id").notNull(),
  sceneId: integer("scene_id"),
  anchorText: text("anchor_text").notNull().default(""),
  comment: text("comment").notNull().default(""),
  color: varchar("color", { length: 32 }).notNull().default("amber"),
  resolved: boolean("resolved").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// ===== Glossary / pronunciation guide =====
export const glossaryEntriesTable = pgTable("glossary_entries", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  term: varchar("term", { length: 255 }).notNull(),
  pronunciation: varchar("pronunciation", { length: 255 }).notNull().default(""),
  meaning: text("meaning").notNull().default(""),
  kind: varchar("kind", { length: 64 }).notNull().default("term"), // term | name | place | tech | concept
  firstSeenChapterId: integer("first_seen_chapter_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// ===== Reader-knowledge ledger (what the reader knows vs each character at any chapter) =====
export const readerKnowledgeItemsTable = pgTable("reader_knowledge_items", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projectsTable.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 255 }).notNull(),
  body: text("body").notNull().default(""),
  revealedToReaderChapterId: integer("revealed_to_reader_chapter_id"),
  knownByCharacterIds: jsonb("known_by_character_ids").notNull().$type<number[]>().default([]),
  hiddenFromCharacterIds: jsonb("hidden_from_character_ids").notNull().$type<number[]>().default([]),
  status: varchar("status", { length: 32 }).notNull().default("hidden"), // hidden | revealed | resolved
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

// ===== Series bible =====
export const seriesTable = pgTable("series", {
  id: serial("id").primaryKey(),
  ownerId: varchar("owner_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  codename: varchar("codename", { length: 64 }).notNull().default(""),
  premise: text("premise").notNull().default(""),
  tone: text("tone").notNull().default(""),
  arcSummary: text("arc_summary").notNull().default(""),
  content: jsonb("content").notNull().$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const seriesCanonLocksTable = pgTable("series_canon_locks", {
  id: serial("id").primaryKey(),
  seriesId: integer("series_id")
    .notNull()
    .references(() => seriesTable.id, { onDelete: "cascade" }),
  fromProjectId: integer("from_project_id"),
  kind: varchar("kind", { length: 64 }).notNull(), // character | location | event | rule | tone
  title: varchar("title", { length: 255 }).notNull(),
  body: text("body").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
