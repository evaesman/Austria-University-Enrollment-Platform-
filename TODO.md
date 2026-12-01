# TODO

Open items with a `// TODO(mvp):` marker in code. Each has a reason.

| Where | What | Why it's open |
| --- | --- | --- |
| `src/components/app/section-placeholder.tsx` | Interim screens for sections not built yet (choice; office exceptions, analytics, admin). | Built milestone by milestone (M6–M8). Removed as each section lands. |
| `src/app/[locale]/(public)/page.tsx` | Interim home page; public pages P2–P8 and legal pages. | M7. |
| `tests/e2e/01-onboarding.spec.ts` | Add the quiz step at the start of e2e test 1. | The quiz is part of the public site (M7). |
| `src/lib/rate-limit.ts` | Move rate limiting to Postgres or Redis. | In-memory limits are per instance; fine for a single-instance MVP. |
| `src/server/documents/files.ts` (`scanFile`) | Real malware scan (e.g. ClamAV sidecar). | No scanner in the MVP; the hook is in place and rejects when it reports a problem. |
| `src/app/[locale]/office/cases/page.tsx` | Saved views, sorting by risk and deadline, bulk assign, live updates. | M8 (case queue). |
| `src/components/chat/composer.tsx` | Retyping a file sent in the chat (saved in the vault as `OTHER`) into a specific document type. | Staff can ask for the right upload meanwhile; retype needs a merge rule when that type already exists. |
| `src/app/[locale]/(app,office)` | Page-level loading skeletons. `loading.tsx` was removed (D-029); add `<Suspense>` skeletons inside slow pages instead. | Navigation works without them; skeletons are polish (M9). |
| `src/server/forms/definitions.ts` | Form fields are our summary of the official forms, not the forms themselves; the field lists need a check against the current official versions before launch. | Official forms change; listed in the pre-launch checklist (M9). |
| `src/lib/company.ts` | Replace the company data and VAT note placeholders used on invoices (and the imprint in M7). | Needs the real company details and the tax adviser's VAT treatment. |
| `src/providers/payments/stripe.ts` | Run one real Stripe test-mode payment with a webhook (`stripe listen --forward-to localhost:3000/api/webhooks/stripe`). | No Stripe key in this sandbox; the mock covers the same internal handler in e2e. |
| `src/server/payments/service.ts` (`recordRefund`) | Refunding an upgrade in full doesn't switch the package back; staff can't change a package yet. | Rare; package management arrives with the admin area (M8). |
