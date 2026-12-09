# Awaken Traffic & SEO

Multi-tenant SaaS for traffic acquisition, technical SEO and content operations. Every number shown comes from persisted platform records — crawler output, tracker events, provider APIs, verified payments. Nothing is simulated.

## Honesty guarantees

- A disconnected provider never appears connected: credentials are validated against the real API before an account is stored as `connected`.
- A campaign is only `active` after the provider confirms creation; drafts and failures stay visibly non-active.
- Wallet credits and subscription activation happen only inside signature-verified webhooks (Stripe HMAC with timestamp tolerance, M-Pesa callback with deduplication).
- SEO scores are deterministic from documented rule weights and caps (`src/lib/seo/analyze.ts`). PageSpeed is only shown when measured; its weight is redistributed otherwise.
- Keyword volume/CPC/difficulty and backlink metrics come from DataForSEO and are displayed as `—` when unavailable. Rankings come from SerpApi.
- AI answers are grounded in the selected website's stored audits, tracked keywords, campaigns and traffic; features that need unconfigured keys return honest 503 errors.
- WordPress content is pushed as a **draft** only after manual approval. Nothing is published automatically.
- Purchased traffic is never described as improving Google rankings.

## Stack

- Next.js 16 (App Router, typed routes) + React 19 + Tailwind v4 (design tokens in `src/app/globals.css`)
- Prisma 6 with SQLite for local development; schema is Postgres/Supabase-compatible
- Cookie sessions (bcrypt + SHA-256 token hashes), organization-scoped tenancy, roles: owner / admin / member / client
- In-process, database-backed job queue with priority, retries, exponential backoff, dead-letter and idempotent claims (`src/lib/jobs`)
- SSRF-safe fetcher for all user-supplied URLs (`src/lib/net/ssrf.ts`): DNS resolution checks, private/reserved IP blocking, port allow-list, manual redirect re-validation, size and time limits, robots.txt compliance

## Local setup

```bash
npm install
cp .env.example .env        # defaults work for local SQLite
npm run db:push             # create schema
npm run db:seed             # seed plan definitions
npm run dev                 # http://localhost:3000
npm test                    # unit tests
npm run build               # production build
```

Register a user at `/register`; an owner account, free-plan subscription and zero-balance wallet are created automatically.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | `file:./dev.db` locally, or a Postgres URL in production |
| `APP_URL` | Public origin used for tracker snippets, webhooks and OAuth callbacks |
| `AUTH_SECRET` | Reserved for signing tasks; set to a long random value |
| `CREDENTIALS_KEY` | AES-256-GCM key for encrypting provider credentials and WordPress application passwords |
| `ADMIN_EMAILS` | Comma-separated emails granted the platform admin console at registration |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | AI assistant and content generation |
| `PAGESPEED_API_KEY` | Optional Core Web Vitals measurement |
| `GOOGLE_ADS_DEVELOPER_TOKEN`, `GOOGLE_OAUTH_CLIENT_ID/SECRET` | Google Ads adapter and Search Console OAuth |
| `META_APP_ID/SECRET`, `TIKTOK_APP_ID/SECRET` | Meta and TikTok Ads adapters |
| `DATAFORSEO_LOGIN/PASSWORD` | Keyword research and backlink data |
| `SERPAPI_KEY` | Rank tracking |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Card subscriptions and wallet top-ups |
| `MPESA_CONSUMER_KEY/SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_CALLBACK_URL`, `MPESA_ENV`, `MPESA_TRANSACTION_TYPE` | M-Pesa STK push (sandbox by default; `MPESA_ENV=production` targets Daraja live, `paybill`/`till`) |

Any provider without credentials is shown as disconnected/not configured in the UI, and its API endpoints return explicit 503 errors.

## Project layout

```
src/app/(app)          authenticated UI (dashboard, campaigns, seo, keywords, ai, content, …)
src/app/api            REST endpoints, billing webhooks, tracker ingestion
src/lib/auth.ts        session + organization context, role helpers
src/lib/providers      Google Ads, Meta, TikTok, email, social, referral adapters
src/lib/seo            crawler, deterministic analyzer, audit runner
src/lib/organic        API-free organic planning: sitemap generation, internal links, content briefs, social drafts, referral links
src/lib/jobs           queue, worker and job handlers (registered in instrumentation)
src/lib/billing        Stripe and M-Pesa clients plus webhook processing
src/components         UI components grouped by feature
prisma/schema.prisma   data model; prisma/rls.sql adds Supabase row-level security
tests                  Vitest unit tests (SEO scoring, organic planning, UTM, phone normalization)
```

## Background jobs

Job types: `crawl_audit`, `campaign_sync`, `rank_check`, `pagespeed`, `report_generate`, `backlink_sync`, `email_send`. A worker started from `instrumentation.ts` polls the `Job` table, claims work atomically, retries with backoff and parks exhausted jobs in `dead` status. Admins can retry failed jobs from `/admin`.

## Payments

- Stripe: subscription checkout and one-off wallet top-ups. Webhooks require `STRIPE_WEBHOOK_SECRET` and are verified with HMAC-SHA256 and a 5-minute timestamp window; duplicate events are ignored via `PaymentWebhook`.
- M-Pesa: Daraja STK push; the wallet is credited only when Safaricom's callback reports `ResultCode 0`, with callback deduplication.
- Invoices are created from verified provider data only.

## Security notes

- All tenant queries filter by the active organization from the session; membership changes require owner/admin roles.
- Provider credentials and WordPress application passwords are encrypted at rest; administrator passwords are never stored.
- The crawler refuses localhost, private ranges, link-local and cloud-metadata addresses, re-validating every redirect hop.
- Tracker respects consent: no fingerprinting is used, and conversion dedupe uses first-party event IDs.
- See `docs/DEPLOYMENT.md` for production hardening.
