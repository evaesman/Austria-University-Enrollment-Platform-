# TODO

Open items with a `// TODO(mvp):` marker in code. Each has a reason.

| Where | What | Why it's open |
| --- | --- | --- |
| `src/lib/rate-limit.ts` | Move rate limiting to Postgres or Redis. | In-memory limits are per instance; fine for a single-instance MVP. |
| `src/server/documents/files.ts` (`scanFile`) | Real malware scan (e.g. ClamAV sidecar). | No scanner in the MVP; the hook is in place and rejects when it reports a problem. |
| `src/app/[locale]/office/cases/page.tsx` | Live queue updates (the queue refreshes on navigation, not on realtime events). | Not in the spec; the chat inbox is already live. |
| `src/server/analytics/report.ts` | Funnel by cohort (people who signed up in the range) instead of events in the range. | Needs months of real history to be meaningful. |
| `src/app/[locale]/office/admin/page.tsx` | Edit package names and features, and a case's package from the office (also fixes the full-upgrade-refund gap below). | Prices, Part 1 share and on-sale cover launch; feature lists change rarely. |
| `src/components/chat/composer.tsx` | Retyping a file sent in the chat (saved in the vault as `OTHER`) into a specific document type. | Staff can ask for the right upload meanwhile; retype needs a merge rule when that type already exists. |
| `src/app/[locale]/(app,office)` | Page-level loading skeletons. `loading.tsx` was removed (D-029); add `<Suspense>` skeletons inside slow pages instead. | Navigation works without them; skeletons are polish. |
| `src/server/forms/definitions.ts` | Form fields are our summary of the official forms, not the forms themselves; the field lists need a check against the current official versions before launch. | Official forms change; listed in the pre-launch checklist (M9). |
| `src/lib/company.ts` | Replace the company data and VAT note placeholders used on invoices and the imprint. | Needs the real company details and the tax adviser's VAT treatment. |
| `src/providers/payments/stripe.ts` | Run one real Stripe test-mode payment with a webhook (`stripe listen --forward-to localhost:3000/api/webhooks/stripe`). | No Stripe key in this sandbox; the mock covers the same internal handler in e2e. |
| `src/server/payments/service.ts` (`recordRefund`) | Refunding an upgrade in full doesn't switch the package back; staff can't change a package yet. | Rare; see the admin package item above. |
| `src/server/booking/service.ts` | A video link per booked call (e.g. a meeting room created on booking). | The adviser sends the link by email for now; picking a video provider is a product decision. |
| `src/content/legal-*.ts` | Imprint, privacy policy and terms are drafts with placeholders (`[provider]`, `[period]`, trade licence) and must be checked by an Austrian lawyer before launch. Every page shows a draft banner. | Legal review is outside the build. |
| `prisma/seed/guides.ts` | The six guides are outlines marked draft; a rules owner checks each against its sources and publishes it (there is no guide editor in the office yet). | Content work; editing in the database meanwhile. |
| `src/server/content/guides.ts` (stories) | Students can't submit a story yet, and staff can't approve one in the office; `/stories` shows the empty state until then. | Needs real students first; the page and the consent/approval rule are in place. |
| `src/server/free-checklist/actions.ts` | Newsletter or follow-up emails from the free checklist. | The address is used for one email and not stored (D-058); a mailing list needs its own consent and provider. |

## Later services (not in the MVP)

Planned by Eva as further diversification after the first prototype. Not built; listed so design choices leave room for them.

| Service | Where it would likely fit |
| --- | --- |
| Erasmus application assistance (beyond today's Track B guidance) | Track B package tier or add-on |
| Scholarship aggregator | Public site and `/app/choice`, with sources and review dates like the rules |
| Housing booking | Add-on; partner listings |
| Ordering translations and apostilles | Request types (a translation request already exists) with a paid add-on |
| Airport pickup | Add-on booked near the Arrived stage |
| In-person visits to offices (accompaniment) | Add-on booked from Requests |
| Guardian for minors | Track A add-on for applicants under 18 (the profile already has the date of birth) |
