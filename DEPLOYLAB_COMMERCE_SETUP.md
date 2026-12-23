# DeployLab paid-access rollout

## Product decision
- Product: DeployLab — all deployment experiences
- Price: ₹499 one-time
- Access: lifetime for the purchasing account
- Payment provider: Razorpay
- Existing application: React 18 + Vite + TypeScript

## Foundation added
- API service scaffold in `server/`
- Supabase commerce schema in `supabase/schema.sql`
- Environment variable template in `server/.env.example`
- API setup and security notes in `server/README.md`

## Required external setup (owner action)
These actions require credentials/account access and cannot be completed by committing source code:
1. Create a Supabase project; execute `supabase/schema.sql`.
2. Copy the Supabase URL and service-role key into the API host's environment.
3. Create Razorpay API keys in Test Mode; add them only to the API host's environment.
4. Deploy `server/` to Render using the repository `render.yaml` blueprint; set the environment variables there. Add the resulting API URL as the GitHub Actions secret `VITE_API_URL`.
5. Add the deployed API webhook URL in Razorpay and subscribe to `payment.captured`.

## Remaining application integration
- Build public preview/marketing page and signup/login UI.
- Add Razorpay Checkout client flow calling the API order and verify endpoints.
- Gate all paid deployment modules using the server entitlement response.
- Add customer account/purchase status UI, terms, privacy, refund and support pages.
- Test test-mode payments, duplicate webhooks, failed payments and cross-device login before live launch.

Do not re-enable GitHub Pages until the frontend and API are configured and tested.


## Customer account experience
- Signup collects full name, email, password and password confirmation.
- Email/password login remains available.
- Google sign-in uses Supabase Auth OAuth and requires Google provider credentials.
- Profile page supports editing the display name and signing out.
- Settings page contains About DeployLab and draft Terms and Conditions.

## Google sign-in setup (required before enabling it publicly)
1. In Google Cloud Console, create an OAuth 2.0 Client ID for a Web application.
2. Add the Supabase Auth callback URL shown in Authentication → Sign In / Providers → Google as an Authorized redirect URI in Google Cloud.
3. In Supabase, open Authentication → Sign In / Providers → Google, enable it, and enter the Google Client ID and Client Secret.
4. In Supabase Authentication → URL Configuration, set the Site URL to `https://deploylab.live` and add `https://deploylab.live/**` to Redirect URLs.
5. Save and test both signup and Google sign-in in a private/incognito browser.

## Existing database privilege repair
If the API logs report `permission denied for table entitlements`, run the new service-role GRANT statements at the end of `supabase/schema.sql` in Supabase SQL Editor. Do not grant SELECT to `anon`; the browser must not query commerce tables directly.

The Terms and Conditions screen currently contains an initial product draft, not legal advice. Before live sales, add a reviewed privacy policy, support contact details and a clear refund/cancellation policy.
