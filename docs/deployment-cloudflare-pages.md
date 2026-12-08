# Cloudflare Pages deployment

The frontend is a static Vite application. Supabase remains the authentication, database and private-file backend.

## One-time setup

1. Create a Supabase project. Keep its database password and service-role/secret key private.
2. Install the Supabase CLI and authenticate locally:
   `npx supabase login`
3. Link this repository to the hosted project:
   `npx supabase link --project-ref YOUR_PROJECT_REF`
4. Apply the checked-in database migrations:
   `npx supabase db push`
5. In Supabase Authentication settings, set the Site URL to the eventual Cloudflare Pages URL (for example `https://mathmantra.pages.dev`) and add that URL to the allowed redirect URLs.
6. Create a Cloudflare Pages project named `mathmantra` with production branch `main`. The GitHub workflow deploys to this exact project name.

## GitHub Actions secrets

In the repository, open **Settings → Secrets and variables → Actions** and add:

| Secret | Value |
|---|---|
| `SUPABASE_URL` | Hosted Supabase project URL |
| `SUPABASE_ANON_KEY` | Hosted Supabase publishable/anon key |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token with permission to deploy to Pages |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID |

Do not add a service-role/secret key to GitHub Actions deployment secrets. The browser build receives only the Supabase URL and public anon/publishable key.

## Deploy

1. Open **Actions → Deploy Cloudflare Pages**.
2. Select **Run workflow** on `main`.
3. Wait for dependency installation, production build and Pages deployment to complete.
4. Open the deployment URL printed by Wrangler.
5. Test signup, login, password reset, course enrollment, lesson access, PDF download and a complete mock-test attempt using real hosted Supabase accounts.

The workflow is manual by design: it will not publish a build until the owner has configured the four secrets and created the Pages project.

## Important production checks

- Create a real admin account and assign the admin role only through the trusted database function; public signup must never grant privileged roles.
- Replace all local demo content and demo credentials before sharing the site.
- Confirm the production Auth redirect URLs and email provider settings.
- Review Supabase quotas, backups and database capacity before accepting students.
- Run browser end-to-end and concurrent-user load tests before claiming support for 200–500 simultaneous students. A passing local integration suite does not establish that capacity.
