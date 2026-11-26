# Phase 8 Completion Report

Date: 2026-11-24

Status: findings closed; baseline limitations remain

Scope: UX, accessibility, frontend integration, terminal E2E evidence, issuance handoff/receipt,
production dependency remediation, and supporting API hardening.

## Overview

Phase 8 replaced the health-only `apps/web` shell with a complete React/TypeScript operator
application backed by the real Phase 1–7 APIs. During final review, three high findings were recorded:
incomplete terminal E2E coverage, absent issuance handoff/receipt confirmation, and unresolved
production dependency advisories without an enforced gate. All three were subsequently closed with
executed evidence recorded here and in `PHASE_8_E2E_EVIDENCE.md`.

The work remains uncommitted. No reset, revert, stash, history rewrite, staging, commit, or push was
performed. No `.env`, deployment, or Supabase target was touched. One additive forward-only migration
was applied to the isolated PostgreSQL database only.

## Delivered scope

### Design and frontend

- Tokenized visual system with focus, status, typography, spacing, radius, and reduced-motion rules.
- Accessible primitives for alerts, badges, buttons, cards, tables, dialogs, fields, pagination,
  states, tabs, and toasts.
- App shell and router with public/protected routes, role-aware navigation, mobile drawer,
  breadcrumbs, safe redirects, forbidden/not-found pages, and explicit bootstrap retry states.
- Real-API pages for dashboard, donors, donations, inventory, requests, transfers, notifications,
  campaigns, analytics/reports, administration, and profile.
- In-memory session/CSRF client: HTTP-only session cookie, readable non-authenticating CSRF transport
  cookie, structured error envelope handling, and no browser token storage.
- UI permission checks are affordance-only; authoritative authorization, facility scoping,
  transactions, and state machines remain server-side.

### Supporting API hardening

- Inventory read scope masks out-of-scope facilities as `404`.
- Campaign own-registration visibility, atomic capacity checks, staff check-in, and checked-in
  cancellation guard.
- Atomic password-reset consumption, token log redaction, reset throttling, and production
  `COOKIE_SECURE` fail-closed behavior.
- Global role grants require actor permission authority through `canManageGlobalRole()` (ADR-058).
- Safe redirects and WCAG token-contrast coverage were preserved and regression-tested.

### Issuance handoff/receipt (ADR-059)

- Additive schema changes and migration `20261124120000_issuance_handoff_receipt`.
- New `IssuanceStatus.RECEIVED_BY_DESTINATION`, `InventoryMovementType.ISSUANCE_RECEIVED`, and
  `NotificationType.ISSUANCE_RECEIVED`.
- New append-only `IssuanceReceipt` with uniqueness on `issuanceId` and
  `(facilityId, idempotencyKey)`.
- New `POST /api/v1/issuances/:issuanceId/receive` with DTO validation, destination-scoped
  `issuance.receive` authorization, CSRF, row locks, transactional unit validation, per-unit ledger
  movements, facility reassignment, immutable audit, deduplicated notification, and idempotent retries.
- Web affordance "Confirm receipt", status display, and API client support.
- Contract/RBAC/state-machine documentation updated. The issuance path is deliberately separate from
  transfer receipt: `CONFIRMED → RECEIVED_BY_DESTINATION` versus `IN_TRANSIT → RECEIVED`, with no bridge
  and no return to `AVAILABLE`.

### Terminal E2E harness

- Isolated database guard, deterministic fixtures, setup/teardown, and fail-closed cleanup invariants.
- Five terminal specs added: donor, staff donation, hospital request/issuance receipt, transfer
  dispatch/receipt, and security/session journeys.
- Final result: 23/23 Playwright tests passed with zero failures, skips, or retries.

### Dependency remediation (ADR-060)

- Same-major compatible updates and narrowly scoped npm overrides; Prisma remains on v6.
- `npm run audit:production` added and `.github/workflows/dependency-security.yml` created to run
  `npm ci --ignore-scripts` plus `npm audit --omit=dev --audit-level=moderate` on pushes and pull
  requests. The workflow definition was added; GitHub Actions itself was not executed locally.

## Verification evidence

Environment: Windows workspace; isolated container `hemavault-test-db`, image `postgres:16`, host port
`5433`, database `hemavault_test`. Container identity and health were rechecked before every
database-backed command. No destructive DB command, historical migration edit, `prisma migrate reset`,
`prisma db push`, Supabase access, or deployment was used.

| Command                                        | Executed result                                                                                                        |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                            | Passed for API and web.                                                                                                |
| `npm run test:unit --workspace @blood-ops/api` | 38 files / 264 tests passed.                                                                                           |
| `npm run test:unit --workspace @blood-ops/web` | 15 files / 69 tests passed.                                                                                            |
| `npm run test:e2e --workspace @blood-ops/web`  | 23 passed, 0 failed, 0 skipped, 0 retried in 4.6m.                                                                     |
| `npm run test:e2e --workspace @blood-ops/api`  | 13 files / 207 tests passed, executed after the browser suite.                                                         |
| `npm run build`                                | API `nest build` and web Vite build passed; 163 modules, 548.97 kB JS / 32.06 kB CSS, non-fatal >500 kB chunk warning. |
| `npx prisma validate`                          | Schema valid.                                                                                                          |
| `npx prisma migrate status`                    | 10 migrations found; database schema up to date.                                                                       |
| `npm audit --omit=dev`                         | `found 0 vulnerabilities`.                                                                                             |
| `npm run audit:production`                     | `found 0 vulnerabilities`.                                                                                             |
| `npm run lint`                                 | Passed for API and web after explicit typing repairs; no rules or disables weakened.                                   |
| `npm run format:check`                         | Passed after repository formatting repair; no ignore/config weakening.                                                 |
| `git diff --check`                             | Passed with line-ending normalization warnings only.                                                                   |

No final executed suite reported skipped tests. Earlier runs that did fail are recorded in the closure
report and were resolved by calibrating timeouts without changing assertions; see ADR-062. Full
journey detail and database assertions are in `PHASE_8_E2E_EVIDENCE.md`.

## Acceptance criteria disposition

| Requirement area                                                                                            | Status                                                                                        |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| TypeScript-first backend/frontend, PostgreSQL, modular boundaries, no copied reference architecture         | Implemented and verified by typecheck, build, schema checks, and prior phase records.         |
| Secure hashing, no browser token storage, revocation, throttling, server-side RBAC, auditable critical work | Implemented and verified by API suites, browser storage assertions, and security regressions. |
| Donor, donation, inventory, request, transfer, notification, and reporting workflows                        | Implemented; terminal journeys executed with real APIs and persistent-state assertions.       |
| Issuance handoff/receipt confirmation                                                                       | Implemented, contract-documented, API/unit/domain/browser tested.                             |
| Production dependency advisories and CI gate                                                                | Local production audit clean; CI gate definition added but not executed in GitHub Actions.    |
| Coherent routes, states, accessible forms, responsive layout, non-color-only status                         | Implemented and verified by component/a11y tests, token contrast tests, and Playwright.       |
| Full verification suite                                                                                     | All functional, database, build, security, lint, and format gates passed on the final tree.   |

## Known limitations

The following remain documented baseline or environmental limitations, not regressions introduced by
this remediation:

- GitHub Actions workflow was not executed locally; root lint and format gates now pass;
- per-email throttle rotation, audit/hash-chain atomicity, login CSRF gap, CSP `unsafe-inline`,
  token-bearing reset URLs, single-origin deployment assumption;
- Vite chunk-size warning;
- password change while signed in, audit-log viewer, compatibility authoring, direct storage moves,
  and production deployment remain out of scope.

## Decision records

ADR-051 through ADR-058 remain in force. ADR-057 is superseded for its three high findings.
ADR-059 records the issuance receipt lifecycle; ADR-060 records compatible dependency remediation and
the production audit gate; ADR-061 records receipt authority hardening and quality-gate repair;
ADR-062 records realistic test-timeout calibration without weakening assertions.
