# Cloudflare Pages deployment

MathMantra is a static Vite frontend. Supabase provides authentication, PostgreSQL, Row Level Security and private file storage. The existing Cloudflare Git integration is the recommended deployment path; the optional manual GitHub Actions workflow is not required.

## 1. Apply database migrations

From the repository root, link the Supabase CLI to the hosted project and apply all pending migrations:

```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

This version includes `20261217000100_lms_completion.sql`. Do not deploy the new frontend until the migration has been applied successfully. Never use the database password or service-role key as a frontend variable.

## 2. Cloudflare Pages build settings

In the existing Cloudflare Pages project `mathmantra`, keep the GitHub repository connected and use:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Root directory | `/` |
| Build command | `npm run build` |
| Build output directory | `dist` |

Add these browser-safe build variables in Cloudflare Pages → Settings → Variables and Secrets:

| Variable | Value |
|---|---|
| `VITE_SUPABASE_URL` | Hosted Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable/anon key |

Do not add `SUPABASE_SERVICE_ROLE_KEY`, `SECRET_KEY`, database password or connection string to the frontend build. They must never use a `VITE_` prefix.

## 3. Supabase Auth redirects

In Supabase Authentication settings:
- Set the Site URL to the production Cloudflare Pages domain.
- Add the production domain and local development URL to allowed redirect URLs.
- Configure the email provider and password-reset redirect behavior.

## 4. Deploy through Git integration

Commit and push the updated repository to `main`. Cloudflare's existing Git integration should build and deploy automatically. Check the build log and open the resulting deployment URL.

The manual GitHub Actions workflow is optional and requires `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets. Do not configure it if using the existing Cloudflare Git integration.

## 5. Production smoke test

Use separate real accounts for each role and verify:
- Student signup/login, enrollment, course lessons, scheduled class links, recordings and private PDF access.
- Teacher course creation, publishing, question authoring, CSV import, test publication and course results.
- Admin role changes, platform metrics and audit activity.
- Test autosave, timeout submission, negative marking, answer review and ranking.
- Demoting a teacher removes their course write access.

Do not claim 200–500 concurrent-user capacity until a representative load test has passed. Supabase/Cloudflare free tiers are suitable for a constrained demo, not a capacity guarantee.
