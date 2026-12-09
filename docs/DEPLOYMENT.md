# Deployment

## 1. Database (Postgres / Supabase)

1. Create a Postgres database (Supabase project or any managed Postgres).
2. Set `DATABASE_URL` (Supabase: use the connection-pooler string for the app and the direct string for migrations).
3. Change `provider = "sqlite"` to `provider = "postgresql"` in `prisma/schema.prisma`.
4. Run `npx prisma migrate deploy` (or `npx prisma db push` for a first deployment), then `npm run db:seed`.
5. Optional defense-in-depth: apply `prisma/rls.sql` and have the app call `SET app.organization_id` per request if you use a Supabase client directly. The Next.js app already scopes every query by organization.

## 2. Environment

Copy `.env.example` to your host's secret store and fill in what you actually use. Unconfigured providers stay visibly disconnected — do not set placeholder keys.

Required in production:

- `DATABASE_URL`
- `APP_URL` (https origin)
- `CREDENTIALS_KEY` (32+ random bytes, base64) — losing it invalidates stored provider credentials
- `AUTH_SECRET` (long random string)
- `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` if using card billing

## 3. Storage

Generated PDF reports are written to `storage/reports` relative to the process CWD. On ephemeral hosts (Vercel, containers), mount a persistent volume at that path or swap `src/lib/reports/generate.ts` to an object-storage upload. Downloads are guarded against path traversal.

## 4. Webhooks

- Stripe → `POST https://<APP_URL>/api/webhooks/stripe` with events `checkout.session.completed`, `invoice.paid`, `customer.subscription.deleted`. Signature verification is mandatory; missing `STRIPE_WEBHOOK_SECRET` rejects all events.
- M-Pesa → `POST https://<APP_URL>/api/webhooks/mpesa` (set `MPESA_CALLBACK_URL`). Set `MPESA_ENV=production` to target `api.safaricom.co.ke` (sandbox by default); `MPESA_TRANSACTION_TYPE=till` switches to a Buy Goods shortcode. If the callback is delayed, the billing page verifies the STK result through `/api/billing/mpesa/status` (Daraja's STK query) before crediting.

## 5. Worker

`instrumentation.ts` starts the in-process job worker. Run exactly one app instance with the worker enabled, or move `src/lib/jobs/worker.ts` onto a dedicated process (it only needs `DATABASE_URL`). The queue uses atomic claims, so multiple workers are safe, but the in-process model assumes the host keeps a Node process alive (not serverless).

## 6. Scheduled work

Call these from your scheduler (cron) as needed:

- Rank checks: enqueue `rank_check` per tracked keyword (or POST `/api/tracked-keywords/[id]/check`).
- Campaign stats: POST `/api/campaigns/[id]/sync`, or let users sync manually.
- Backlinks: POST `/api/backlinks/sync`.

## 7. First admin

Set `ADMIN_EMAILS=you@company.com` before registering that account. Admin rights are derived only from this variable at registration; `/admin` is additionally guarded server-side by `user.isAdmin`.

## 8. Health checklist

- `npm run build` passes; `npm test` passes.
- `/api/track` returns 204 for valid site keys and rejects disallowed origins.
- Webhook endpoints reject unsigned requests with 400.
- `/seo` audits only run for verified websites.
- A campaign stays in `draft`/`creating` until the provider returns an ID, then `active`.
- Wallet balance changes only after a verified webhook; check `/billing` transactions.

## 9. Data protection

The platform stores account data (name, email), first-party traffic/analytics events and integration credentials. For Kenya's Data Protection Act (and GDPR equivalents): document lawful basis, honor deletion requests (organization cascade deletes in schema), keep the retention window of analytics events configurable, and never enable third-party fingerprinting. Tracker consent must be granted before events are attributed.

## 10. Go-live checklist (first paying customer)

Work through this in order; each step is verifiable.

1. **Host** — deploy to a host that keeps a Node process alive (not serverless). Set `APP_URL` to the HTTPS origin, plus strong `AUTH_SECRET` and 32-byte `CREDENTIALS_KEY`. Point `DATABASE_URL` at Postgres and run `prisma db push`, then `prisma/rls.sql` if using Supabase.
2. **Email** — create a Resend account, verify your sending domain, set `RESEND_API_KEY` and `EMAIL_FROM`. Register a test account on production: the verification email must arrive before you market the product. (Without it, registration works but users cannot receive links.)
3. **Stripe (test mode first)** — set `STRIPE_SECRET_KEY` (sk_test_…) and register the webhook endpoint `<APP_URL>/api/webhooks/stripe` for `checkout.session.completed` and `invoice.paid`; put the signing secret in `STRIPE_WEBHOOK_SECRET`. Buy a plan with a test card; confirm the subscription row and invoice appear only after the webhook is verified.
4. **M-Pesa (optional)** — create a Daraja app (sandbox or production) for PayBill or Buy Goods, then set `MPESA_CONSUMER_KEY/SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_ENV`, `MPESA_TRANSACTION_TYPE`, and point the callback at `<APP_URL>/api/webhooks/mpesa` with `MPESA_CALLBACK_URL`. Top up KES 10 in the sandbox with test MSISDN `254708374149`; replay the same callback twice and confirm the second is a no-op (dedupe). Also confirm the "Check payment status" query returns pending/succeeded without double-crediting the wallet.
5. **Sessions** — log in on the production domain; confirm cookies are `Secure` and `HttpOnly`, and that a suspended user is redirected to `/suspended`.
6. **Legal** — replace the bracketed placeholders in `/privacy` and `/terms` (company name, address, contacts, refund policy, jurisdiction). Have them reviewed locally; Kenya's ODPC requires a lawful basis and a working erasure path.
7. **Tracker** — open a website in the app and copy the snippet; it now uses `APP_URL`. Paste it into the site, load the page, and confirm the session appears on the dashboard with a real source.
8. **Admin** — set `ADMIN_EMAILS` to your address **before** registering that account; confirm `/admin` loads and non-admins are bounced.
9. **Money smoke test** — cancel a test subscription at period end; verify `cancelAtPeriodEnd` is set and the plan stays active until the period ends.
10. **Switch to live keys** — repeat step 3 with `sk_live_…`, re-register the webhook for the live endpoint, and make one real low-value sale, then refund it from the Stripe dashboard to confirm the refund path.
