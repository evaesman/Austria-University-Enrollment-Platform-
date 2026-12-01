# Decisions

Small decisions made during the build, so they can be reviewed later.

| # | Decision | Why |
| --- | --- | --- |
| D-001 | Next.js 15.5, React 19, Prisma 6.19, Auth.js 5 beta, next-intl 4, Tailwind 4, zod 4. | Latest stable lines of the spec's stack at build time. Prisma 7 was skipped (pre-release, breaking config changes). |
| D-002 | `docker-compose.yml` uses `bitnamilegacy/minio` (overridable with `MINIO_IMAGE`). | The official `minio/minio` image is no longer published on Docker Hub and `quay.io` wasn't reachable from the build sandbox. Any S3-compatible service works. |
| D-003 | Storage falls back to the local filesystem (`./.data/storage`) when `S3_ENDPOINT` is empty. | Spec rule: everything must run with no external keys. Signed URLs are still enforced via HMAC tokens with a 5-minute expiry. |
| D-004 | shadcn/ui components are written in-repo (same API and Radix primitives) instead of fetched with the shadcn CLI. | The CLI needs the shadcn registry over the network; the result is the same source files. |
| D-005 | Sessions use JWT strategy (Auth.js), with role and locale in the token. The role is re-read from the DB on every server-side check. | Credentials provider requires JWT sessions; DB re-check means role changes and deletions apply immediately. |
| D-006 | Magic-link sign-in only works for existing accounts; sign-up always goes through the form (track, package, terms). | Sign-up must capture terms acceptance and the track. |
| D-007 | Locale prefix is always in the URL (`/en/...`). Default locale `en`; first visit is redirected by the browser's `Accept-Language`. | Spec section 3. |
| D-008 | `CaseStage` is one Postgres enum holding both tracks' stages; valid sequences per track live in `src/lib/stages.ts`. | Keeps `Case.stage` a single column as the spec names it. |
| D-009 | Semester codes: `2026W` (winter 2026/27, starts 1 Oct) and `2027S` (summer 2027, starts 1 Mar). | Compact, sortable, used in `Program.applicationWindows` keys. |
| D-010 | Package prices are placeholders: Track A €490 / €1,290 / €2,490, Track B €190 / €390 / €690, Part 1 = 50%. | Spec gives no prices; admin can change them. |
| D-011 | Seed application windows for universities other than Uni Wien are generic and flagged `verify: true`. | The spec only gives Uni Wien dates; the UI shows a "verify" badge so nobody treats them as checked. |
| D-012 | Rate limiting is in-memory per instance. | Enough for a single-instance MVP; see TODO.md. |
| D-013 | Sign-in redirects by role (students → `/app`, rules owner → `/office/rules`, other staff → `/office/cases`). | Spec M1 acceptance: users land in the right area. |
