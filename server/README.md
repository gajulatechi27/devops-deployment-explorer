# DeployLab API — payment and access foundation

This service implements the trusted server side of the ₹499 one-time lifetime purchase.

## What it does
- Authenticates requests with Supabase Auth access tokens.
- Creates a Razorpay order for exactly INR 499 (49,900 paise).
- Verifies Razorpay checkout signatures and independently fetches the payment from Razorpay.
- Grants the `deploylab_all` lifetime entitlement only for a captured payment matching the expected order, user, amount and currency.
- Accepts signed Razorpay webhooks and deduplicates event delivery.

## Local setup
1. Create a Supabase project and run `supabase/schema.sql` in its SQL Editor.
2. Copy `server/.env.example` to `server/.env` and fill in project/API secrets.
3. From `server/`, run `npm install`, `npm run dev`.
4. Configure the Razorpay webhook URL as `https://YOUR_API_HOST/api/webhooks/razorpay`; subscribe to `payment.captured`. Copy the webhook signing secret into `RAZORPAY_WEBHOOK_SECRET`.
5. Keep Razorpay in Test Mode until the full checkout and webhook flow has been tested.

## Endpoints
- `GET /health`
- `GET /api/me/access` — requires `Authorization: Bearer <Supabase access token>`
- `POST /api/payments/create-order` — requires Supabase access token
- `POST /api/payments/verify` — requires Supabase access token and Razorpay checkout response
- `POST /api/webhooks/razorpay` — public endpoint; validates Razorpay webhook signature

## Security notes
- Never put the Supabase service-role key, Razorpay secret or webhook secret in frontend environment variables.
- Never grant access from a client-side success callback alone. The API verifies the signature and fetches the captured payment from Razorpay.
- The API uses a fixed server-side amount; it does not accept a price from the browser.
- Configure Supabase Auth redirect URLs and production CORS origins before launch.
- Add refund/dispute handling and operational alerting before accepting live payments at scale.


## Transactional email (Resend)
1. Run `supabase/migrations/202612240001_email_outbox.sql` in the Supabase SQL Editor after the base schema.
2. Set these server-only environment variables on Render:
   - `RESEND_API_KEY` — Resend API key with sending access for `notify.deploylab.live`.
   - `EMAIL_FROM=DeployLab <receipts@notify.deploylab.live>`
   - `EMAIL_REPLY_TO=support@deploylab.live`
   - `OWNER_NOTIFICATION_EMAIL=support@deploylab.live`
   - `EMAIL_WORKER_SECRET` — a long random secret; never expose it in the frontend.
3. Captured payments enqueue one customer receipt (when the Supabase Auth user has an email) and one owner notification. Unique `(payment_id, notification_type)` rows prevent duplicate enqueueing across checkout verification and Razorpay webhook retries.
4. The API attempts delivery immediately. To retry pending/expired work after transient failures, create a Render Cron Job using the same repository, branch, Node runtime and environment variables. Run every 5 minutes with this command:

   ```sh
   curl --fail --silent --show-error -X POST "https://deploylab-api-mh3t.onrender.com/api/internal/email-outbox/process" -H "Authorization: Bearer $EMAIL_WORKER_SECRET"
   ```

   The worker endpoint is protected by `EMAIL_WORKER_SECRET`. The outbox records attempts, provider message IDs and errors; after 10 failed attempts an item is marked `failed`. Resend idempotency keys are derived from the outbox row ID to reduce duplicate sends if a worker crashes after provider acceptance.
5. Inspect `public.email_outbox` in Supabase to see delivery status and `last_error`. The API also logs delivery failures. Do not test by creating another live payment; use an existing outbox row or a test-mode transaction.

The email worker never changes payment or entitlement state. Email delivery failure does not undo a verified payment.
