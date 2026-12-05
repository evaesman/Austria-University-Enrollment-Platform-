# Hosted demo on Vercel + Neon

The demo runs on Vercel (app) with a Neon Postgres database (Frankfurt). `vercel.json` sets the build command,
the `fra1` region and three daily cron jobs.

## What the build does (`scripts/vercel-build.mjs`)
1. `prisma generate`
2. `prisma migrate deploy`, over `DATABASE_URL_UNPOOLED` when Neon provides it
3. if `DEMO_SEED=1` and the database has no users: the normal seed (demo logins, password `Demo1234!demo`)
4. `next build`

Without a database the build skips steps 2 and 3, so the first deploy works before Neon is connected.
To reset the demo data, empty the database (Neon console → Branches → Reset) and redeploy.

## Environment variables (Vercel → Settings → Environment Variables)
| Name | Value |
|---|---|
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | set by the Neon integration (Storage tab) |
| `AUTH_SECRET` | random, `openssl rand -base64 32` |
| `CRON_SECRET` | random; Vercel Cron sends it automatically |
| `DEMO_SEED` | `1` |
| `SHOW_DEV_SAMPLES` | `1` (shows the labelled sample stories/analytics) |

Defaults on Vercel without further settings: uploads are stored in Postgres (`StoredFile` table), emails are only
logged (Vercel → Logs), AI uses the mock provider, payments use the mock checkout, Telegram is hidden.
`APP_URL` falls back to the project's production domain.

## Demo limits
- Vercel caps request bodies at 4.5 MB, so uploads above that fail on the demo (S3 direct upload would lift it).
- Crons on the Hobby plan run once a day.
- The Hobby plan is for non-commercial use. Move to Pro (and real S3, Resend, Stripe keys) before real students use it.
