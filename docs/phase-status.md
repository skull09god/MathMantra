# Delivery status

A feature is marked complete only when the relevant implementation and automated checks pass. The database integration workflow is being used to validate migrations, seed data, RLS and test RPCs on a clean local Supabase stack.

## Phase 0 — foundation

- [x] Repository and main branch established.
- [x] React + TypeScript + Vite starter and responsive application shell.
- [x] Tailwind/PostCSS configuration.
- [x] Supabase browser client uses only public VITE_ environment variables.
- [x] Architecture, free-tier constraints and local setup documented.
- [x] CI typecheck, lint, unit tests, production build and high/critical dependency audit gate.
- [x] Supabase CLI migration validation added to CI.
- [ ] Commit a reproducible npm lockfile (could not be generated without registry access in this build environment).
- [x] Complete clean-stack seed and integration CI run (all migrations, demo seeding and backend checks passed).

## Phase 1 — authentication, roles and catalog

- [x] Signup, login, logout, password reset and profile bootstrap.
- [x] Database-backed student, teacher and admin roles.
- [x] Admin-only role changes through an audited database function.
- [x] Course catalog, course creation, publish/unpublish and student enrollment.
- [x] RLS policies for profiles, courses, subjects, topics and enrollments.
- [x] Role-aware student, teacher and admin course workspace.
- [x] Subject and topic authoring UI.
- [x] RLS negative tests run in CI for profile privacy, role escalation, answer-key isolation, enrollment privacy and draft-course visibility.

## Phase 2 — learning content

- [x] Database schema for YouTube lessons, live sessions and private PDF resources.
- [x] Private Storage buckets and enrollment/ownership policies.
- [x] Local demo lesson, live-session statuses and PDF note fixtures.
- [x] Student course-content viewer and teacher content-authoring UI for YouTube lessons, live sessions, PDF notes and announcements.
- [x] Client-side PDF signature/size validation and private signed-download flow.
- [ ] Server-side upload validation and upload UI tests.

## Phase 3 — question bank

- [x] Question, option, answer-key and import-batch schema.
- [x] Server-side protection of answer keys from student queries.
- [x] Publish-time question validation and protection against editing questions used by published/active tests.
- [x] Local demo seed for 200 questions across eight topics.
- [x] Teacher manual question authoring with options, answer keys, explanations and scoring.
- [x] Test builder with question selection, sections and publish/unpublish.
- [x] CSV question import with strict validation, 500-row cap and a transactional database RPC.
- [ ] Question edit/delete UI, XLSX import, preview screen and import undo workflow.

## Phase 4 — test engine

- [x] Test, section, question assignment, attempt and answer schema.
- [x] Server-authoritative start/resume, autosave, submit, grading, answer review and ranking RPCs.
- [x] Student timed test runner with question navigation, review flags, autosave and results.
- [x] Local demo seed for two published tests.
- [x] Teacher test builder with selected-question assignment in a single configurable section.
- [x] Teacher course-level results list for the latest 100 submitted attempts.
- [ ] Browser end-to-end tests and concurrent load tests.

## Phase 5 — administration and delivery

- [x] Admin role-management UI.
- [x] Announcements and activity-log schema.
- [x] Role changes recorded in the activity log.
- [x] Admin metrics dashboard and recent activity/audit viewer.
- [x] Activity events for course, enrollment, question, test, lesson, live-session, resource and announcement changes.
- [x] Database role demotion now revokes former teacher course-write permissions.
- [ ] Full accessibility and independent security review.
- [ ] 100/200/300/500-user performance testing.
- [x] Cloudflare Pages SPA fallback, baseline security headers and manual deployment workflow/runbook.
- [ ] Hosted Supabase/Cloudflare project configuration, production deployment and live smoke test (requires owner credentials).

## Current limitations

The current free-tier architecture is for development and a constrained demo. It is not certified for 200–500 simultaneous exam takers. Supabase/Cloudflare account provisioning and deployment are not performed until the owner supplies their own account configuration; no service-role key belongs in the frontend.
