# DeployLab staging environment

This setup keeps `https://deploylab.live` on the existing Coming Soon experience and serves the full application only at `https://staging.deploylab.live`.

## Architecture

- Frontend: Vercel Preview deployment from the Git branch `staging`.
- Backend: a separate Render service using `render.staging.yaml`.
- Database/auth: a separate Supabase project for staging. Do not reuse production Supabase credentials or database.
- Payments: Razorpay Test Mode keys and a separate staging webhook secret. Never use live Razorpay keys for staging.
- Email: use a test sender / restricted staging email configuration. Do not send real customer receipts from staging.

## 1. Vercel frontend

Import the GitHub repository `gajulatechi27/devops-deployment-explorer` into Vercel if it is not already connected.

Project settings:
- Framework preset: Vite
- Root directory: repository root
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`
- Production branch: `main`
- Keep production domain assignment on `main`; do not assign `deploylab.live` to Preview.

Configure Preview environment variables scoped specifically to branch `staging`:
- `VITE_SUPABASE_URL`: staging Supabase project URL
- `VITE_SUPABASE_ANON_KEY`: staging Supabase anon/publishable key
- `VITE_API_URL`: staging Render API URL (for example `https://deploylab-api-staging.onrender.com` after Render creates it)
- `VITE_ACCESS_LIFETIME_CUTOFF`: normally `2027-01-01T06:30:00.000Z`; change only temporarily to a past ISO timestamp to test the 12-month offer path, then restore the real cutoff and redeploy

Add `staging.deploylab.live` to the Vercel project and assign it to the Preview environment with Git branch `staging`. Do not attach it to Production or change the existing `deploylab.live` domain. Vercel's dashboard will show the exact DNS record target; add that record at the current DNS provider and verify it there. Do not guess or replace existing apex/www records.

Enable Vercel Deployment Protection or an equivalent access restriction for staging if available. Do not put passwords or private keys in `VITE_*` variables; Vite exposes those values to browsers.

## 2. Supabase staging project

Create a new Supabase project dedicated to staging. In its SQL Editor, run:
1. `supabase/schema.sql` for a brand-new project.

Do not run the production migration against the production project as part of staging setup. The migration `supabase/migrations/202612260001_time_limited_access.sql` is for upgrading an existing database to the new access model; use it only if the staging database already has the previous commerce schema.

Configure Supabase Auth redirect URLs for:
- `https://staging.deploylab.live/**`
- the Vercel staging preview URL pattern used by your project, if preview sign-in testing is needed.

Use only the staging project's URL and anon key in Vercel Preview variables.

## 3. Render staging API

Create a separate Render web service from this repository using the blueprint file `render.staging.yaml` (or create a web service manually with root directory `server`, build command `npm install --include=dev && npm run build`, start command `npm start`, health check `/health`).

Set these service variables using staging-only values:
- `SUPABASE_URL`: staging Supabase URL
- `SUPABASE_SERVICE_ROLE_KEY`: staging Supabase service-role key (server only)
- `RAZORPAY_KEY_ID`: Razorpay Test Mode key ID
- `RAZORPAY_KEY_SECRET`: matching Razorpay Test Mode secret
- `RAZORPAY_WEBHOOK_SECRET`: a new staging webhook secret
- `FRONTEND_URL`: `https://staging.deploylab.live`
- `PRODUCT_AMOUNT_PAISE`: `49900`
- `PRODUCT_CURRENCY`: `INR`
- `ACCESS_LIFETIME_CUTOFF`: normally `2027-01-01T06:30:00.000Z`; use the same temporary past timestamp as the frontend only when testing the 12-month path, then restore the real cutoff and redeploy
- `EMAIL_FROM`, `EMAIL_REPLY_TO`, `OWNER_NOTIFICATION_EMAIL`: staging-safe email settings.

Configure the Razorpay Test Mode webhook to point to:
`https://<staging-render-service-host>/api/webhooks/razorpay`
Subscribe to the required captured-payment event. Keep this webhook separate from the live Razorpay webhook.

## 4. Safe validation checklist

1. Confirm `https://deploylab.live` still displays the Coming Soon page.
2. Confirm `https://staging.deploylab.live/health` returns `{"status":"ok","service":"deploylab-api"}`.
3. Confirm staging frontend loads the full application, not Coming Soon.
4. Test email signup, confirmation, login, logout and password reset using test accounts.
5. Test Google OAuth only after adding the staging callback URL to the OAuth provider and Supabase Auth configuration.
6. Confirm free demo access without payment.
7. Use Razorpay Test Mode only. Verify an order, captured-payment webhook, signature verification, duplicate webhook handling and receipt delivery. To test both offer paths before the real cutoff, temporarily set both staging cutoff variables to a past timestamp to test the 12-month pass; restore both to `2027-01-01T06:30:00.000Z` and redeploy to test lifetime. Never set these overrides in Production.
8. Confirm the access API returns the correct access type and expiry. Test expiry using a staging-only test row or controlled test clock; do not alter production entitlements.
9. Confirm the Terms & Conditions and Refund Policy show the one-time payment and no-auto-renewal policy.
10. Confirm browser network requests use only the staging Supabase and staging API hostnames.

## 5. Important isolation rules

- Never connect staging to the production Supabase project.
- Never configure live Razorpay credentials or the production webhook on staging.
- Never copy production customer data into staging.
- Never attach `deploylab.live` or `www.deploylab.live` to the Vercel Preview environment.
- Keep `main` as the Vercel Production branch. Only the `staging` branch should update this staging deployment.
- Do not run real customer payments while validating staging.

## Manual account actions still required

Repository configuration alone cannot create Vercel/Render projects, create a Supabase project, set DNS records, or enter private API keys. Complete the dashboard steps above using the exact values generated by those services. Once the staging service URLs and public frontend variables are configured, deploy the `staging` branch and run the checklist.
