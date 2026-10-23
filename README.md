# AI Job Hunter

Upload your resume, find matching jobs from public job APIs, filter them by work mode (local / remote / relocation with visa sponsorship), and generate a tailored cover letter and resume for each offer. Single-user, runs locally.

## What it does

1. **Profile:** upload a PDF or DOCX resume, and Claude turns it into a structured, editable profile. Then set your target titles, home country, languages and relocation countries.
2. **Search:** fetch offers from public job APIs in the background, keep the relevant ones, and merge duplicates across sources.
3. **Classify:** label each offer local, remote (with who can apply and whether you're eligible) or relocation, plus visa sponsorship yes / no / unknown. Each label shows the sentence that justified it.
4. **Match:** a free, local keyword ranking orders every offer, and each job shows which of your skills it mentions and which skills it asks for that you don't list. No AI is used.
5. **Apply:**
   - Write a cover letter in the posting's language.
   - Tailor your resume, checked by an honesty validator.
   - Export both to Word and PDF.
6. **Track:** follow each application from Saved through Applied, Interview, Offer or Rejected, with notes, dates and the exact documents you sent.

Each user signs in to their own private workspace and uses their own free Gemini key (or an AI the server shares).

**Appearance:** light, dark, or follow the system setting (the user menu or Settings → Appearance; saved per browser). The app logo is `public/logo.jpg`; the header mark and favicons are cropped from it (`public/logo-mark.png`, `src/app/icon.png`, `src/app/apple-icon.png`). Colors are theme tokens in `src/app/globals.css`.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- SQLite via Prisma 7 with the libSQL driver adapter (switching to Postgres means changing `provider` and the adapter)
- Claude via `@anthropic-ai/sdk`; structured outputs are validated with Zod
- `unpdf` (PDF) and `mammoth` (DOCX) for resume parsing
- `docx` for Word export; `@react-pdf/renderer` with Noto Sans for PDF export
- Vitest for tests

## Setup

Requirements: Node.js 20.19+ and npm.

```bash
npm install                 # also runs `prisma generate`
cp .env.example .env.local
npm run db:migrate          # creates prisma/dev.db
npm run dev                 # http://localhost:3000
```

Then open the app, **create your account**, and add your free Gemini key under **Settings** (see below).

For production use, run `npm run build && npm start`.

### Deploying to Render (free)

Render's free plan has no persistent disk, so the database goes on [Turso](https://turso.tech) (free hosted libSQL, same SQLite schema). `render.yaml` describes the service: create a Turso database and token, then in Render choose **New > Blueprint**, pick this repo and fill in `DATABASE_URL` (`libsql://...`) and `DATABASE_AUTH_TOKEN`. Each deploy runs `npm run db:deploy` before building. Free instances sleep after 15 minutes idle; the first request then takes about a minute.

### Accounts

- **Sign-in required:** every page and API route requires a signed-in user. Create an account on the login page with an email and a strong password.
- **Password rules:** at least 10 characters (128 at most), with an uppercase letter, a lowercase letter, a number and a symbol. Common passwords, your email name and a character repeated 4+ times in a row are refused. The form shows each rule live with a strength meter, and the server enforces the same rules (`src/lib/auth/password.ts`).
- **Changing your password:** Settings → Password. You need your current password, and every other session is signed out.
- **Your data is private:** each user has their own profile, preferences, job offers, scores, cover letters, resumes, applications and usage history. Job offers are per user because "local vs relocation", eligibility and scores depend on each user's home country and profile. Only the raw job-API cache is shared, which saves requests.
- **First account:** it takes over any data created before accounts existed, so upgrading loses nothing.
- **Closing sign-up:** set `ALLOW_SIGNUP=false` once everyone who needs an account has one.
- **Security:**
  - Passwords are hashed with scrypt.
  - Sessions last 30 days, in an httpOnly, SameSite=Lax cookie. The database stores only a hash of the session token.
  - After 10 failed logins, an email or IP address is blocked for 15 minutes.
  - Every lookup by id checks that the item belongs to you, so you can't read another user's data by guessing an id.

### AI: each user's own Gemini key

Each user picks their AI under **Settings**:
- **Their own Google Gemini key (free).**
  1. Create the key at https://aistudio.google.com/apikey (Google account, no card).
  2. Paste it in Settings. It's checked with a free request to Google before saving.
  3. The key is stored encrypted (AES-256-GCM) and never sent back to the browser; only its last 4 characters are shown. You can replace or remove it at any time.
  4. Each user's AI requests use their own key and count against their own free daily limit.
- **The server's AI.** Only when the person running the app sets `SHARE_SERVER_AI=true`; see below.

Gemini's free tier has daily limits, and Google uses free-tier content to improve its products, including the resume text you send. The model can be changed per user; any model marked free on https://ai.google.dev/gemini-api/docs/pricing works.

**Sharing one AI with every user (optional):** set `SHARE_SERVER_AI=true` and choose `AI_PROVIDER`:
- `ollama`: a free model running on the server. Install https://ollama.com, run `ollama pull qwen2.5:7b`, and keep Ollama running. Nothing leaves the server, but it's slow without a graphics card (minutes per letter) and lower quality.
- `gemini`: the server's `GEMINI_API_KEY`, so every user shares one free daily limit.
- `anthropic`: Claude with `ANTHROPIC_API_KEY`. This is paid, and **every user's requests are billed to you**: about $0.01–0.05 per letter or resume. The Claude API has no free tier.

Sharing is off by default, so a server key is never used for other users by accident.

How the providers compare:
- **Prompts and checks:** all of them run the same prompts and the same validation. Answers are checked against the same formats, with one retry when a model returns invalid JSON.
- **Claude-only features:** prompt caching and the refusal fallback.

Without any AI, the app still extracts your resume's text (fill the profile by hand), searches and classifies jobs (ambiguous visa cases stay "unknown"), ranks them by keywords, and tracks applications.

### Settings (`.env.local`)

| Key | Required | What it does |
|---|---|---|
| `ALLOW_SIGNUP` | No (default `true`) | Whether new accounts can be created |
| `APP_SECRET` | No locally; yes when deploying | Encrypts saved API keys. If empty, one is generated in `.data/app-secret`. Changing it makes saved keys unreadable, and users must enter them again. |
| `SHARE_SERVER_AI` | No (default `false`) | Offer the server's AI (below) to every user |
| `AI_PROVIDER` | With sharing | The shared AI: `gemini`, `ollama` or `anthropic` |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | With shared `gemini` | Server Gemini key; the default model (`gemini-3.8-flash`) also applies to users' own keys |
| `OLLAMA_URL` / `OLLAMA_MODEL` | No (defaults `http://localhost:11434`, `qwen2.5:7b`) | Ollama server and model |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL` / `ANTHROPIC_FALLBACKS` | With shared `anthropic` | Claude key (paid), model (default `claude-sonnet-5-5`), refusal fallback |
| `JOB_SOURCES_DISABLED` | No | Comma-separated source ids to turn off, e.g. `remoteok,arbeitnow` |
| `GREENHOUSE_BOARDS` / `LEVER_BOARDS` | No | Companies to follow, as comma-separated slugs: `gitlab` from `boards.greenhouse.io/gitlab`, `spotify` from `jobs.lever.co/spotify` |
| `ADZUNA_APP_ID` + `ADZUNA_APP_KEY` | No | Free at https://developer.adzuna.com (register an app) |
| `JOOBLE_API_KEY` | No | Free on request at https://jooble.org/api/about |
| `RAPIDAPI_KEY` | No | JSearch on RapidAPI: subscribe to the free plan at https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm test` | Run the unit tests |
| `npm run typecheck` | Generate route types and run `tsc` |
| `npm run lint` | ESLint |
| `npm run db:migrate` | Apply / create Prisma migrations |
| `npm run db:deploy` | Apply migrations to `DATABASE_URL` (local file or Turso), used when deploying |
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
src/lib/sources/    job source adapters (one file per source), shared HTTP cache, text cleanup
src/lib/search/     search run, relevance filter, normalization + dedup, storage
src/lib/classify/   work mode, remote eligibility and visa classification (geo data, rules)
src/lib/scoring/    BM25 keyword ranking and skill matching (no AI)
src/lib/letters/    cover letter generation, honesty check, DOCX / PDF export
src/lib/resume/     resume tailoring, honesty validator, DOCX / PDF export
src/lib/applications/ application tracker (status history, attached documents)
src/lib/auth/       accounts, sessions, per-user AI settings, encryption, request context
src/lib/tasks/      in-process background tasks with progress
src/lib/jobs/       job list / detail queries
src/schemas/        Zod schemas shared by forms, API routes and Claude outputs
tests/              Vitest tests
```

## Job sources

| Source | Kind | Key | Notes |
|---|---|---|---|
| [Remotive](https://remotive.com) | Remote | none | The free API returns only the 10 most recent listings. Cached 6 h; Remotive asks for at most ~4 calls a day. |
| [Remote OK](https://remoteok.com) | Remote | none | Latest ~100 listings. Cached 1 h. |
| [We Work Remotely](https://weworkremotely.com) | Remote | none | Public RSS feed, latest ~100 jobs. Country restrictions are kept for eligibility. Cached 1 h. |
| [Himalayas](https://himalayas.app) | Remote | none | Search API, one request per target title (up to 3, 20 results each). Location and time-zone restrictions are used for eligibility. Cached 6 h. |
| [Jobicy](https://jobicy.com) | Remote | none | Search API, one request per target title (up to 3, 50 results each). Hourly salaries are shown as text. Cached 6 h. |
| [Working Nomads](https://www.workingnomads.com) | Remote | none | One JSON feed of the latest ~40–50 remote jobs (no search). Cached 3 h. |
| [Arbeitnow](https://www.arbeitnow.com) | Visa / Europe | none | First 2 pages (300 jobs each) of the regular feed and of the `visa_sponsorship=true` feed. Jobs from the visa feed are flagged "Visa sponsorship (source flag)". Cached 1 h. |
| [Landing.jobs](https://landing.jobs) | Visa / Europe | none | European tech jobs (Portugal, Spain, Germany, Netherlands…), up to 4 pages of 50. Jobs whose company pays relocation are tagged "Relocation paid" and say so in the description. Cached 6 h. |
| [Tanitjobs](https://www.tanitjobs.com) | Tunisia | none | No API, and its RSS feed has only the 10 newest offers, so the first page of its keyword search is read, once per target title (up to 3). Descriptions are the short excerpts shown on the search page. Cached 6 h. |
| [Keejob](https://www.keejob.com) | Tunisia | none | Every active offer from `llms-full.txt` (one request). Offers that match your profile (up to 20) get their full description from the offer's Markdown page, cached 24 h. List cached 6 h. |
| [Tunisie Travail](https://www.tunisietravail.net) | Tunisia | none | WordPress API search, one request per target title (up to 3, 30 newest each). Place and job family come from the post's categories; posts about jobs abroad keep that country as the location. Cached 6 h. |
| [Adzuna](https://www.adzuna.com) | General | `ADZUNA_APP_ID` + `ADZUNA_APP_KEY` | One request per target title × country (up to 3 × 3), for countries Adzuna covers (UK, US, DE, FR, NL, ES, IT, PL…; not Tunisia). Descriptions are snippets. Adzuna's own salary estimates aren't shown as offered salaries. Cached 6 h. |
| [Jooble](https://jooble.org) | General | `JOOBLE_API_KEY` | One request per title × country (up to 3 × 3). Descriptions are snippets. Cached 6 h. |
| [JSearch](https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch) | General (LinkedIn, Indeed… via Google for Jobs) | `RAPIDAPI_KEY` | Capped at 2 titles × 2 countries per search and cached 12 h, because the free plan has a small monthly quota. |
| Greenhouse | Company boards | `GREENHOUSE_BOARDS` | Every open job at the listed companies. Large boards can take ~30 s; the time limit is 90 s. Cached 6 h. |
| Lever | Company boards | `LEVER_BOARDS` | Same, for companies on Lever. The workplace type (remote / hybrid / on-site) is used for classification. |
| Ashby | Company boards | `ASHBY_BOARDS` | Same, for companies on Ashby (`jobs.ashbyhq.com/<slug>`), e.g. `ramp`. Includes the salary range when the company publishes it. |
| Recruitee | Company boards | `RECRUITEE_BOARDS` | Same, for companies on Recruitee (`<slug>.recruitee.com`), e.g. `bunq`. |
| SmartRecruiters | Company boards | `SMARTRECRUITERS_COMPANIES` | For large employers (`jobs.smartrecruiters.com/<Company>`, e.g. `BoschGroup`; case matters). Searched by target title (up to 3 × 10), then one request per posting for its description. |

A source is skipped and listed as disabled when its key or company list is missing; see `/api/sources` or the Dashboard. Every offer links back to the original listing ("View on …"), as these sources' terms ask.

Not verified against a live key yet: **Jooble** and **JSearch**. Their public documentation can't be read without an account, so their adapters follow the standard request and response formats and parse every field defensively; a different format shows up as a clear error for that source. **Adzuna** follows its published documentation. **Tanitjobs** is read from its HTML search page, so a site redesign shows up as a "the search page has no job list" error for that source.

**Choosing the kind of offer:** above the list, pick **Local** (jobs in your home country), **Remote** or **Relocation** (jobs in the countries you'd move to, set in your search preferences), or **All offers**. Each shows how many offers it has, and the choice stays in the URL.

**How a search works**

1. Click **Search now** on the Jobs page. The search runs in the background, and the page polls its progress per source.
2. Each source fetches its feed through `src/lib/sources/http.ts`. Responses are cached in the database for the source's TTL, requests to the same host are spaced 1.5 s apart, and 429/5xx responses are retried with backoff. If a source is down, the last cached copy is used.
3. Offers are kept only if their title matches one of your target titles, or if their title and tags mention at least two of your hard skills. Seniority words are ignored, and developer/engineer/Entwickler/développeur count as the same word.
4. Offers are deduplicated by normalized title + company + location. Gender markers like "(m/w/d)" and legal suffixes like "GmbH" are stripped, and remote offers share one location. A duplicate keeps a link to every source that listed it.

Only one search runs at a time. If the server restarts mid-search, that search is marked as interrupted.

## Classification

Every offer gets these labels, each stored with the sentence or field that justified it, how it was decided, and a confidence level. They are shown on the job detail page.

| Label | Values | How it's decided |
|---|---|---|
| Work mode | local, remote, relocation, unknown | Remote: the source's flag, then the location field, then the title, then strong phrases in the description ("fully remote", "remote-first"). A perk like "remote work options" doesn't count. Otherwise the job's country (from the location, using `src/lib/classify/geo.ts`) is compared with your home country: same country is local, another country is relocation. |
| Who can apply (remote only) | worldwide, restricted, unknown | The location field ("Europe, UTC−1 to UTC+3"), then phrases like "must be based in…", "work from anywhere in…" or "Location: …". "Customers worldwide" doesn't count. |
| Your eligibility (remote only) | yes, no, unknown | Yes if the scope is worldwide or includes your country, its region (EMEA, MENA, Africa…), or a time zone overlapping yours. |
| Visa sponsorship | yes, no, unknown | 1. Explicit refusals ("we cannot sponsor", "must already have the right to work"), in English, German and French. A negation earlier in the same clause also flips a positive phrase. 2. The source's flag (Arbeitnow's visa feed). 3. Explicit offers ("visa sponsorship", "Blue Card", "help with your visa"). Anything else that mentions the topic without a clear answer (relocation help only, or a yes and a no together) stays "unknown", and the sentence is shown with low confidence so you can judge. |

Classification uses no AI, so it never uses your AI quota.

Classification runs at the end of every search, again for all offers when you change your home country or city, and on demand with "Re-run classification" on the Jobs page. Only offers whose listing, home location or rules changed are processed. If you change the rules, bump `CLASSIFIER_VERSION` in `src/lib/classify/index.ts`.

The place list in `geo.ts` covers about 100 countries and the cities common in these sources. An unrecognized place gives "unknown", never a guess; add rows to the list as needed.

## Job matching

Matching is free and runs locally; it uses no AI, so it never touches your AI quota. (AI scoring was removed: Gemini's free tier allows about 20 requests a day, and scoring one search needed 30.)

- **Match score:** a BM25 keyword ranking compares every offer with your profile. Target titles count most, then hard skills and your current title, then recent roles, project technologies and certifications. The keyword score is then weighted by **technology fit**: technologies named in the job title describe the job's stack, so a title naming one you don't use lowers the score, a programming language most of all ("Développeur Java React" for a JavaScript/React developer drops to well under half). Technologies in the description lower it more gently, by the share you know. Frameworks count for the language they're built on (React → JavaScript, Angular and NestJS → TypeScript, Symfony → PHP, .NET → C#, Spring Boot → Java, FastAPI → Python). It's shown as 0–100, relative to your best offer, and "Best match first" sorts by it. It updates after every search and whenever you save your profile.
- **Skills:** each job lists your skills that the posting mentions (✓) and well-known skills it asks for that your profile doesn't list (✗). Common spellings count as the same skill (React / ReactJS, Node.js / NodeJS), and names match whole words only, so Java doesn't match JavaScript. A language isn't listed as missing when you know a framework built on it. The list is in `src/lib/scoring/skills.ts`.

## Cover letters

Open a job and click **Cover letter**. Pick a tone and a language, then generate.
- **Tone:** formal (traditional business register) or modern (direct and warm).
- **Language:** "Same as the job posting" (the default), or English, French, German, Spanish, Italian, Dutch, Portuguese, Polish or Arabic.

Each generation is saved as a new version, and you can edit any version in the browser.

**Honesty:** the prompt (`prompts/cover-letter.md`) tells Claude to use only facts from your profile: no invented experience, numbers or "X years of experience". As a safety net, every number in the letter is checked against your profile and the job posting. Numbers found in neither are listed as warnings to verify, and the check runs again on your own edits.

**Export:**
- **Word (.docx):** works for every language. Right-to-left letters are marked as right-to-left in Word.
- **PDF:**
  - *Left-to-right languages:* generated on the server with Noto Sans, so accented and Central European letters (é, ü, ł, ő…) render correctly.
  - *Arabic and other right-to-left languages:* "PDF (print view)" opens an A4 page; choose "Save as PDF" in the print dialog. The PDF library mis-orders mixed Arabic/Latin lines, while browsers lay them out correctly.

The sender block (your location, email, phone, LinkedIn) comes from your profile's contact details, and the date is formatted in the letter's language.

## Tailored resumes

Open a job and click **Tailored resume**. Claude reorders and rewords your experience for the posting, uses the posting's terminology where it truthfully applies (for ATS keyword matching), and orders your skills by relevance. Each generation is a new version.

**How honesty is enforced:**
1. **By construction.**
   - Claude sees your profile with an id on every role, bullet, project, degree and certification. It returns rewritten text, plus the source bullet ids for every bullet.
   - Employers, roles, dates, institutions and degrees are never taken from Claude's answer; they always come from your profile. Each version stores a snapshot of the profile it was made from.
2. **Rule-based validator** (`src/lib/resume/validate.ts`). It flags:
   - **Bullets without a source:** a bullet that cites no source bullet, or one from a different role.
   - **Numbers:** a number that isn't in the bullet's source, or isn't in your profile at all.
   - **Tools and terms:** technical terms that aren't in your profile. That means acronyms, CamelCase names, names with `.`, `#` or `+`, and known tool names. The flag says when a term was copied from the job posting.
   - **Skills:** skills that aren't yours.
   - **Headline seniority:** a seniority word ("Senior", "Lead"…) that isn't in your titles or target titles.

   Ordinary words in any language aren't flagged, so translation and rephrasing don't raise false alarms.
3. **AI review** (`prompts/validate-honesty.md`), **off by default** to save quota; turn it on in Settings → AI. A second, separate call compares the result with your original profile and reports inflated claims, e.g. "contributed" → "led", added responsibilities, or moved achievements. Each reported quote is checked to really exist in the resume.

Flags are listed at the top of the page. Fix the text (flags are re-checked on save) or dismiss a flag if it's actually true; then consider adding that fact to your profile. **Export is blocked until every flag is resolved.**

**Compare and edit:**
- **Compare:** shows your profile and the tailored version side by side, with word-level changes highlighted and the source of each bullet.
- **Edit:** lets you change the headline, summary, skills and bullets, and include or exclude roles, projects, education and certifications.

**Export:** single-column, ATS-friendly Word and PDF, with real text and standard section headings in the resume's language. There are no tables, columns, images or headers/footers. Right-to-left resumes use the print view for PDF, as cover letters do.

## Application tracker

On a job page, click **Save to tracker**. The **Applications** page lists everything you track, filterable by status: Saved → Applied → Interview → Offer → Rejected.

Each application keeps:
- **History:** every status change with its date. The applied date is the first move past "Saved".
- **Notes:** saved when you click away.
- **Documents:** the cover letter and tailored resume versions you sent. When you mark an application **Applied**, the latest versions are attached automatically if none are; you can switch to other versions with "change versions".

Removing an application from the tracker keeps the offer and its documents.

## Tests

Run them with `npm test` (Vitest). They cover:
- **Source adapters:** all ten, with synthetic payloads shaped like each API's real responses, including the RSS feed, POST requests, and API keys staying out of cache keys.
- **Search:** text cleanup, deduplication and relevance matching, and the search run, including a source failing.
- **Classification:** geography, remote eligibility, work mode, visa rules with negations in English, German and French, and the Claude-answer quote check.
- **Scoring:** BM25, the keyword query, prompt layout for caching, and matched-skill verification.
- **Cover letters:** the number check, plus DOCX and PDF output read back from the files.
- **Resume honesty validator:** numbers, tools, skills, sources, seniority, and no false flags on translated text. Also normalization, flag merging and exports.
- **Application history.**
- **Accounts:** password hashing, password rules and changing a password, encrypted keys and tamper detection, the login-attempt limit, and 401s for signed-out requests.
- **AI providers:** request format, keys kept out of URLs, errors, JSON parsing and the retry, using a mocked network.

None of the tests call Claude or the job APIs.

## Not implemented

- **LinkedIn, Welcome to the Jungle and Relocate.me:** LinkedIn has no public jobs API and its terms forbid scraping, Welcome to the Jungle blocks automated requests, and Relocate.me has no API or feed and builds its job list in the browser. Instead, the Jobs page has a collapsible "Also search on…" card whose links open each site's own search, pre-filled with your target titles and the kind of offer you chose (Welcome to the Jungle is hidden for local offers, Relocate.me shows only for relocation). LinkedIn listings can also come in through **JSearch** (Google for Jobs) with a free `RAPIDAPI_KEY`.
- **The Muse** (its API blocks requests) and **DevITjobs** (its API now redirects to a sign-up page).

## Known issues

- **Dev-mode reload loop:** during development, `npm run dev` occasionally gets into a state where every page reloads itself in a loop. It's visible in the terminal as `GET /…` followed by `✓ Compiled in 1ms`, repeated. It's intermittent and the cause isn't found yet. Stopping and restarting `npm run dev` clears it. Production (`npm run build && npm start`) has no live reload and isn't affected.
- **Remotive returns only 10 jobs:** its free API is limited to the 10 most recent listings.
- **Arabic PDFs use the print view:** the server-side PDF library can't lay out right-to-left text correctly, so Arabic letters and resumes are printed to PDF from the browser instead. Word export works directly.

## Adding a source

1. Create `src/lib/sources/<name>.ts` exporting a `JobSource` (see `types.ts`). Implement `fetchJobs(query, ctx)`, fetch only through `ctx.getJson(url, { ttlMs })`, and return `NormalizedJob`s with plain-text descriptions (`htmlToText`). Set `remoteHint` / `visaHint` when the source says so explicitly.
2. If it needs an API key, add the key to `src/lib/env.ts` and `.env.example`, and return a reason from `disabledReason()` when the key is missing. The source is then skipped and shown as disabled.
3. Register it in `ALL_SOURCES` in `src/lib/sources/registry.ts`.
4. Add a test with a synthetic fixture in `tests/sources/`; `tests/helpers.ts` has a fake context.

Read the source's terms first. Avoid sites whose terms forbid scraping, and link back to the original listing (`url`) when the terms ask for it.

## Editing prompts

Each file in `prompts/` has a `<!-- system -->` section followed by a `<!-- user -->` section. `{{variables}}` are filled in at call time, and a missing variable throws an error. Files are read on every call, so edits apply without a restart.

## Token usage and cost

Every AI call is still logged in the `ClaudeUsage` table with its token counts and estimated cost (Gemini and Ollama calls cost $0). There is no Usage page. Prices are in `src/lib/claude/pricing.ts`; update them if Anthropic's pricing changes.
