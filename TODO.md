# TODO

Open items with a `// TODO(mvp):` marker in code. Each has a reason.

| Where | What | Why it's open |
| --- | --- | --- |
| `src/components/app/section-placeholder.tsx` | Interim screens for sections not built yet (billing, choice; office exceptions, analytics, admin; case view tab payments). | Built milestone by milestone (M6–M8). Removed as each section lands. |
| `src/app/[locale]/(public)/page.tsx` | Interim home page; public pages P2–P8 and legal pages. | M7. |
| `tests/e2e/01-onboarding.spec.ts` | Add the quiz step at the start of e2e test 1. | The quiz is part of the public site (M7). |
| `src/lib/rate-limit.ts` | Move rate limiting to Postgres or Redis. | In-memory limits are per instance; fine for a single-instance MVP. |
| `src/server/documents/files.ts` (`scanFile`) | Real malware scan (e.g. ClamAV sidecar). | No scanner in the MVP; the hook is in place and rejects when it reports a problem. |
| `src/server/account/data.ts` | Add payments and invoices to the export; keep invoices for the legal retention period on purge. | Payments arrive in M6. |
| `src/app/[locale]/office/cases/page.tsx` | Saved views, sorting by risk and deadline, bulk assign, live updates. | M8 (case queue). |
| `src/components/chat/composer.tsx` | Retyping a file sent in the chat (saved in the vault as `OTHER`) into a specific document type. | Staff can ask for the right upload meanwhile; retype needs a merge rule when that type already exists. |
| `src/app/[locale]/(app,office)` | Page-level loading skeletons. `loading.tsx` was removed (D-029); add `<Suspense>` skeletons inside slow pages instead. | Navigation works without them; skeletons are polish (M9). |
| `src/server/cases/stage.ts` | Make Part 2 of the package fee due when the stage reaches the trigger stage. | Payments arrive in M6. |
| `src/server/forms/definitions.ts` | Form fields are our summary of the official forms, not the forms themselves; the field lists need a check against the current official versions before launch. | Official forms change; listed in the pre-launch checklist (M9). |
