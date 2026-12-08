# MathMantra

A mobile-first coaching platform for government-exam preparation.

## Current status

Phase 0 foundation is in progress. The current commit contains the React/TypeScript/Vite starter, responsive foundation screen, Supabase client bootstrap, architecture notes and free-tier constraints. Authentication, database migrations, seed data and product workflows are not yet implemented.

## Stack

- React + TypeScript + Vite + Tailwind CSS
- Supabase Postgres, Auth, Storage, Row Level Security and database functions
- Cloudflare Pages for static frontend hosting
- YouTube privacy-enhanced embeds for recorded lessons and live classes

## Local development

Requirements: Node.js 22+, npm, and Docker (for local Supabase).

1. Copy .env.example to .env.local and add the local Supabase URL and anon key when Supabase is configured.
2. Run npm install.
3. Run npm run dev.
4. Run npm run typecheck, npm run lint, npm test and npm run build.

Local Supabase migrations and seed data will be added in the database foundation phase. Do not connect a production Supabase project until RLS policies and security tests are complete.

## Security

The browser must only use the publishable/anon key. Never commit a service-role key, JWT secret, database password or other secret. Authorization is enforced by database RLS and trusted database functions.

See docs/architecture.md, docs/free-tier-limits.md and docs/adr/.
