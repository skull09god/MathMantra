# MathMantra release readiness

## Included in this source package
- React + TypeScript + Vite frontend and Supabase Auth/Postgres/Storage integration.
- Student, teacher and administrator role-aware workspaces.
- Course, subject, topic, lesson, PDF resource and announcement management.
- YouTube live sessions with optional Google Meet links and YouTube recording attachment.
- Manual question creation and transactional CSV import (up to 500 rows).
- Timed tests, answer autosave, server-side negative marking, review and ranking.
- Teacher course results and administrator metrics/audit activity.
- Database role checks that revoke course write access when a teacher is demoted.

## Required before deploying this version
1. Apply all migrations, including `20261217000100_lms_completion.sql`, to the connected Supabase project.
2. Confirm Supabase Auth redirect URLs include the production Cloudflare Pages domain.
3. Confirm the `course-resources` and `question-images` private buckets and their policies exist (created by migrations).
4. Set only `VITE_SUPABASE_URL` and the public anon/publishable key in the Cloudflare Pages build environment.
5. Build and deploy the frontend through the existing Cloudflare Git integration.
6. Smoke-test student, teacher and admin accounts separately. Test CSV import rollback with one invalid row, live class join links, recording playback, test timeout, negative marking and result visibility.

## Not certified yet
- No 200–500 concurrent-user load test has been run.
- No production browser test against the owner's hosted Supabase project was possible from this package build.
- XLSX import, question editing/deletion, multi-section test authoring and detailed topic-level analytics are not implemented.
- A package lockfile could not be generated in the isolated build environment because the npm registry was unavailable. `package.json` uses exact dependency versions; generate and commit `package-lock.json` in a network-enabled environment before treating installs as fully reproducible.
