# Architecture

## Product scope
Student, teacher and administrator workspaces for government-exam preparation: course catalogues, YouTube-hosted recorded/live lessons, private PDF notes, question bank, bulk import, mock tests, server-authoritative grading, results, announcements and admin monitoring.

## Runtime
- React + TypeScript + Vite SPA on Cloudflare Pages.
- Supabase Auth for identity; Postgres as source of truth.
- RLS on every application table and private Storage bucket.
- PostgreSQL RPCs for trusted operations: role changes, test start, answer saving, submit/grading, import commit and analytics where needed.
- Supabase Storage private buckets for PDFs and question images.
- YouTube privacy-enhanced embeds using only validated 11-character video IDs.

## Trust boundaries
The browser is untrusted. It may request operations but cannot decide roles, attempt expiry, marks, grades, ranks or import validity. Database functions must use a fixed search_path, explicit grants, and carefully reviewed RLS policies.

Marks use integer hundredths (centi-marks), not floating-point values. Test submission must be idempotent and protected against concurrent starts/submissions.

## Performance assumptions
Lists are paginated. Avoid selecting all columns from large tables. Use indexes matching foreign keys and common filters. Lazy-load spreadsheet parsing, KaTeX and charting. Avoid Realtime for ordinary page data; the Free plan's current Realtime concurrent connection limit is 200 and is not suitable as the transport for 500 simultaneous test-takers.

## Local reproducibility
Migrations and seed data live in supabase/. A clean checkout must be installable and testable from the README without manually editing a live database.
