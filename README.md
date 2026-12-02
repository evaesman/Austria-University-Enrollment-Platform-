# Study Austria: enrollment platform (MVP)

Guidance and document preparation for (A) degree applicants from Russia and Ukraine to Austrian public universities and (B) Erasmus+ students at Austrian universities. Guidance only: students submit and sign everything themselves.

Built milestone by milestone (M1–M9, see [PLAN.md](PLAN.md)). Decisions are in [DECISIONS.md](DECISIONS.md), open items in [TODO.md](TODO.md). Read the **pre-launch checklist** at the end before going live.

## Quick start

Needs Node 22, pnpm and Docker.

```bash
cp .env.example .env            # then set AUTH_SECRET (openssl rand -base64 32)
docker compose up -d            # postgres 16, minio, mailpit
pnpm install
pnpm db:migrate && pnpm db:seed # prints the seed logins
pnpm dev                        # http://localhost:3000
```

Mailpit (all local email): http://localhost:8025. No API keys are needed: every outside service has a local stand-in (see "Switching providers").

## Architecture

One Next.js 15 app (App Router, server components and server actions), Postgres via Prisma, Auth.js v5 (password and magic link), next-intl (ru, uk, en, de).

| Folder | What's in it |
| --- | --- |
| `src/app/[locale]/(public)` | Public site: home, program finder, quiz, free checklist, guides, stories, booking, pricing, legal pages |
| `src/app/[locale]/app` | Student area: dashboard, checklist, documents, applications (forms), chat, requests, billing, choice, profile |
| `src/app/[locale]/office` | Staff area: case queue and case view, chat inbox, exceptions, calls, rules, analytics, admin |
| `src/app/api` | Route handlers: uploads and signed file links, SSE (`realtime`), cron jobs, Stripe and Telegram webhooks, PDFs |
| `src/server/<area>` | Business logic per area (`service.ts`) and the server actions that call it (`actions.ts`) |
| `src/providers` | Interfaces for outside services, each with a local fallback: `ai`, `payments`, `email`, `storage`, `realtime`, `telegram` |
| `src/lib` | Shared helpers: permissions, audit, semesters, rate limits, ICS, stages |
| `prisma/` | Schema, migrations, seed (`prisma/seed/catalogue.ts` holds universities, programs, partners, packages, config values) |
| `messages/*.json` | UI texts in four languages |
| `tests/unit`, `tests/e2e` | Vitest and Playwright |

How the parts fit:

- **Permissions.** One place, `src/lib/permissions.ts`: the middleware checks route prefixes by role, and every server action and route handler checks again with `requireCan()`. Every staff write is audited.
- **Rules engine.** Rules are rows (`Rule`, with conditions, what they produce, source and review date). `buildFacts(case)` reads the profile and case, `evaluateRules` is pure, and `applyRulesToCase` turns the result into checklist items and deadlines. Changes never delete an item someone touched; they mark it not applicable with a note. A rules owner edits a draft, sees the impact on live cases and publishes; affected students get a diff notification.
- **Cases.** One case per student and track, moving through stages (Track A: Documents → Applied → Admitted → Residence permit → Arrived → Closed; Track B: Documents → Nominated → Accepted by host → Learning agreement → Departed → Closed). Agents move stages; a submitted form moves it too. Part 2 of the fee falls due at Admitted (A) or Nominated (B).
- **Chat.** Postgres is the source of truth; `LISTEN/NOTIFY` pushes to the SSE endpoint, with polling as a fallback. Who answers is picked per case (`HandlerMode`).
- **Documents.** Uploaded to S3-compatible storage (MinIO locally) with server-side encryption where set, viewed through signed links that expire after 5 minutes; every staff view is logged. Passport numbers are masked; passports and ID cards are never sent to the AI.

## Switching providers and modes

| What | How |
| --- | --- |
| AI | Set `ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_MODEL`) to use Claude. Without it, or with `AI_PROVIDER=mock`, the deterministic mock runs. |
| Payments | Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` for Stripe Checkout (test mode). Without them, or with `PAYMENT_PROVIDER=mock`, the mock marks payments paid instantly. |
| Email | Set `RESEND_API_KEY` for Resend; otherwise SMTP (`SMTP_HOST`/`SMTP_PORT`, Mailpit locally). |
| Storage | `S3_*` for any S3-compatible store; leave `S3_ENDPOINT` empty for the local filesystem (`./.data/storage`). |
| Telegram | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`; without them Telegram is hidden. |
| Chat mode | Per case: a senior agent picks Human, AI-assisted (the AI drafts, the agent sends) or AI autonomous on the case's Chat tab. Globally: the feature flag `chat.ai_autoreply` in `/office/admin` forces AI autonomous everywhere. |
| Feature flags | `/office/admin` → Flags (for example `ai.program_ranking`, `analytics.cookies`). |

## Adding a university, program or Erasmus partner

There is no editor in the office for these yet. Add them to `prisma/seed/catalogue.ts`:

1. **University:** add an entry to `universities` with `key`, `name`, `city`, website and admissions URL, and its application windows in `config.nonEuWindows` (per semester code like `2027W`, with `start`, `end`, `admissionEnd`). Mark any date you haven't checked with `verify: true`; the rules owner sees it as due for review.
2. **Program:** add it to `programs` with its own `key`, the university key (`uni`), name in four languages, degree, language (`DE`, `EN` or `DE_EN`), German level (`de`), field (one of the quiz fields in `src/server/quiz/quiz.ts`) and URL.
3. **Erasmus partner:** add it to `erasmusPartners` with host name, country, places, language requirement, URL and host deadline.
4. Run `pnpm db:seed` locally. In production, insert the same rows with a migration or a one-off script (the seed wipes data).

If the new university has its own admission rules, add rules for it (below) with a condition on `universityKey`.

## Adding or changing a rule

- **In the office (normal way):** sign in as a rules owner, open `/office/rules`, create or edit a rule (conditions, what it produces: checklist item, document type, deadline relative to an anchor such as `APPLICATION_DEADLINE`), and give it a source URL and review date. Save as a draft, check the impact preview (which live cases change and how), then publish. Affected students get a notification with the change.
- **In code (for the seed):** rules live in `src/server/rules/seed-rules.ts`. Facts available to conditions are in `CaseFacts` (`src/server/rules/service.ts`); anchors per track are in `buildAnchors`. Add a unit test in `tests/unit/rules.test.ts`.
- Numbers used in rule texts (fees, funds per month, …) are configuration values in `/office/admin` → Config, each with its source and last check date.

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

Tests: `pnpm test` (unit). `pnpm test:e2e` builds nothing itself: run `pnpm build`, then `pnpm test:e2e` starts `pnpm start` with the mock AI and payments, reseeds the database and runs all end-to-end tests (about 70, 2–3 minutes). Against a running server: `E2E_BASE_URL=http://localhost:3000 pnpm test:e2e`.

## Deployment (EU region)

- Host everything in the EU: app (for example a container on Hetzner, Scaleway or AWS/GCP in Frankfurt), managed Postgres 16, S3-compatible storage with server-side encryption (`S3_SSE`), and an EU email sender. The only personal data leaving the EU is what is sent to the AI provider (never passports or ID cards), and the privacy page lists it.
- Build with `pnpm build`, run migrations with `pnpm db:deploy`, start with `pnpm start`. Do **not** run the seed in production.
- Set `APP_URL`, a strong `AUTH_SECRET` and `CRON_SECRET`, and leave `TELEGRAM_DEV` and `SHOW_DEV_SAMPLES` unset.
- Schedule the jobs (every 15 minutes is enough): `POST /api/cron/reminders`, `/api/cron/rules-review`, `/api/cron/retention` with `Authorization: Bearer $CRON_SECRET`.
- Register the Stripe webhook (`/api/webhooks/stripe`) and the Telegram webhook (`/api/webhooks/telegram`).
- Rate limits are in memory (one instance). Running several instances needs a shared store first (see TODO.md).
- Back up Postgres and the document bucket, both encrypted, in the EU.

## Pre-launch checklist

- [ ] **Legal review of the terms and of all guidance wording** (checklist items, chat answers, guides) by an Austrian lawyer: the service gives guidance, not legal advice. Remove the draft banners only after that.
- [ ] **Payment legality for students from Russia** (sanctions, card schemes, bank transfers). The app has no workaround and must not get one.
- [ ] **Verify every VERIFY value**: application windows marked `verify: true` in the catalogue, configuration values in `/office/admin` → Config, rules due for review in `/office/rules`, and the official form field lists in `src/server/forms/definitions.ts`.
- [ ] **Replace the imprint placeholders** (company name, address, register number, trade licence, VAT ID) in `src/lib/company.ts` or the `COMPANY_*` env vars, and the VAT note on invoices with the tax adviser's wording.
- [ ] **Privacy page review**: processors (hosting, email, AI provider, Stripe), retention periods, the cookie section, data subject rights.
- [ ] Guides: check each draft guide against its sources and publish it.
- [ ] Remove every `[DEV SAMPLE]` row (the production database is never seeded, so this means: don't copy dev data across).
- [ ] Stripe live keys and webhook; one real payment and refund end to end.
- [ ] Email domain (SPF, DKIM, DMARC) and the sender address.
- [ ] Malware scanning for uploads (see TODO.md).
- [ ] Set up staff accounts with strong passwords; remove the seed logins.

## Quality checks (M9)

- Accessibility: axe (WCAG 2.1 A/AA) finds no issues on the public pages, the student area (Track A and B) and the office at 375 px; no page scrolls sideways at 375 or 1280 px.
- Lighthouse, mobile: Home performance 94–96 and accessibility 100; Dashboard performance 91–93 and accessibility 100.
