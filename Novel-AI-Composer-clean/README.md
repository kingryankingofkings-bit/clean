# Novel AI Composer / Novel OS

This is a cleaned GitHub-ready version of the Replit export. The original zip contained Replit cache folders and Git internals that should not be uploaded to GitHub.

## What this app is

- Frontend: React + Vite in `artifacts/novel-os`
- Backend API: Express in `artifacts/api-server`
- Database: PostgreSQL + Drizzle in `lib/db`
- Package manager: pnpm workspace

## Requirements

Install these first:

- Node.js 24 recommended. Node.js 22 may also work for local development.
- pnpm 10+
- PostgreSQL database URL from Neon, Supabase, Railway, local Postgres, or another Postgres host.

## Setup

From the project folder:

```bash
pnpm install
cp .env.example .env
```

Then edit `.env` and set at minimum:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require
DEV_AUTH=true
```

AI generation features also require at least one of:

```env
ANTHROPIC_API_KEY=your_key_here
OPENAI_API_KEY=your_key_here
```

## Database setup

Push the Drizzle schema to your database:

```bash
pnpm --filter @workspace/db run push
```

## Run locally

Use Git Bash, WSL, macOS Terminal, or Linux shell:

```bash
pnpm run dev
```

Open:

```text
http://localhost:5173
```

The API runs on:

```text
http://localhost:8080
```

## Useful commands

```bash
pnpm run dev              # run backend and frontend together
pnpm run dev:api          # run backend only
pnpm run dev:web          # run frontend only
pnpm run typecheck        # TypeScript checks
pnpm run build            # build all packages
pnpm run build:web        # build frontend
pnpm run build:api        # build API
```

## GitHub upload

Create a new empty GitHub repository. Do not initialize it with a README, license, or gitignore. Then run:

```bash
git init -b main
git add .
git commit -m "Initial clean app upload"
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
git push -u origin main
```

## Notes

- `.git`, `.local`, Replit package caches, build output, and generated TypeScript build info were removed from this cleaned version.
- Local auth bypass is enabled with `DEV_AUTH=true`, so you do not need Replit OIDC just to run the app locally.
- Replit Auth can still be configured later by setting `DEV_AUTH=false` and providing the Replit OIDC environment values.
