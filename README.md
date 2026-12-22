# Prowider: lead generation and distribution

Next.js (App Router), PostgreSQL, `pg`.

## Run locally
1. `npm install`
2. Copy `.env.example` to `.env` and fill it in
3. `npm run db:setup` (creates tables, seeds 3 services and 8 providers; safe to re-run)
4. `npm run dev`

## Deploy
Create a PostgreSQL database (for example Neon, use the pooled URL). Run `db:setup` against it once.
Import the GitHub repo into Vercel and add `DATABASE_URL`, `WEBHOOK_SECRET`, `ADMIN_KEY`.

## API
| Route | Auth | Purpose |
|---|---|---|
| POST /api/leads | public | `{name,mobile,city,serviceId,description}`; 201, 400, 409 |
| GET /api/dashboard | public (testing) | providers with their leads |
| POST /api/subscribe | x-admin-key | `{providerId}`, creates a pending payment |
| POST /api/webhook/payment-success | x-signature | `{eventId,paymentId,status:"success"\|"failed"}` |
| GET, POST /api/admin | x-admin-key | pending items, history, retries, simulations |

## Database design
`services`, `providers`, `allocation_rules` (mandatory or rotation), `rotation` (last pick per service),
`leads` (unique mobile + service), `assignments` (primary key lead + provider), `notifications`,
`payments`, `webhook_events` (unique event id), `payment_history`.
Usage is derived from assignments (view `provider_usage`), so there is no counter to drift.

## Distribution and concurrency
- The lead, its 3 assignments and the rotation pointer are written in one transaction.
- A PostgreSQL advisory transaction lock serialises allocation, so two requests cannot take the same last slot.
  It works across serverless instances. Trade-off: allocation is one at a time, which is fine at this scale.
- Duplicate enquiries are blocked by a unique constraint.
- If a mandatory provider is inactive or full, or the pool is too small, the lead stays `pending` with a reason.

## Webhook security
HMAC-SHA256 of the raw body with a shared secret, compared in constant time. Event ids are stored
under a primary key, and only a `pending` payment can change, so quota is reset once per payment.
Both success and failed callbacks arrive at the same route.

## Assumptions
- Months follow the database time zone (UTC on most hosts). A successful payment restarts the quota count.
- Email is simulated. Failed notifications are kept and can be retried without new assignments.
- There is no provider login, so `/api/subscribe` requires the admin key.
