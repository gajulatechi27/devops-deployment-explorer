# DeployLab paid-access rollout

## Product decision
- Product: DeployLab — all deployment experiences
- Price: ₹499 one-time
- Launch offer: orders created from 28 December 2026 until 1 January 2027, 12:00 PM IST receive lifetime access
- After cutoff: orders created at or after 1 January 2027, 12:00 PM IST receive a 12-month access pass, starting on successful payment activation and expiring automatically
- Billing: one payment only; no recurring subscription, auto-renewal, payment mandate or second-year charge
- Existing lifetime entitlements remain lifetime and are never downgraded
- Payment provider: Razorpay
- Existing application: React 18 + Vite + TypeScript

## Access policy implementation
- The server fixes the access type when it creates a Razorpay order. A checkout opened before the cutoff retains the lifetime offer displayed for that order even if payment completes after noon.
- The 12-month term begins on successful payment verification/activation; the expiry timestamp is persisted so webhook and verification retries do not extend access.
- Expired passes stop granting access automatically. The customer may make a new one-time purchase after expiry.
- Existing Supabase projects must run `supabase/migrations/202612260001_time_limited_access.sql`; fresh projects should use the updated `supabase/schema.sql`.
- Public Terms & Conditions, Refund Policy, checkout descriptions, account status and transactional receipts must all state that the 12-month pass does not renew and causes no future charge.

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

The Terms and Conditions and Refund Policy screens describe the launch lifetime offer and the post-cutoff 12-month pass. They also state that there is no auto-renewal or future charge. These policies are product drafts, not legal advice. Before live sales, add a reviewed privacy policy, support contact details and a clear refund/cancellation policy.


## Regional pricing and social sign-in
- The public entry screen opens in email/password sign-in mode. New visitors can choose "New to DeployLab? Create a free account".
- The frontend displays ₹499 for an India locale and US$5.99 for other detected locales. The API independently creates a fixed INR 49,900-paise or USD 599-cent Razorpay order; it does not trust a browser-supplied amount.
- Set `PRODUCT_AMOUNT_USD_CENTS=599` in Render if you want to override the default. USD checkout requires the Razorpay account to be eligible for and configured to accept international payments. Test this in Razorpay Test Mode before enabling production payments.
- Google sign-in uses Supabase Auth OAuth. In Supabase Authentication → Sign In / Providers, enable Google and enter its client credentials. Add the deployed DeployLab origin and Supabase callback URL to Google Cloud OAuth. Also add the deployed origin to Supabase Auth URL Configuration → Redirect URLs.
- Regional display detection currently uses the browser's locale region. If a visitor's browser locale does not match their country, the displayed checkout currency may not match their location; consider adding an explicit country selector or server-side geolocation before a broad international launch.


## Password recovery and Google-user password setup
- Login screen includes a Forgot password action. It calls Supabase `resetPasswordForEmail` and redirects to the deployed site.
- Supabase sends a recovery email; the recovery link must open the deployed DeployLab origin and trigger the PASSWORD_RECOVERY event.
- In Profile → Account security, signed-in users can set or change an email/password credential. This also lets Google OAuth users add a separate DeployLab password while retaining Google sign-in.
- In Supabase Authentication → URL Configuration, make sure the deployed site origin is listed in Redirect URLs (for example `https://deploylab.live/**`). Configure the email template for password recovery and verify its link redirects to the site.
- Test with a dedicated account: request reset, open the email link, set a new password, then sign in using email/password. Also test setting a password from Profile while signed in through Google.


## Public legal and support information
- The public About, Terms & Conditions and Privacy Policy content is maintained in `src/CommerceGate.tsx` (unauthenticated landing-page dialogs) and `src/App.tsx` (signed-in Settings page).
- Public operator details currently published: Gajula Pavan Kumar, individual operator, Hyderabad, India.
- Public contact email: support@deploylab.live.
- Support address: support@deploylab.live. The address is now displayed across the product's public contact and legal pages. Mailbox delivery/forwarding still needs to be provisioned and tested before relying on it for customer support.
- The Terms state that purchases are final after successful access activation, while preserving mandatory statutory rights and remedies. Do not remove this exception or represent a blanket no-refund clause as overriding Indian consumer law.
- The Privacy Policy describes current Supabase Auth/database, Razorpay, Google OAuth, Google Analytics, Google AdSense and hosting/security provider usage. Revisit it whenever providers, analytics, advertising, data flows or retention practices change.
- Before launch, have an India-qualified lawyer review the Terms, privacy notice, refund language, consumer grievance process and applicability of the DPDP Act/Rules and Consumer Protection (E-Commerce) Rules to the actual operating model.
- Supabase owner configuration still required: in Authentication → URL Configuration, set the production Site URL to `https://deploylab.live` and allow `https://deploylab.live/**` (and the exact local development callback only if needed). Test signup confirmation, Google OAuth and password recovery on the production domain.
