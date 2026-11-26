# Phase 8 browser E2E evidence

Date: 2026-11-25

Environment: local isolated stack only. API `http://localhost:3000`, SPA `http://localhost:5173`,
PostgreSQL `localhost:5433/hemavault_test`. Container identity was rechecked immediately before each
database-backed run: `hemavault-test-db`, image `postgres:16`, status `running`, host port `5433`, and
`pg_isready` accepting connections. No other database, Supabase, deployment target, or `.env` file was
used or modified.

## Executed terminal suite

Command:

```text
npm run test:e2e --workspace @blood-ops/web
```

with `TEST_DATABASE_URL`, `DATABASE_URL`, and `DIRECT_URL` pinned to the isolated database and
`E2E_PASSWORD` supplied by the local environment. Playwright Chromium ran with one worker, zero
retries, and `test.only` forbidden by configuration.

Final executed result: **23 passed, 0 failed, 0 skipped, 0 retried in 4.6m**. Playwright uses a 120s
per-test timeout and a 15s expect timeout (ADR-062); `retries` remains `0` and `forbidOnly` remains
enabled. Before calibration, a full run failed once at donor registration, a donor-only rerun failed
at the same step, and another full run failed at hospital-request creation/sign-out, all on 30s
defaults. After calibration, the isolated hospital journey passed in 52.3s with `--timeout=120000`
and the full suite passed 23/23. No assertion or workflow expectation was changed.

| Spec                            | Terminal evidence observed                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.spec.ts`                  | Unauthenticated protected route redirects to sign-in; session cookie remains HTTP-only while the CSRF transport cookie is readable; browser storage stays empty; external `from` redirect is ignored; ordinary and logout-all sign-out clear the session.                                                                                                                       |
| `campaigns.spec.ts`             | A donor self-registers for a live campaign and staff check-in succeeds against the same persisted registration.                                                                                                                                                                                                                                                                 |
| `donor-flow.spec.ts`            | Real registration, harness-controlled email-verification token delivery, UI verification, booking, staff check-in, and donation history. The harness replaces only the token hash with a locally computed SHA-256 value; the UI and API verification path remains real.                                                                                                         |
| `staff-donation-flow.spec.ts`   | Donation creation → collection → screening → quarantine → release → released component unit. Ledger assertions confirm `QUARANTINED → AVAILABLE` and the resulting unit exists at the authorized source facility.                                                                                                                                                               |
| `hospital-request-flow.spec.ts` | Request creation → approval → server matching → reservation → confirmation → destination receipt → fulfilled. Database assertions confirm the issuance reaches `RECEIVED_BY_DESTINATION`, `ISSUANCE_RECEIVED` movements are written, and the request reaches `FULFILLED`.                                                                                                       |
| `transfer-flow.spec.ts`         | Transfer creation → approval → pack → dispatch → `IN_TRANSIT` → receipt → `RECEIVED`. Database assertions confirm destination facility reassignment, `RECEIVED` unit state, no `AVAILABLE` receipt movement, an immutable `transfer.received` audit event, and destination inventory state through an actor with `inventory.read`.                                              |
| `security-session-flow.spec.ts` | Invalid credentials receive a generic failure; CSRF-less logout is rejected with `CSRF_VIOLATION`; cross-facility inventory is masked; password reset consumes its token once, revokes a live session in a separate browser context, rejects replay with `INVALID_RESET_TOKEN`, and permits sign-in with the new password. The original password hash is restored in `finally`. |
| `inventory-donations.spec.ts`   | Donation check-in, quarantine with immutable movement ledger, and live inventory search/detail.                                                                                                                                                                                                                                                                                 |
| `navigation.spec.ts`            | Role-aware navigation, skip link, mobile drawer open/navigate/close, hidden privileged affordances, and API 403 for a donor.                                                                                                                                                                                                                                                    |
| `notifications-admin.spec.ts`   | Live notification read state, facility detail with live organization data, named logout-all confirmation, and ordinary sign-out.                                                                                                                                                                                                                                                |
| `reports.spec.ts`               | Scoped analytics rendering and a real server-generated CSV download.                                                                                                                                                                                                                                                                                                            |
| `requests-transfers.spec.ts`    | Request creation/approval/reservation and inter-facility transfer creation/approval through the UI.                                                                                                                                                                                                                                                                             |

## Database and ledger assertions

The terminal specs do not stop at HTTP status codes. They query the isolated database directly to
assert:

- persisted request, reservation, issuance, and transfer state transitions;
- `ISSUED → RECEIVED_BY_DESTINATION` unit states and `ISSUANCE_RECEIVED` movements for issuance
  receipt;
- `IN_TRANSIT → RECEIVED` transfer state, destination facility reassignment, and absence of a
  receipt-to-`AVAILABLE` movement;
- quarantine/release movement history and released unit state;
- one-time password-reset consumption, audit events, and revoked sessions;
- authorization failures (403/404) and cross-facility masking;
- cleanup of deterministic fixtures and fail-closed teardown invariants for active rule sets and
  browser-suite super-admin assignments.

All fixtures are deterministic, explicitly non-clinical, and confined to the isolated database. No
business success is mocked: the only harness interventions are deterministic ID/email/code seeding,
local SHA-256 token-hash injection for email/reset delivery simulation, and password-hash restoration
after the reset journey.

## Cross-suite evidence

Immediately after the 23/23 browser run and with the same isolated database identity checks, the API
E2E suite was executed:

```text
npm run test:e2e --workspace @blood-ops/api
```

Result: **13 files / 207 tests passed** after one earlier run recorded two 15s donor-donation setup
timeouts; the API Vitest timeout was raised to 60s (ADR-062) and the final rerun passed. No skips were
reported. This ordering verifies that browser teardown did not contaminate the backend suite.

## Historical evidence note

Earlier records citing 17/17 Playwright tests, 51 files / 463 API tests, or 38 files / 261 API unit
tests were produced before the finding remediation and are not final evidence. They are retained only
as history in prior journals and are superseded by the counts above.
