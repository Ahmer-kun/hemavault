# Phase 8 Plan — UX, Accessibility & Frontend Integration

Status: complete and verified (2026-11-24, including final finding closure).

This plan is derived from the delivered backend contracts (Phases 1–7), `docs/UI_UX_SPEC.md`,
`docs/RBAC_MATRIX.md`, `docs/API_CONTRACT.md`, ADR-046, and the actual contents of `apps/web`.
The reference application is not used as a design or code source.

## 1. Baseline

`apps/web` currently contains only:

- a health-status shell (`App.tsx`, `features/system/SystemStatus.tsx`);
- a `fetch` helper for `/health/*`;
- a TanStack Query provider and a single App smoke test.

There is no routing, session bootstrap, CSRF client, design system, operator navigation, or domain UI.
Phase 5/6/7 intentionally deferred operator UI to this phase (ADR-046 and the phase journals).

## 2. Scope

### 2.1 Design foundation

- Tokenized visual system in `src/styles/index.css` (brand + semantic status colours, typography,
  spacing, radii, focus ring, reduced-motion reset).
- Shared primitives: page header, cards/panels, buttons, badges/status pills, form fields, alerts,
  empty/loading/error states, pagination, dialogs/confirm dialogs, toasts, data table wrapper,
  tabs/segmented filters.
- Responsive app shell: skip link, sidebar (desktop), accessible mobile drawer, header with account
  menu and notification count, breadcrumbs, active-route indication, not-found and forbidden pages.

### 2.2 Session, authentication and authorization

- In-memory CSRF handling only; no tokens in `localStorage`/`sessionStorage`.
- Session bootstrap from `GET /api/v1/users/me` (profile, roles, memberships, effective permissions).
- Login, registration, email verification, forgot/reset password, logout, logout-all.
- Protected routes and permission-aware navigation/action affordances. Server remains authoritative.
- Generic auth error messages; safe `from` redirect handling.
- Central API client with envelope unwrapping, structured `ApiError`, 401/403/404/409/422/500
  handling, timeouts, and an unauthorized event that clears local session state.
- Documented backend contract addition: a non-HttpOnly `blood_ops_csrf` cookie mirrors the login
  CSRF token so a page reload can restore the anti-forgery header. The cookie is not an auth token
  and the server still validates the header against the hashed session value.

### 2.3 Domain workflows (real APIs only)

| Area | Delivered workflows |
|---|---|
| Dashboard | Real counts from analytics when permitted; otherwise derived from inventory/request/transfer/notification APIs. Emergency/open-request attention list, expiry list, recent notifications, donor overview. |
| Donors | Facility-aware search, pagination, donor detail, donation history, deferrals, self profile + own history. |
| Donations | List/filter/paginate, schedule, check-in, collect, screen, release, reject. |
| Inventory | Unit list with component/state/blood-group/facility filters + search; unit detail; movement timeline; quarantine, discard, state moves with confirmation and server validation. |
| Requests | List/filter, create request with lines, detail, submit, approve, reject, cancel, backend compatibility matches, reserve eligible units, list/release/cancel reservations, issue reserved units, confirm/cancel issuance. |
| Transfers | List/filter, create from eligible source units, detail with items and timeline, approve, reject, pack, dispatch, receive, cancel. |
| Notifications | Notification centre, unread filter, mark one/all read, preferences matrix, SSE stream with replay/dedupe/backoff, unread header badge. |
| Campaigns | Scoped list/detail, create/update, publish/cancel, registrations view, donor self-registration/cancellation. |
| Analytics/reports | Date range + facility filters, summary/inventory/donations/requests/fulfilment/expiring views, accessible charts/tables, permission-aware CSV export with row-count feedback. |
| Administration | Organizations list/create/update; facilities list/create/detail/update; membership list/add/remove; user search, global role assignment/removal; profile update. |

Out of scope (no backend operation exists): password change while signed in, audit-log viewer
(no audit read/export endpoints), donor creation endpoint, direct storage-location move endpoint,
and clinical compatibility authoring.

### 2.4 Accessibility & responsive requirements

- Semantic landmarks/headings, skip link, visible focus, logical tab order.
- Labelled inputs, `aria-invalid`/`aria-describedby`, error summaries, busy submit states.
- Accessible dialogs (role, aria-modal, labelling, focus trap, Escape, focus restore).
- Live-region toasts and status messages; no colour-only state.
- Tables: captions, scoped headers, sortable headers with `aria-sort`, horizontal scroll on small
  screens; card/list fallbacks where a table is not the right structure.
- Reduced-motion support, 44px touch targets for primary controls, reflow at 320px.
- Automated `axe-core` checks plus explicit keyboard/dialog/form tests.

### 2.5 Testing

- Unit tests for formatting/status/validation/state-affordance helpers.
- Component tests for primitives and forms.
- API-client tests: envelope/error/CSRF behaviour, no storage writes, download handling.
- Auth tests: bootstrap, login, logout, expired session, protected/forbidden routes.
- Workflow tests for donations, inventory, requests, transfers, notifications, analytics, admin.
- Permission tests for navigation and actions.
- Accessibility tests using `axe-core` and user-event keyboard flows.
- Playwright E2E for critical journeys against the isolated local PostgreSQL stack, with a
  deterministic fixture/bootstrap strategy. If the environment cannot run it, record the exact
  evidence instead of weakening or skipping suites.

## 3. Verification criteria — executed evidence

1. [x] `npm run typecheck --workspace @blood-ops/web` passes (also passes at the root with the API workspace).
2. [x] `npm run lint --workspace @blood-ops/web` passes for new/changed files (web ESLint passes).
3. [x] `npm run format:check --workspace @blood-ops/web` passes.
4. [x] `npm run test:unit --workspace @blood-ops/web` passes: **15 files / 69 tests**.
5. [x] `npm run build --workspace @blood-ops/web` produces a production bundle (Vite 7.3.6, 163 modules).
6. [x] Backend build/typecheck pass; API unit suite passes **38 files / 264 tests** and API E2E suite passes **13 files / 207 tests** on the isolated local database, with the API E2E suite executed after Playwright.
7. [x] Playwright E2E executes: **23/23 passed** on Chromium with deterministic isolated fixtures, zero failures/skips/retries; see `PHASE_8_E2E_EVIDENCE.md`. The previously missing terminal critical flows (donor, donation, hospital request/issuance receipt, transfer receipt, security/session, authorization and cross-facility isolation) are now executed.
8. [x] No auth token is written to browser storage; no secrets, fake metrics, dead buttons, or TODO placeholders detected in delivered workflows.
9. [x] `prisma validate` passes and `prisma migrate status` reports **10 migrations** with schema up to date on the isolated database.
10. [x] `npm audit --omit=dev` and `npm run audit:production` both report **0 vulnerabilities**; the CI gate definition is in `.github/workflows/dependency-security.yml` (ADR-060).
11. [x] `npm run lint` and `npm run format:check` pass at the root after explicit typing and formatting repairs; no rule, ignore entry, or disable comment was weakened (ADR-061).
12. [x] `PROGRESS.md`, this plan, `PHASE_8_COMPLETION_REPORT.md`, `PHASE_8_CLOSURE_REPORT.md`, `PHASE_8_E2E_EVIDENCE.md`, and `PHASE_8_DIRECT_REVIEWS.md` reflect executed facts.

Test-timeout calibration is recorded in ADR-062. Before calibration, two web unit timeouts under concurrent load, two Playwright 30s-default failures, and two API E2E 15s-default failures were executed and recorded; isolated reruns and the final full pipeline passed with assertions and retry policy unchanged. Playwright retains `retries: 0` and `forbidOnly: true`. Root lint and format are now passing gates, not baseline limitations.

## 4. Execution order

1. Backend CSRF cookie transport + regression check.
2. Design tokens and shared primitives.
3. API client, typed domain contracts, formatting/status helpers.
4. Auth provider, routes, shell/navigation, error pages.
5. Domain pages in order: dashboard → notifications → inventory → donations/donors →
   requests/issuance → transfers → campaigns → analytics/reports → admin/profile.
6. Responsive/a11y hardening and tests alongside each area.
7. Full verification, documentation, and final audit.
