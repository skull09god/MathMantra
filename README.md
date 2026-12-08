# MathMantra

A mobile-first coaching platform for government-exam preparation.

## Status

Phase 0 foundation is being established. The application is not yet production-ready.

## Planned stack

- React + TypeScript + Vite
- Tailwind CSS
- Supabase Postgres, Auth, Storage, Row Level Security and database functions
- Cloudflare Pages for static frontend hosting
- YouTube embeds for recorded lessons and live classes

## Requirements

- Node.js 22 LTS or newer compatible LTS release
- npm
- Docker (for the local Supabase stack)

## Local development

1. Copy `.env.example` to `.env.local` and fill in local Supabase values.
2. Install dependencies with `npm ci`.
3. Start the local Supabase stack with `npx supabase start`.
4. Apply migrations and seed data with `npx supabase db reset`.
5. Start the frontend with `npm run dev`.

See [docs/architecture.md](docs/architecture.md), [docs/free-tier-limits.md](docs/free-tier-limits.md), and [docs/adr](docs/adr/).

## Security

The browser must only use Supabase's publishable/anon key. Never commit a service-role key, JWT secret, database password, or other secret. Authorization is enforced with database RLS and trusted database functions.

## Delivery phases

1. Foundation and CI
2. Authentication, roles and course catalog
3. Videos, live sessions and private notes
4. Question bank and bulk import
5. Test engine, grading and results
6. Admin analytics, security hardening and deployment

A feature is not considered complete until its relevant automated tests pass.