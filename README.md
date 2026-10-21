# AI Job Hunter

Upload your resume, find matching jobs from public job APIs, filter them by work mode (local / remote / relocation with visa sponsorship), and generate a tailored cover letter and resume for each offer. Single-user, runs locally.

> **Status:** Phase 1 of 7 — resume upload, profile extraction, editable profile and search preferences.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- SQLite via Prisma 7 with the libSQL driver adapter (switching to Postgres means changing `provider` and the adapter)
- Claude via `@anthropic-ai/sdk`; structured outputs are validated with Zod
- `unpdf` (PDF) and `mammoth` (DOCX) for resume parsing
- Vitest for tests

## Setup

Requirements: Node.js 20.19+ and npm.

```bash
npm install                 # also runs `prisma generate`
cp .env.example .env.local  # then add your ANTHROPIC_API_KEY
npm run db:migrate          # creates prisma/dev.db
npm run dev                 # http://localhost:3000
```

### API keys

| Key | Required | Where to get it |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | https://platform.claude.com/settings/keys |
| `ANTHROPIC_MODEL` | No (default `claude-sonnet-5-5`) | Any Claude model ID |
| `ANTHROPIC_FALLBACKS` | No (default `default`) | `default` retries a request Claude declines on Anthropic's recommended fallback model; `off` disables this |
| `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` | No (phase 2+) | https://developer.adzuna.com/ |
| `JOOBLE_API_KEY` | No (phase 2+) | https://jooble.org/api/about |
| `RAPIDAPI_KEY` (JSearch) | No (phase 2+) | https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch |

Without an Anthropic key, the app still extracts your resume's text and lets you fill the profile by hand.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm test` | Run the unit tests |
| `npm run typecheck` | Generate route types and run `tsc` |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Apply / create Prisma migrations |
| `npm run db:studio` | Browse the database |

## Project layout

```
prompts/            Claude prompts (Markdown, editable; see below)
prisma/             schema.prisma + migrations
src/app/            pages and API route handlers (src/app/api/*)
src/components/     UI components
src/lib/claude/     Claude client, prompt loader, pricing table, usage logging
src/lib/parsing/    PDF / DOCX text extraction
src/lib/profile.ts  profile + preferences persistence and extraction
src/schemas/        Zod schemas shared by forms, API routes and Claude outputs
tests/              Vitest tests
```

## Editing prompts

Each file in `prompts/` has a `<!-- system -->` section followed by a `<!-- user -->` section. `{{variables}}` are filled in at call time, and a missing variable throws an error. Files are read on every call, so edits apply without a restart.

## Token usage and cost

Every Claude call is logged in the `ClaudeUsage` table with its token counts and estimated cost. You can see totals on the **Usage** page. Prices are in `src/lib/claude/pricing.ts`; update them if Anthropic's pricing changes.
