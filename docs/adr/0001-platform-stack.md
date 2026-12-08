# ADR 0001: Platform stack

- Status: accepted for the free demo; production capacity remains unverified.
- Date: 2026-12-08

## Context
The owner requires a zero-cost, no-card first deliverable, mobile-first, with a migration path to paid hosting. Videos must be hosted by YouTube, not by application servers.

## Decision
Use React + TypeScript + Vite + Tailwind on Cloudflare Pages, with Supabase Postgres/Auth/Storage/RLS and trusted PostgreSQL functions. Use YouTube privacy-enhanced embeds after validating the video ID.

## Consequences
- The stack is reproducible and has a local Supabase development path.
- Supabase Free is constrained (500 MB database, 1 GB storage, shared 500 MB RAM, 200 peak Realtime connections, inactivity pausing and no automatic backups).
- 500 simultaneous students cannot be promised on this free tier. Realtime is not used as a blanket solution for high-concurrency exams.
- Account-specific no-card signup remains an owner-side verification gate.
