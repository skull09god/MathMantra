# MathMantra

A mobile-first coaching platform for government-exam preparation.

## Current status

Phase 0 foundation is in progress. The repository contains a React/TypeScript/Vite starter, responsive foundation screen, Supabase browser-client bootstrap, a first identity/catalog migration, architecture and free-tier notes, a security test matrix, and GitHub Actions CI. The application is not production-ready. Authentication screens, remaining schema, complete seed data, content management and exam workflows are still being implemented.

## Stack

- React + TypeScript + Vite + Tailwind CSS
- Supabase Postgres, Auth, Storage, Row Level Security and database functions
- Cloudflare Pages for static frontend hosting
- YouTube privacy-enhanced embeds for recorded lessons and live classes

## Local development

Requirements: Node.js 22+, npm, Docker and Supabase CLI.

1. Copy .env.example to .env.local.
2. Run npm install.
3. Run npx supabase start to start local Supabase.
4. Run npx supabase db reset to apply migrations and seed data (seed data is still being built).
5. Add the local Supabase URL and anon key to .env.local.
6. Run npm run dev.
7. Run npm run typecheck, npm run lint, npm test and npm run build.

Do not connect a production Supabase project until RLS policies and security tests are complete.

## Security

The browser must only use the publishable/anon key. Never commit a service-role key, JWT secret, database password or other secret. Authorization is enforced by database RLS and trusted database functions.

See docs/architecture.md, docs/free-tier-limits.md, docs/security-test-matrix.md and docs/adr/.
