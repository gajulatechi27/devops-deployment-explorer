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
