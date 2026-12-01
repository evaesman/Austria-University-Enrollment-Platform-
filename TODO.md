# TODO

Open items with a `// TODO(mvp):` marker in code. Each has a reason.

| Where | What | Why it's open |
| --- | --- | --- |
| `src/components/app/section-placeholder.tsx` | Interim screens for sections not built yet (documents, applications, requests, chat, billing, choice; office cases, chat, exceptions, analytics, admin). | Built milestone by milestone (M3–M8). Removed as each section lands. |
| `src/app/[locale]/(public)/page.tsx` | Interim home page; public pages P2–P8 and legal pages. | M7. |
| `src/app/[locale]/app/profile` | Telegram connect, data export (JSON + files ZIP) and account deletion in account settings. | Export needs the document vault (M3); Telegram needs the notification work (M5). |
| `tests/e2e/01-onboarding.spec.ts` | Add the quiz step at the start of e2e test 1. | The quiz is part of the public site (M7). |
| `src/lib/rate-limit.ts` | Move rate limiting to Postgres or Redis. | In-memory limits are per instance; fine for a single-instance MVP. |
