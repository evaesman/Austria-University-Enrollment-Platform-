# Build plan: Austrian University Enrollment Platform (MVP)

## Stack (pinned)

Next.js 15.5 (App Router, RSC, Server Actions) · React 19 · TypeScript strict · Tailwind CSS 4 + shadcn/ui-style components (Radix primitives, written in-repo) · lucide-react · react-hook-form + zod 4 · PostgreSQL 16 + Prisma 6 · Auth.js v5 (credentials with argon2 via `@node-rs/argon2`, magic-link via email) · next-intl 4 (`/[locale]/…`, `ru` `uk` `en` `de`) · S3 (`@aws-sdk/client-s3`, MinIO locally) · Anthropic SDK · Stripe · Resend / SMTP (Mailpit) · `@react-pdf/renderer` · Vitest · Playwright 1.63 (matches the pre-installed browser).

## Folder structure

```
.
├─ docker-compose.yml          postgres 16, minio, mailpit
├─ prisma/
│  ├─ schema.prisma
│  ├─ migrations/
│  └─ seed/                    seed.ts + rules.ts + programs.ts + sample-files.ts
├─ messages/                   ru.json uk.json en.json de.json
├─ src/
│  ├─ app/
│  │  ├─ [locale]/
│  │  │  ├─ (public)/          home, programs, quiz, free-checklist, pricing, stories, guides, book, legal
│  │  │  ├─ (auth)/            sign-in, sign-up, verify, reset-password
│  │  │  ├─ app/               student area (sidebar + mobile tab bar)
│  │  │  └─ office/            back office (cases, chat, exceptions, rules, analytics, admin)
│  │  └─ api/                  auth, chat SSE, cron/[job], webhooks/stripe, files, telegram
│  ├─ components/
│  │  ├─ ui/                   Button, Card, Badge, Tabs, Dialog, Sheet, Table, Form, Toast, Progress…
│  │  └─ app/                  Stepper, FileDropzone, ChatMessage, EmptyState, StatusChip…
│  ├─ i18n/                    routing, request config, navigation helpers
│  ├─ lib/                     db, auth, permissions (can), audit, config values, rate-limit, utils
│  ├─ server/                  domain services, one folder each:
│  │  ├─ rules/                evaluateRules, facts builder, diff, apply
│  │  ├─ documents/            upload, versions, checks, consistency
│  │  ├─ chat/                 responders, guardrails, transport (SSE + polling)
│  │  ├─ forms/  payments/  deadlines/  notifications/  analytics/  ai-metrics/
│  └─ providers/               interfaces + real + local fallback implementations:
│     ├─ ai/                   AIProvider → AnthropicProvider | MockProvider
│     ├─ payments/             PaymentProvider → StripeProvider | MockPaymentProvider
│     ├─ email/                EmailProvider → ResendProvider | SmtpProvider (Mailpit)
│     ├─ storage/              StorageProvider → S3Provider (MinIO) | LocalFsProvider
│     ├─ telegram/             TelegramProvider | disabled
│     └─ realtime/             RealtimeTransport → Postgres LISTEN/NOTIFY + SSE
├─ scripts/jobs-dev.ts         runs /api/cron/* every minute
├─ tests/unit/  tests/e2e/
├─ README.md  DECISIONS.md  TODO.md  .env.example
```

## Data model

All models from section 5 of the spec, with the names kept (`cuid()` ids, `createdAt`/`updatedAt`, `deletedAt` on user content). Additions:

- **Auth.js tables**: `Account`, `Session`, `VerificationToken`, plus `PasswordResetToken`.
- **AgentProfile**: languages, working hours, typical reply time, avatar initials, `lastSeenAt` (chat header and online/away).
- **Notification**: in-app bell (userId, kind, payload, readAt).
- **ConfigValue**: section 8.3 values, each with `sourceUrl`, `validFrom`, `lastCheckedAt`, `verify` flag.
- **AnalyticsEvent**: section 15 events.
- **TelegramLinkCode**: one-time codes for the Telegram deep link.
- **SavedView**: saved filters on the case queue.
- `Message.isInternal` for staff-only notes; `Conversation.escalated` + `escalatedAt`.
- `Case.bufferDays`, `Case.stageChangedAt`; `User.lastSeenAt`, `User.deletionRequestedAt`.

Key relations: User 1–1 StudentProfile; User 1–n Case; Case 1–1 Conversation, 1–n ChecklistItem / Document / FormDraft / Deadline / RequestTicket / Referral / AiStepLog; Document 1–n DocumentVersion 1–n DocumentCheck; Case 1–1 Order 1–n Payment, Invoice.

## Architecture notes

- **Permissions**: one `can(user, action, resource)` in `src/lib/permissions.ts`, used by middleware (route prefixes by role) and inside every server action / route handler via `requireCan()`. Staff writes go through `audit()`.
- **Rules engine**: a pure `evaluateRules(facts, rules)`; `buildFacts(case)` from the DB; `diffChecklist(current, drafts)` never deletes touched items (marks them `NOT_APPLICABLE` with a note).
- **Chat**: Postgres is the source of truth. A `RealtimeTransport` uses Postgres `LISTEN/NOTIFY` to push to the SSE endpoint; the client falls back to polling every 10 s. `ChatResponder` (Human / Assisted / Autonomous) picked by `resolveMode(case, flags)`.
- **External services**: every one has an interface + local fallback picked from env, so the app runs with no keys.

## Milestones

| # | Milestone | Done when |
| --- | --- | --- |
| M1 | Repo, Docker, Prisma schema, seed, Auth.js with roles, i18n skeleton, layouts | `pnpm dev` runs; every seed user signs in and lands in the right area in all 4 languages |
| M2 | Rules engine + config values + rules office UI + checklist + profile wizard | Unit tests pass; e2e 1 and 6 pass |
| M3 | Document vault + storage + AI document check + agent review | e2e 2 passes |
| M4 | Chat with agent, SSE, notifications, responders + guardrails | e2e 4 and 5 pass |
| M5 | Forms + pre-fill + funds calculator, requests, deadlines + reminders + cron | Draft → Approved → "I've submitted it" moves the stage |
| M6 | Packages, pricing, payments + invoices, Part 2 trigger | e2e 3 passes |
| M7 | Public site P1–P8 + legal pages | All public pages work with seed data; booking `.ics` arrives in Mailpit |
| M8 | Dashboard live, case queue, exceptions, analytics, admin | Cards show real data; AI share chart renders from `AiStepLog` |
| M9 | Track B end to end, polish, a11y, Lighthouse, all e2e, README | All 8 e2e tests pass; README complete |
