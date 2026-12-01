# TODO

Open items with a `// TODO(mvp):` marker in code. Each has a reason.

| Where | What | Why it's open |
| --- | --- | --- |
| `src/components/app/section-placeholder.tsx` | Interim screens for sections not built yet (profile, checklist, documents, applications, requests, chat, billing, office sections). | Built milestone by milestone (M2–M8). Removed as each section lands. |
| `src/app/[locale]/(public)/page.tsx` | Interim home page. | Full home page is M7. |
| `src/lib/rate-limit.ts` | Move rate limiting to Postgres or Redis. | In-memory limits are per instance; fine for a single-instance MVP. |
