# Phase 8 direct review record

Date: 2026-11-25

Independent security, architecture, and QA subagents were launched again during final closure. All
three returned the provider error `Free usage limit reached`, so they did **not** produce reviews. The
reviews below were performed directly against the repository; they are not represented as
independent sign-offs. A general-purpose diff-audit subagent did complete and is recorded separately.

## 1. Security review

Scope: RBAC/global-role authority, facility and organization isolation, issuance handoff/receipt,
CSRF/session security, token handling and secret redaction, safe redirects, campaign visibility,
inventory transitions, audit coverage, dependency advisories, and production configuration.

Method: source inspection of `policy.ts`, `permission-catalogue.ts`, `issuance.service.ts`,
`issuances.controller.ts`, auth service/repository/guard/controller, `env.schema.ts`,
`dev-email-provider.ts`, `isSafeInternalPath`, campaign services, throttler configuration, web
shell/storage tests, production audit, and the dependency security workflow.

| Severity | Finding                                                                                                                                                                                                                                                                             | Resolution                                                                                                                                                                      |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High     | None found.                                                                                                                                                                                                                                                                         | None.                                                                                                                                                                           |
| Medium   | Pre-existing residual: per-account/IP throttling can be rotated by changing email; audit writes are outside business transactions with hash-chain concurrency risk; login CSRF gap for an unauthenticated victim; CSP allows `unsafe-inline` for Swagger; token-bearing reset URLs. | Previously documented baseline limitations, unchanged by Phase 8; one-time token consumption, token hashing, log redaction, and protected-mutation CSRF guards remain in force. |
| Low      | `DEPLOYMENT_READINESS_REPORT_PHASE6.md` contained a literal local test database password in a documented command.                                                                                                                                                                   | Redacted to `<redacted>`; secret-literal scan rerun.                                                                                                                            |
| Medium   | The same historical report claimed a Supabase deployment, contradicting authoritative `PROGRESS.md` and the current no-Supabase boundary.                                                                                                                                           | Status marked historical/superseded with an explicit local-only correction at the top; detailed historical text retained for traceability.                                      |
| Low      | Issuance receipt authority was evaluated against the pre-transaction snapshot only.                                                                                                                                                                                                 | Defense-in-depth re-check added immediately after the locked destination row is read inside the receipt transaction.                                                            |
| Info     | DevConsoleEmailProvider remains the configured provider and logs the recipient address (never token values).                                                                                                                                                                        | Pre-existing ADR-019 limitation; production email provider is still required before deployment.                                                                                 |

Conclusion: no critical or high security defect remains in the Phase 8 change set.

## 2. Architecture and domain review

Scope: issuance lifecycle, `CONFIRMED → RECEIVED_BY_DESTINATION`, unit-level inventory conservation,
movement ledger, transactional guarantees, idempotency, reservation/transfer interaction, domain
invariants, API contract, and ADR compliance.

Method: source inspection of the additive migration, Prisma models/enums, `unit-state-machine.ts`,
`inventory-movement.service.ts`, `issuance-workflow.ts`, `issuance.service.ts`, receipt DTO/controller,
API contract, state machines, RBAC matrix, ADR-056–060, and API E2E receipt cases.

| Severity | Finding                                                                                                                                                                                                                   | Resolution                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| High     | None found.                                                                                                                                                                                                               | None.                                                                         |
| Medium   | None found.                                                                                                                                                                                                               | None.                                                                         |
| Low      | Authority snapshot staleness inside the receipt transaction (same hardening as security Low above).                                                                                                                       | Re-check added; no state-machine or schema change required.                   |
| Info     | The additive migration uses `ADD VALUE IF NOT EXISTS`, `ADD COLUMN`, new tables/indexes/FKs, and no destructive statements.                                                                                               | Accepted; 10 migrations validate and are up to date on the isolated database. |
| Info     | Issuance and transfer receipts remain separate: `ISSUED → RECEIVED_BY_DESTINATION` versus `IN_TRANSIT → RECEIVED`; no `RECEIVED_BY_DESTINATION → AVAILABLE` transition exists.                                            | Contract, state machines, tests, and ADR-059 agree; no bridge found.          |
| Info     | Receipt uniqueness is enforced by `IssuanceReceipt_issuanceId_key` and `(facilityId, idempotencyKey)`; issuance and unit rows are locked in the same transaction and unit writes are guarded by state/stale-write checks. | Accepted; race/idempotency/rollback API E2E cases exist.                      |

Conclusion: no high or critical domain/data-integrity defect remains in the Phase 8 change set.

## 3. QA and evidence review

Scope: `docs/TESTING_STRATEGY.md` coverage, terminal journeys, API unit/E2E, Playwright isolation and
cleanup, authorization regressions, failure/rollback scenarios, and reproducibility of reported counts.

Method: inventory of all 14 API E2E specs and 12 Playwright specs, inspection of `playwright.config.ts`,
`database-guard.ts`, `global-setup.ts`, `global-teardown.ts`, terminal fixtures, receipt API E2E cases,
unit tests, and comparison against the published counts and evidence documents.

| Severity | Finding                                                                                                                           | Resolution                                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| High     | None found.                                                                                                                       | None.                                                                                                                                        |
| Medium   | Root ESLint failed with 127 `any`/unused-variable errors in 15 files, including five production files.                            | All errors fixed with explicit types; no config weakening or disable comments. Lint rerun recorded in the closure report.                    |
| Medium   | Root Prettier check failed on 121 baseline-drift files.                                                                           | Formatting gate repaired without weakening `.prettierignore` or config; rerun recorded in the closure report.                                |
| Medium   | Stale `PROGRESS.md` claims said Supabase had been deployed and that DB-level concurrency proof was blocked.                       | Corrected to local-only verification and executed-concurrency-proof wording.                                                                 |
| Low      | Retained `.tmp` audit/E2E logs contradicted the closure report's cleanup claim.                                                   | Temporary logs removed.                                                                                                                      |
| Low      | GitHub Actions workflow is defined but cannot be executed locally.                                                                | Local equivalent `npm run audit:production` is executed; CI execution recorded as an environmental limitation.                               |
| Medium   | Default 30s Playwright, 5s web-unit, and 15s API-E2E timeouts produced environment-induced failures on real Argon2/database work. | Timeouts calibrated to 120s/15s Playwright, 15s web Vitest, and 60s API Vitest; no assertion, retry count, or `forbidOnly` change (ADR-062). |
| Info     | Reported historical counts 17/17, 51 files/463 tests, 38 files/261 tests, and 11 vulnerabilities were superseded by fresh runs.   | Final closure report uses only newly executed results.                                                                                       |

Conclusion: no high or critical QA evidence defect remains; all executed gates, failures, reruns, and
counts are recorded in `PHASE_8_CLOSURE_REPORT.md` and `PHASE_8_E2E_EVIDENCE.md`.

## 4. Completed independent diff audit

The general-purpose diff-audit subagent completed successfully. It found no high or critical issues.
Its medium and low findings (retained logs, two stale `PROGRESS.md` claims, ignored env/build artifacts)
are addressed above. It confirmed: zero staged files, no tracked deletions, no tracked `.env` changes,
no destructive migration edits, 10 migration directories, whitespace-clean diff, and no affirmative
reflog evidence of reset/revert/stash/history rewrite (the latter is supporting evidence only).

## 5. Final disposition

All review findings are closed or explicitly retained as pre-existing, non-blocking limitations. The
final gate sweep is green; the authoritative verdict is **PHASE 8 — COMPLETE AND VERIFIED** in
`PHASE_8_CLOSURE_REPORT.md`.
