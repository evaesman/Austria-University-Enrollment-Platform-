# Study Austria: enrollment platform (MVP)

Guidance and document preparation for (A) degree applicants from Russia and Ukraine to Austrian public universities and (B) Erasmus+ students at Austrian universities. Guidance only: students submit and sign everything themselves.

> Work in progress. Built milestone by milestone, see [PLAN.md](PLAN.md). The full README (architecture, provider switching, pre-launch checklist) is completed in M9.

## Quick start

```bash
cp .env.example .env            # then set AUTH_SECRET (openssl rand -base64 32)
docker compose up -d            # postgres 16, minio, mailpit
pnpm install
pnpm db:migrate && pnpm db:seed # prints the seed logins
pnpm dev                        # http://localhost:3000
```

Mailpit (all local email): http://localhost:8025

**AI document check.** Without `ANTHROPIC_API_KEY` a deterministic mock runs: it reads the `[DEV SAMPLE]` PDFs from the seed and tests, and sends anything else to a person. With a key, Claude checks PDFs, JPGs and PNGs; passports and ID cards are never sent to the AI and are always checked by a person (see DECISIONS D-020). e2e tests always use the mock (`AI_PROVIDER=mock`).

**Chat with agent.** Live over Server-Sent Events fed by Postgres `LISTEN/NOTIFY` (no extra services; polling fallback). A senior agent picks who answers per case (Human, AI-assisted drafts, AI autonomous) on the case's Chat tab; the global flag `chat.ai_autoreply` forces AI autonomous everywhere. Without an API key the mock assistant answers "What's my next step?" and "When is my deadline?" from the case and hands everything else to a person. Questions about refusals, appeals, legal status, criminal records, sanctions or banking always go to a person, with links to ÖH, OeAD and the migration portal (DECISIONS D-027 to D-032).

**Forms, requests, reminders (M5).** Forms are pre-filled from the profile, the case and approved document readings, with a proof-of-funds calculator for the residence permit; the student sends a form for review, the agent approves or returns it, the student submits it on the official site and taps "I've submitted it", which moves the case stage. Requests cover document checks, call booking (free slots of the assigned agent), translations and more; refunds go to a senior agent. Deadline reminders go out 14, 7, 3 and 1 days before each internal target date by email, or Telegram when connected.

**Payments (M6).** Packages are paid in two parts: Part 1 at the start, Part 2 when the case reaches Admitted (Track A) or Nominated (Track B). With `STRIPE_SECRET_KEY` (test mode) and `STRIPE_WEBHOOK_SECRET` set, students pay with Stripe Checkout and `/api/webhooks/stripe` confirms the payment (locally: `stripe listen --forward-to localhost:3000/api/webhooks/stripe`). Without a key a mock provider marks payments as paid instantly (shown as "test mode"). Every payment gets an Austrian-style invoice PDF; refunds get a credit note. Company data on invoices are placeholders in `src/lib/company.ts` (or `COMPANY_*` env vars). Upgrades pay the price difference. Refunds are recorded by a senior agent on the case's Payments tab.

**Office (M8).** The case queue sorts by risk score (days to the next deadline minus open blocking items), with filters in the URL, saved views and bulk assign for senior agents. Agents mark a case as an exception with a reason; senior agents resolve it or return it to the normal flow on `/office/exceptions`, which also lists chats waiting for a person. `/office/analytics` (admins) shows the funnel, the weekly AI share against the 80% target, human minutes per case, return reasons, time per stage and revenue per track, with a CSV export. `/office/admin` covers staff (invite, roles, deactivate), package prices, feature flags, agent hours and call slots, and the configuration values with their sources. All admin changes are audited (DECISIONS D-046 to D-054).

**Public site (M7).** Home, program finder (`/programs`: filters in the URL, detail drawer, save to shortlist, which goes through sign-in for visitors), orientation quiz (`/quiz`, 11 questions, rule-based field scores; with the `ai.program_ranking` flag the AI adds one sentence per matched program), free checklist (`/free-checklist`: the real rules engine in preview mode, PDF download, email with consent; nothing stored), guides and FAQ (`/guides`, six draft outlines in four languages), stories (`/stories`, approved and consented only), call booking (`/book`: times in the visitor's time zone, confirmation email with an `.ics` file, a secret link to reschedule or cancel; agents see calls on `/office/calls`), and draft imprint, privacy and terms pages (`src/content/legal-*.ts`, to be checked by a lawyer). Students pick their target on `/app/choice` (quiz results, shortlist, compare up to three, set as target with a preview of the checklist change; Erasmus partners of their home university for Track B). Cookies: essential only until the visitor opts in to analytics (DECISIONS D-055 to D-061).

Seed analytics: 12 weeks of generated history labelled `[DEV SAMPLE]`, so the charts have data in development; the analytics page says so while it exists.

> **Before launch:** payment methods for students from Russia need a legal check (sanctions). The app has no workaround for this and must not get one.

**Jobs.** `/api/cron/{reminders,rules-review,retention}` with `Authorization: Bearer $CRON_SECRET`. Locally run `pnpm jobs:dev` next to `pnpm dev`.

**Telegram.** Set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` and `TELEGRAM_WEBHOOK_SECRET`, then register `https://<host>/api/webhooks/telegram` with `setWebhook` and that secret. Without a token Telegram is hidden; `TELEGRAM_DEV=1` gives a local stand-in (messages in the server log, linking with a button).

Seed payments: Ivan has Part 1 due; Olga, Oksana and Lena have paid Part 1 (mock, with invoices).

Seed documents: Ivan's passport (waiting for review), Oksana's passport (approved) and her school certificate with a deliberate name mismatch.

## Seed logins (password `Demo1234!demo`)

| Role | Email |
| --- | --- |
| Admin | admin@demo.local |
| Rules owner | rules@demo.local |
| Senior agent | senior@demo.local |
| Agent | agent.anna@demo.local, agent.max@demo.local |
| Student, RU bachelor's | ivan.ru.bachelor@demo.local |
| Student, RU master's | olga.ru.master@demo.local |
| Student, UA displaced bachelor's | oksana.ua.displaced@demo.local |
| Student, Erasmus at Uni Wien | lena.erasmus@demo.local |

## Scripts

`pnpm dev` · `pnpm db:migrate` · `pnpm db:seed` · `pnpm test` · `pnpm test:e2e` · `pnpm jobs:dev` · `pnpm lint` · `pnpm typecheck`

## Hosting

Designed for EU-region hosting (database, storage, email). The only data leaving the EU is calls to the AI provider, listed on the privacy page.
