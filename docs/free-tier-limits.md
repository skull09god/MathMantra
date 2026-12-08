# Free-tier limits and verification

Last checked: 2026-12-08. Values are from official provider documentation. Account-specific signup and card-verification behaviour must still be tested by the repository owner before creating hosted projects. No payment method or paid plan is part of this build.

## Cloudflare Pages Free
- 500 builds per month; one concurrent build.
- 20,000 files per site.
- 25 MiB maximum individual static asset.
- Up to 100 custom domains per project.
- Deployment retention is 30 days, with the 100 most recent deployments retained.
Source: https://developers.cloudflare.com/pages/platform/limits/

## Supabase Free
- Two active free projects per account/organization allocation.
- 500 MB database size per project.
- Shared compute: 500 MB RAM.
- 50,000 monthly active users included.
- 1 GB Storage.
- 5 GB egress and 5 GB cached egress.
- 500,000 Edge Function invocations.
- 2 million Realtime messages.
- 200 peak concurrent Realtime connections.
- Free projects can pause after one week of insufficient database activity.
- Automatic backups are not included on Free.
Sources:
- https://supabase.com/pricing
- https://supabase.com/docs/guides/platform/billing-on-supabase
- https://supabase.com/docs/guides/platform/free-project-pausing
- https://supabase.com/docs/guides/realtime/limits
- https://supabase.com/docs/guides/deployment/going-into-prod

## Engineering implications
- Do not use Supabase Realtime as the live test-answer transport for 500 simultaneous learners: documented Free concurrent connection limit is 200.
- A 500-user simultaneous exam is not guaranteed by Free. Database compute, connection pooling, write throughput, egress, storage and quotas must be load-tested.
- Keep video bytes on YouTube; do not upload videos to Supabase Storage.
- Keep PDFs/images small and monitor storage/egress.
- Supabase Free inactivity pausing and lack of automatic backups are operational risks. Document export/restore procedures.
- Never promise production readiness or 500-user capacity based only on plan quotas.

## Card requirement
Official public pricing/docs describe free tiers but do not guarantee a no-card signup path for every region/account. Verify signup manually before provisioning. Stop if a payment card or paid-plan activation is requested.
