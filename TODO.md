# TODO

Open items with a `// TODO(mvp):` marker in code. Each has a reason.

| Where | What | Why it's open |
| --- | --- | --- |
| `src/components/app/section-placeholder.tsx` | Interim screens for sections not built yet (applications, requests, chat, billing, choice; office chat, exceptions, analytics, admin; case view tabs chat, forms, payments). | Built milestone by milestone (M4–M8). Removed as each section lands. |
| `src/app/[locale]/(public)/page.tsx` | Interim home page; public pages P2–P8 and legal pages. | M7. |
| `src/app/[locale]/app/profile` | Telegram connect in account settings. | Needs the notification work (M5). |
| `tests/e2e/01-onboarding.spec.ts` | Add the quiz step at the start of e2e test 1. | The quiz is part of the public site (M7). |
| `src/lib/rate-limit.ts` | Move rate limiting to Postgres or Redis. | In-memory limits are per instance; fine for a single-instance MVP. |
| `src/server/documents/files.ts` (`scanFile`) | Real malware scan (e.g. ClamAV sidecar). | No scanner in the MVP; the hook is in place and rejects when it reports a problem. |
| `src/server/account/data.ts` | Call `purgeDueAccountDeletions()` from the daily cron route; add chat, forms, requests and payments to the export. | Cron routes arrive in M5; those sections in M4–M6. |
| `src/app/[locale]/office/cases/page.tsx` | Saved views, sorting by risk and deadline, bulk assign, live updates. | M8 (case queue). |
| `tests/e2e/02-name-mismatch.spec.ts` | In production builds a client-side link click made right after a page refresh is sometimes ignored by the Next.js router; the test retries the click. The "still needed" upload buttons no longer navigate, which avoided it there. | Not reproducible by hand so far; revisit in M9 polish. |
