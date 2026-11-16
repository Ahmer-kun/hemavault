PHASE 7 COMPLETION REPORT
========================

Date: 2026-11-13
Status: COMPLETE — VERIFIED
Scope: Analytics + Reporting (Steps 7.1–7.8)

OVERVIEW
--------

Phase 7 ships a dedicated, read-only reporting module that derives analytics
and five CSV exports from existing operational tables. No analytics tables,
migrations, caches, or duplicated counters were introduced. The prior broken
partial Phase 7 work was superseded and reverted; the module below is the
authoritative implementation.

Module: apps/api/src/modules/reporting/
  domain/
    reporting.constants.ts      limits, permissions, audit action
    reporting.errors.ts         structured 400/403/404/422 errors
    date-range.ts               inclusive UTC range normalization
    csv.ts                      RFC 4180 escaping, CRLF, injection guard, row cap
    inventory.metrics.ts        state/component/expiration contracts
    donation.metrics.ts         totals, rates, blood groups, weekly trends
    request.metrics.ts          status/urgency/escalation contracts
    issuance.metrics.ts         status + de-duplicated unit contracts
    transfer.metrics.ts         status contracts
  application/
    reporting-scope.service.ts  permission -> facility scope, 404 masking
    analytics.service.ts        scoped read-only aggregates
    reporting.service.ts        CSV exports + audit
  dto/
    report-query.dto.ts         validated filters and pagination bounds
  presentation/
    analytics.controller.ts     /api/v1/analytics/*
    reports.controller.ts       /api/v1/reports/*
  reporting.module.ts

Wiring: apps/api/src/app.module.ts imports ReportingModule.

STEP RESULTS
------------

Step 7.1 — Analytics foundation: COMPLETE
  - Pure domain metrics functions with formulas traceable to Prisma fields.
  - Inclusive UTC date normalization with default and maximum bounds.
  - Mutually exclusive state/status buckets prevent double counting.

Step 7.2 — Inventory dashboard: COMPLETE
  - GET /api/v1/analytics/inventory and the inventory block of /summary.
  - State counts from BloodComponentUnit.state, component-type breakdown,
    active reservation claims, and deterministic 30-day expiration snapshot.
  - Reserved units are reported both as the UnitState.RESERVED bucket and as
    live ReservationItem claims (separate fields, no double counting).

Step 7.3 — Donation metrics: COMPLETE
  - GET /api/v1/analytics/donations and the donations block of /summary.
  - Totals, null-safe volume sum, volume sample count, average, state counts,
    release/rejection/completion counts, collection rate, blood-group
    distribution, and Monday-based weekly trends.
  - No yield, eligibility, or clinical-value claims.

Step 7.4 — Request metrics: COMPLETE
  - GET /api/v1/analytics/requests and the requests block of /summary.
  - Ten status buckets, four urgency buckets, emergency escalations, pending
    count, fulfilled/partially fulfilled/cancelled totals.
  - SQL average submitted→approved hours, null when no sample exists.

Step 7.5 — Fulfillment metrics: COMPLETE
  - GET /api/v1/analytics/fulfillment and the fulfillment block of /summary.
  - Issuance status counts, distinct confirmed/cancelled units, duplicate item
    reference detection, confirmation rate.
  - Transfer status counts scoped to source OR destination, plus completed,
    in-transit, rejected, and cancelled totals.

Step 7.6 — Expiration view: COMPLETE
  - GET /api/v1/analytics/expiring.
  - Deterministic expiresAt window over AVAILABLE/QUARANTINED units only.
  - Bounded days (0–365), limit (1–200), offset (>= 0); ordered by
    expiresAt ASC, id ASC; response includes pagination metadata.
  - No statistical forecasting or invented shelf life (ADR-050).

Step 7.7 — Reports/exports: COMPLETE
  - GET /api/v1/reports/donations
  - GET /api/v1/reports/inventory
  - GET /api/v1/reports/requests
  - GET /api/v1/reports/issuances
  - GET /api/v1/reports/transfers
  - All five return text/csv; charset=utf-8 with attachment filename,
    Cache-Control: no-store, and X-Report-Row-Count.
  - PII-minimised columns: no donor name/email, patient reference, notes,
    destination reference, or free-text reason.
  - 30-day default range, 366-day maximum, invalid/reversed/empty/oversized
    ranges rejected as REPORT_DATE_RANGE_INVALID (400).
  - 10,000-row cap returns REPORT_EXPORT_TOO_LARGE (422) instead of silently
    truncating.
  - RFC 4180 quoting, CRLF, and formula-injection neutralisation.
  - One REPORT_EXPORTED audit event per export with dataset, rowCount, ISO
    range, request ID, IP, and user agent; no PII.
  - Reports controller throttled at 30 requests/minute.

Step 7.8 — Analytics authorization: COMPLETE
  - Reused existing catalogue permissions report.read and report.export.
  - Every analytics route: @RequireAnywhere('report.read').
  - Every export route: @RequireAnywhere('report.export').
  - Facility scope derives from the actor's report permissions, not role names.
  - Global actors see all facilities; scoped actors see only permitted ones.
  - Out-of-scope facility filters masked as 404 REPORT_SCOPE_NOT_FOUND.
  - Missing permission returns 403; missing session returns 401.

VERIFICATION (2026-11-13)
-------------------------

Database target: isolated local PostgreSQL only.
  - Container: hemavault-test-db (postgres:16)
  - Status: Up; 0.0.0.0:5433 -> 5432/tcp; pg_isready accepting connections
  - Database: hemavault_test
  - No .env modification; .env.test loaded without printing values.
  - No Supabase deployment; no migrate reset / db push / destructive SQL.

Commands and results:
  - npx prisma validate
      -> The schema at prisma/schema.prisma is valid.
  - npx prisma migrate status
      -> 9 migrations found; database schema is up to date.
  - npx vitest run src (reporting included)
      -> 36 files / 251 tests passed.
  - Reporting-only unit suites
      -> 8 files / 42 tests passed.
  - npx vitest run test
      -> 13 files / 192 tests passed.
  - npx vitest run test/analytics-reporting.e2e-spec.ts
      -> 24 / 24 tests passed.
  - npm run typecheck --workspace @blood-ops/api
      -> clean (tsc --noEmit).
  - npm run build --workspace @blood-ops/api
      -> nest build success.
  - npm run build --workspace @blood-ops/web
      -> tsc --noEmit + vite build success.
  - npx eslint src/modules/reporting test/analytics-reporting.e2e-spec.ts src/app.module.ts
      -> 0 errors.
  - npx prettier --check (reporting files, new E2E suite, app.module.ts)
      -> clean.

Baseline note:
  - Full-repo npm run lint still reports 132 pre-existing errors and full-repo
    npm run format:check reports pre-existing drift (including dist/). These are
    Phase 0–6 baseline issues documented in PROGRESS.md and are unchanged by
    Phase 7. All Phase 7 files pass targeted checks.

TEST COVERAGE
-------------

apps/api/test/analytics-reporting.e2e-spec.ts (24 tests):
  Authorization
    - 401 unauthenticated analytics and exports
    - 403 authenticated user without report permission
    - facility manager reads only own facilities
    - out-of-scope facility filter masked as 404 (analytics + export)
    - global auditor unrestricted scope
  Analytics
    - exact scoped summary: donations, requests, issuance/transfer
      fulfillment, inventory states, reservation claims, expiration
    - facility/organization isolation and global visibility
    - inclusive UTC single-day filter
    - invalid, reversed, oversized, and empty date ranges -> 400
    - request status/urgency/escalation/approval-time metrics
    - issuance and transfer fulfillment metrics
    - component breakdown and expiration snapshot
    - expiring pagination bounds and oversized/zero parameters -> 400
    - analytics read-only (domain row counts unchanged)
  CSV exports
    - donations: headers, CRLF, exact row, no donor PII
    - inventory: 12 rows, formula neutralisation, comma quoting, column parity
    - requests: no patient reference or operational notes
    - issuances: no destination reference or notes
    - transfers: no free-text notes
    - empty dataset: header-only CSV, row count 0
    - facility/organization scoping for exports
    - invalid export date range rejected before row query
  Audit
    - REPORT_EXPORTED event for every dataset without PII
    - actor attribution, request ID, and IP present

Reporting unit suites (42 tests):
  - date-range.spec.ts
  - csv.spec.ts
  - inventory.metrics.spec.ts
  - donation.metrics.spec.ts
  - request.metrics.spec.ts
  - issuance.metrics.spec.ts
  - transfer.metrics.spec.ts
  - reporting-scope.service.spec.ts

ACCEPTANCE CRITERIA
-------------------

[x] Behavior exists for all analytics and export operations.
[x] Authorization enforced server-side on every protected operation.
[x] Validation covers identifiers, dates, pagination, and row limits.
[x] Failure paths handled: 400, 401, 403, 404 masking, 422, empty results.
[x] Appropriate tests exist and pass.
[x] UI states: not applicable — Phase 7 is backend/API only; operator UI is
    Phase 8 (ADR-046). API responses include loading/empty/error semantics
    through envelopes, zero-value aggregates, header-only CSV, and structured
    errors.
[x] Audit requirements implemented for exports.
[x] Documentation/progress updated.
[x] No known critical security issue remains.
[x] No schema or migration changes.
[x] No Supabase deployment.
[x] No commits or pushes.

GIT STATE
---------

Modified: apps/api/src/app.module.ts
New:      apps/api/src/modules/reporting/
New:      apps/api/test/analytics-reporting.e2e-spec.ts
New:      docs/PHASE_7_PLAN.md
New:      PHASE_7_COMPLETION_REPORT.md
New:      PHASE_7_CLOSURE_REPORT.md
Modified: PROGRESS.md, DECISIONS.md (documentation only)

No stage, commit, or push was performed. Git history is preserved.

KNOWN LIMITATIONS
-----------------

- Analytics are on-demand aggregates; there is no snapshot/caching layer.
- Exports buffer the CSV in memory rather than streaming.
- The expiring view is deterministic only; no statistical forecast.
- Reporting permissions are global or facility-scoped, not organization-scoped.
- No operator dashboard UI until Phase 8.
- Full-repo lint/format baseline remains red outside Phase 7.

DECISION REFERENCE
------------------

ADR-050 — Phase 7 reporting permissions, read-only aggregate architecture,
date/row bounds, PII minimisation, and export audit behavior.
