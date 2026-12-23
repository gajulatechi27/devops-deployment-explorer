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
