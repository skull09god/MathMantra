# MathMantra

A mobile-first coaching platform for government-exam preparation. The application is being built in vertical slices with database-backed features, server-side authorization and automated integration checks.

## Stack

- React + TypeScript + Vite + Tailwind CSS
- Supabase Auth, PostgreSQL, Row Level Security, private Storage and trusted database functions
- Cloudflare Pages for static frontend hosting
- YouTube privacy-enhanced embeds for recorded lessons and live classes

## Local development (Windows PowerShell)

Requirements: Node.js 22+, npm, Docker Desktop and the Supabase CLI.

1. Install dependencies: `npm install`
2. Start local Supabase: `npx supabase start`
3. Apply all migrations: `npx supabase db reset`
4. Run `npx supabase status -o env` and copy the local API URL, publishable/anon key and secret/service-role key.
5. Set local seeding variables in PowerShell (use the values printed by the CLI):

   ```powershell
   $env:SUPABASE_URL = "http://127.0.0.1:54321"
   $env:SUPABASE_ANON_KEY = "<local publishable or anon key>"
   $env:SUPABASE_SERVICE_ROLE_KEY = "<local secret or service-role key>"
   npm run seed:local
   ```

6. Create .env.local with only the browser-safe values:

   ```dotenv
   VITE_SUPABASE_URL=http://127.0.0.1:54321
   VITE_SUPABASE_ANON_KEY=<local publishable or anon key>
   ```

7. Start the frontend: `npm run dev`

Never put SUPABASE_SERVICE_ROLE_KEY or SECRET_KEY in .env.local, a VITE_ variable, source control or Cloudflare Pages environment variables. The service-role key is used only by local seed/integration scripts.

## Local demo accounts

The local seed script creates these accounts:

| Role | Email | Password |
|---|---|---|
| Student | student@mathmantra.local | MathMantraDemo!2026 |
| Teacher | teacher@mathmantra.local | MathMantraDemo!2026 |
| Admin | admin@mathmantra.local | MathMantraDemo!2026 |

These credentials are for local development only. Change or replace them before any public deployment.

The seed includes an SSC CGL course, eight topics, 200 practice questions, two published tests, a YouTube lesson, live-session examples in each status, a private PDF note and a course announcement.

## New LMS completion migration

The package includes `supabase/migrations/20261217000100_lms_completion.sql`. Apply it to an existing Supabase project before deploying this frontend. It adds Google Meet/recording fields, a transactional CSV question-import RPC, and fixes a role-demotion authorization gap so a demoted teacher loses course write access. For a hosted project, apply migrations through your established Supabase CLI/CI workflow; do not place database or service-role credentials in frontend environment variables.

## CSV question format

Use the **Download CSV template** link in the teacher question bank. Required columns are `topic,question,option_a,option_b,option_c,option_d,correct`; optional columns are `difficulty,marks,negative,explanation`. Topic must match a topic title in the selected course; if topic names repeat, use the topic UUID. Imports are limited to 500 rows and committed atomically: if any row is invalid, the whole batch is rejected.

## Verification

- `npm run typecheck` — TypeScript project check
- `npm run lint` — ESLint
- `npm test` — unit tests
- `npm run build` — production build
- `npm run test:integration` — local Supabase RLS, enrollment, autosave, grading, review, ranking, transactional CSV import and role-demotion checks (requires local seed data and local Supabase environment variables)

GitHub Actions runs frontend checks, dependency audit (fails on high/critical advisories), clean Supabase migrations and seeded backend integration checks.

## Free-tier and capacity limitations

Cloudflare Pages and Supabase Free are suitable for development and a constrained demo. They do not guarantee a production service for 200–500 simultaneous exam takers. Supabase Free has shared compute, database/storage/egress quotas, a 200 peak concurrent Realtime connection limit, inactivity pausing and no automatic backups. The test engine uses ordinary authenticated RPC/HTTP requests rather than Realtime for answer saving, but 500 concurrent exam capacity still requires load testing and may exceed free-tier resources.

See [docs/architecture.md](docs/architecture.md), [docs/free-tier-limits.md](docs/free-tier-limits.md), [docs/security-test-matrix.md](docs/security-test-matrix.md), [docs/deployment-cloudflare-pages.md](docs/deployment-cloudflare-pages.md) and [docs/phase-status.md](docs/phase-status.md).

## Delivery phases

1. Foundation and CI
2. Authentication, roles and course catalog
3. Videos, live sessions and private notes
4. Question bank and bulk import
5. Test engine, grading and results
6. Admin analytics, security hardening and deployment

A feature is not considered complete until its relevant automated tests pass. The current implementation covers the foundation, authentication, role-aware course catalog, student course content, teacher content authoring, YouTube/Google Meet live classes and recordings, manual and CSV question creation, test building, the student test-taking flow, teacher course results and admin metrics/audit activity. XLSX import, richer question editing, browser end-to-end testing, concurrent load testing and production deployment remain in progress.
