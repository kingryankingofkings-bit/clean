# Workspace

## Overview

Novel OS — a private full-stack platform for writing sci-fi / horror / action novels in
omniscient narration with R-rated support. pnpm workspace monorepo using TypeScript.
Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **Frontend**: React + Vite + wouter + TanStack Query + shadcn/ui (in `artifacts/novel-os`)
- **API framework**: Express 5 (in `artifacts/api-server`)
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Auth**: Replit Auth (OIDC)
- **AI engines**: per-project switchable between Claude (Anthropic) and ChatGPT (OpenAI),
  both wired via Replit AI Integrations. The Style page exposes a Provider + Model picker
  with an "Auto (tier-based)" default. Backend `lib/llm.ts` resolves the active provider
  from `project_settings.content.aiProvider` / `aiModel` per project (30s cache, invalidated
  on settings PATCH). For OpenAI gpt-5* and o3/o4* models temperature is omitted and
  `max_completion_tokens` is used.

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/novel-os run dev` — run the Novel OS web UI

## API route conventions

The OpenAPI spec is the source of truth and the Express routes match it 1:1. Notable paths:

- `/api/projects/:id/dashboard` → `{ counts, progress, recent }`
- `/api/projects/:id/bible` (GET, PATCH)
- `/api/projects/:id/plot` (GET, PATCH)
- `/api/projects/:id/timeline` (GET collection, POST create); `/api/timeline-events/:id` (PATCH, DELETE)
- `/api/projects/:id/continuity/run` — quick scan over chapter manuscripts
- `/api/projects/:id/continuity/audit` — full audit (chronological / situational / location / character / other) over chapters + scenes + info dumps + canon
- `/api/projects/:id/info-dumps` (GET, POST) and `/api/info-dumps/:id` (PATCH, DELETE)
- `/api/projects/:id/info-dumps/compile` → chronological narrative + key-fact digest stored in `info_dump_digests`
- `/api/projects/:id/note-bubbles` (GET, POST) and `/api/note-bubbles/:id` (PATCH, DELETE) for free-floating sticky notes on the vertical Timeline
- `/api/projects/:id/learned-prefs` (GET, POST) and `/api/learned-prefs/:id` (DELETE) — per-project learned author preferences injected into every system prompt
- `/api/projects/:id/voice-capture` (POST) — accepts `{ transcript }`, calls the LLM to categorize the dictation into characters / locations / timeline events / info dumps / note bubbles / learned prefs, persists each row inside one DB transaction, and returns counts plus a one-sentence summary. Shared categorize-and-persist helper lives at `artifacts/api-server/src/lib/voice-categorize.ts`.
- `/api/projects/:id/voice-converse` (POST) — conversational mode for the bubble. Body `{ transcript, history: [{role, content}] }`. The LLM both (1) extracts new facts from the latest turn and persists them via the same shared helper and (2) returns an `assistantMessage` (1–3 sentences, focused follow-up question) plus a `shouldEnd` flag. Project context (existing characters/locations/timeline events) is auto-included in the prompt so questions are grounded in what's already in the bible. The global `VoiceBubble` overlay drives the conversation: tap mic to talk, tap again to send; the AI's reply is spoken aloud via browser SpeechSynthesis and shown in a small transcript panel above the button; tap mic during AI playback to interrupt and respond; the small × button ends the conversation and clears history.
- `/api/projects/:id/voice-command` (POST) — explicit-command routing. Body `{ transcript, command? }`. The server detects an English-language prefix at the start of the transcript (`character|char|person|location|loc|place|event|timeline|info|info dump|lore|note|reminder|preference|pref|style|rule`, followed by `:`, `-`, `—`, `.`, or `,`) and routes the rest of the dictation through a category-specific LLM prompt that fills ALL of that bucket's sub-fields (for a character: name, role, archetype, importance, tags, summary, plus a content jsonb with personality / appearance / background / motivations / relationships / skills / secrets / arc / notes; locations get geography/atmosphere/history/inhabitants/dangers/resources/rules/secrets; events get who/where/what/cause/consequence/witnesses; info-dumps and notes preserve the author's wording; preferences become AI directives). Returns `{ recognized, command, captured, message }`. The frontend `VoiceBubble` does the same regex client-side and routes to this endpoint instead of `voice-converse` — so a single dictation like "Character — Mira Vex, late 20s, ex-military…" lands a fully-fleshed character row in one tap, while free-form talk still goes to the conversational interview.
- `/api/projects/:id/export`
- `/api/projects/:id/ai/scene-action`, `/api/projects/:id/ai/suggest`, `/api/projects/:id/ai/outline`
- `/api/chapters/:id/draft`

## Front-end navigation

- **Characters page** has two sub-tabs: `Cast` and `Relationships`. There is no longer a top-level Relationships nav entry.
- **Information dump** is a dedicated page (`/projects/:id/info-dump`) with a "Compile chronologically" action that calls the LLM to weave dumps into a narrative + facts digest.
- **Account** page (`/projects/:id/account`) holds the per-project Learned Preferences manager.
- **Timeline** is now a horizontal scrolling canvas (years × quarters axis at top, drop-zones for events) with free-floating, draggable note bubbles persisted to `note_bubbles`.

## LLM behaviour (`artifacts/api-server/src/lib/llm.ts`)

`callLlm` accepts both `projectId` and `userId`. When `projectId` is given it
appends a "LEARNED AUTHOR PREFERENCES" block to the system prompt (cached 30s,
invalidated via `invalidateLearnedPrefs(projectId)` from learned-prefs routes).
All OpenAI / ChatGPT calls go through the platform Replit AI Integrations
proxy — there is no longer a per-user BYO OpenAI key UI. (The legacy
`user_secrets` table and `/api/me/openai-key` routes still exist but are no
longer surfaced; the LLM layer falls back to the platform proxy when no
per-user client is available.)

## Manuscript export

`POST /projects/{id}/export` supports `format = markdown | json | txt | html | docx | epub`.
Binary formats (DOCX, EPUB) are built by `artifacts/api-server/src/lib/manuscript-export.ts`
(uses `docx` + `jszip`) and returned base64-encoded; `ExportResult` carries
`encoding: "utf8" | "base64"` and an optional `filename`. The frontend `Data`
page decodes base64 → `ArrayBuffer` → `Blob` for download. DOCX/EPUB only
support `scope=manuscript`.

## Auto continuity audit on chapter draft

`POST /chapters/{id}/audit` runs `runChapterAudit` (in
`artifacts/api-server/src/lib/continuity.ts`), which audits ONLY the given
chapter's manuscript against canon + prior chapter summaries. Cleanup deletes
only existing warnings whose `relatedIds` JSONB array contains
`chapter:<id>` (raw `@>` operator), so audits of one chapter never wipe other
chapters' warnings. Each generated warning has `chapter:<id>` injected into
`relatedIds`. The frontend `Chapters` page automatically calls this right
after `useGenerateChapterDraft` succeeds and toasts the new warning count.

## Manuscript-craft features (Workshop, Series, SceneEditor)

The app implements 20 craft-features across new tables and routes:

### Schemas (lib/db/src/schema.ts)
- `foreshadowing_items` (label/body/setupChapter/payoffChapter/status/kind)
- `manuscript_analyses` (kind=pacing|pov|sensory|repetition|stakes|horror, scope, payload jsonb)
- `chapter_notes` (chapterId, sceneId nullable, body, color, anchorOffset/length)
- `glossary_entries` (term, pronunciation, meaning, kind)
- `reader_knowledge_items` (label/body/revealedChapterId, kind=fact|deception|misdirection)
- `series` + `series_canon_locks` (cross-project canon)
- Plotlines extended: `enterChapterId`, `midpointChapterId`, `resolveChapterId`
- Projects: `seriesId` nullable FK

### Backend routers (registered in `routes/index.ts`)
- `analyses.ts` — `GET /projects/:id/analyses`, `POST /projects/:id/analyses/:kind/run`
- `foreshadowing.ts` — CRUD + `POST /projects/:id/foreshadowing/scan`
- `reader-knowledge.ts` — CRUD
- `series.ts` — CRUD `/series` + `POST /series/:id/canon` / `DELETE /series-canon/:id`
- `glossary.ts` — CRUD + `POST /projects/:id/glossary/extract`
- `chapter-notes.ts` — CRUD scoped to chapter (sceneId optional filter)
- `structure.ts` — `GET /projects/:id/structure`, `POST /projects/:id/structure/seed` (template), `PATCH /story-structures/:id`
- `conversational.ts` — `POST /characters/:id/interview` (in-character chat), `POST /projects/:id/passage/interrogate` (selection chat with manuscript context)
- `plot.ts` extended with `POST /projects/:id/scenes/continue`, `POST /chapters/:id/beat-sheet`, `POST /projects/:id/scenes/rewrite-passage` (3 variants)

LLM prompt builders live in `artifacts/api-server/src/lib/manuscript-craft.ts`.

### Frontend
- `AppShell`: added **Workshop** sidebar entry (per-project) and a top-level pink **Series** link.
- `pages/Workshop.tsx` — tabs: Analyses (run pacing/POV/sensory/repetition/stakes/horror), Foreshadowing (ledger + scan), Reader Knowledge, Subplots (extends Plotlines with chapter cols enter/midpoint/resolve), Structure (seed save-the-cat / hero's-journey / seven-point / three-act), Glossary (with extract-from-manuscript).
- `pages/Series.tsx` + `pages/SeriesEdit.tsx` — root-level routes `/series` and `/series/:seriesId` (NOT under projects). Manage cross-project canon locks.
- `pages/SceneEditor.tsx` — adds **Continue from cursor** (resilient to in-flight edits via anchor-text re-locate), **Rewrite passage (3 variants)** panel, **Interrogate passage** chat, **Sticky notes** panel, and **Focus mode** toggle (CSS-only distraction-free).
- `pages/Chapters.tsx` — per-chapter **Generate beat-sheet** button (sceneCount, replaceExisting, instructions) that creates scenes in bulk.
- `pages/CharacterEdit.tsx` — **Interview character** chat panel (in-canon, full dossier + recent manuscript context).

### Routes wired in `App.tsx`
- `/projects/:id/workshop` → `<Workshop />`
- `/series` → `<Series />`
- `/series/:seriesId` → `<SeriesEdit />` (top-level; outside `ProjectWorkspace` / `AppShell`)

## Sidebar rainbow

`AppShell` cycles ROYGBIV across the sidebar nav (Projects=red, Dashboard=
orange, Story Bible=yellow, Characters=green, Unique Characters=light blue,
World=dark blue, Locations=purple, then repeating).

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
