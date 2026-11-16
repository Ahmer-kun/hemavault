# Hemavault — Phase 7: Analytics + Reporting Plan

**Authority**: `PROGRESS.md` §"Phase 7 — Analytics + Reporting" is the official roadmap.
**Status**: Complete and verified 2026-11-13 (Steps 7.1–7.8). Evidence: `PROGRESS.md` Phase 7 entry, `PHASE_7_COMPLETION_REPORT.md`, `PHASE_7_CLOSURE_REPORT.md`, `DECISIONS.md` ADR-050.
**Prerequisites**: Phases 4, 5, 6 complete and verified. All implementations, contracts, and migrations preserved.

---

## 1. Overview

Phase 7 provides analytics and CSV reporting built exclusively from authoritative transactional data. It introduces **no analytics-specific tables**, snapshots, caches, or duplicated counters. Every figure is computed on demand from existing Prisma models with scoped aggregate queries, so reported values always reflect the operational ledger.

**Design principles**:

- Read-only aggregate queries over existing data.
- Every formula is traceable to explicit model fields; no invented clinical, eligibility, yield, or forecasting values.
- Server-side RBAC and facility scoping on every endpoint; UI hiding is not authorization.
- Out-of-scope facility filters are masked as `404` to avoid leaking existence across tenants.
- Exports are PII-minimised, bounded, CSV-safe, and audited.

**Module**: `apps/api/src/modules/reporting/`

- `domain/` — pure metric contracts (`inventory`, `donation`, `request`, `issuance`, `transfer`), date-range normalization, CSV building/sanitisation, constants, structured errors.
- `application/` — `ReportingScopeService` (permission → facility scope), `AnalyticsService` (read-only aggregates), `ReportingService` (CSV exports + audit).
- `presentation/` — `AnalyticsController` (`/api/v1/analytics`), `ReportsController` (`/api/v1/reports`).
- `dto/` — validated query filters.
- `reporting.module.ts` — imports `AuditModule`; registered in `app.module.ts`.

---

## 2. Analytics Endpoints

All analytics require the existing `report.read` permission via `@RequireAnywhere('report.read')`. Responses use the standard API envelope `{ data, meta: { requestId } }`.

| Endpoint | Query parameters | Result |
|---|---|---|
| `GET /api/v1/analytics/summary` | `facilityId?`, `startDate?`, `endDate?` | `generatedAt`, `range`, `scope`, `inventory`, `donations`, `requests`, `fulfillment` |
| `GET /api/v1/analytics/inventory` | `facilityId?` | `generatedAt`, `scope`, `snapshotAt`, `states`, `activeReservationClaims`, `components`, `expiration` |
| `GET /api/v1/analytics/donations` | `facilityId?`, `startDate?`, `endDate?` | `range`, `scope`, donation totals/state/volume/blood-group metrics, weekly `trends` |
| `GET /api/v1/analytics/requests` | `facilityId?`, `startDate?`, `endDate?` | `range`, `scope`, status/urgency distributions, emergency escalations, average approval time |
| `GET /api/v1/analytics/fulfillment` | `facilityId?`, `startDate?`, `endDate?` | `range`, `scope`, `issuances`, `transfers` |
| `GET /api/v1/analytics/expiring` | `facilityId?`, `days?`, `limit?`, `offset?` | `generatedAt`, `scope`, `window`, `pagination`, `items` |

`scope` is `{ global: boolean, facilityIds: string[] | null }`; `null` means all facilities (global actor) and is never returned for a facility-scoped actor.

### 2.1 Inventory snapshot

- `states`: each `BloodComponentUnit` counted in exactly one bucket — `available`, `quarantined`, `reserved` (`UnitState.RESERVED`), `inTransit`, `issued`, `expired`, `discarded`, `recalled`, plus `other` for remaining states (`COLLECTED`, `RECEIVED`, `USED`, `TRANSFER_PENDING`, …) and `total`. Buckets are mutually exclusive, so totals cannot double count.
- `activeReservationClaims`: `COUNT(DISTINCT ReservationItem.unitId)` where `isActive = true` (scoped through the unit's facility). This is a live claim count, not a `UnitState`, so it is reported separately from `states`.
- `components`: component-type breakdown (`componentTypeId`, `code`, `name`, `category`, the same state buckets, `total`) derived from `groupBy(componentTypeId, state)`.
- `expiration`: deterministic 30-day window over `AVAILABLE`/`QUARANTINED` units using `expiresAt`; reports `windowDays`, `cutoff`, `eligibleUnits`, `expiringUnits`, `terminalExpired`, `terminalDiscarded`, `terminalRecalled`.

### 2.2 Donation metrics

Sources: `Donation.state`, `Donation.volumeMl`, `Donation.bloodGroup`, `Donation.createdAt`.

- `totalDonations`, `totalVolumeMl` (null-safe sum), `donationsWithVolume`, `averageVolumeMl` (over donations that recorded volume), `releasedCount`, `rejectedCount`, `completedCount`, `collectionRate = released / (released + rejected)` or `0`.
- `byState`, `byBloodGroup`, and Monday-based weekly `trends` (`weekStart`, `donations`, `volumeMl`).
- No yield, survival, eligibility, or clinical-value claims.

### 2.3 Request metrics

Sources: `BloodRequest.status`, `urgency`, `emergencyEscalatedAt`, `submittedAt`, `approvedAt`, `createdAt`; lines are used only for request-level quantities in exports.

- `totalRequests`, `byStatus` (`draft`, `submitted`, `underReview`, `approved`, `reserved`, `partiallyFulfilled`, `fulfilled`, `rejected`, `cancelled`, `expired`), `byUrgency` (`normal`, `urgent`, `emergency`, `critical`), `emergencyEscalations`, `fulfilled`, `partiallyFulfilled`, `pending` (DRAFT..RESERVED), `cancelled`.
- `averageTimeToApprovalHours = AVG(approvedAt − submittedAt)` over rows where both timestamps exist, rounded to two decimals or `null` when no sample exists. Calculated in SQL, filtered on `createdAt`.

### 2.4 Fulfillment metrics

Sources: `Issuance.status`, `IssuanceItem.unitId`, `Transfer.status`, `Transfer.sourceFacilityId`, `Transfer.destinationFacilityId`, all filtered on `createdAt`.

- Issuances: `totalIssuances`, `byStatus` (`created`, `confirmed`, `cancelled`), `confirmedUnits` and `cancelledUnits` (distinct units, so repeated item references cannot inflate counts), `duplicateUnitReferences` (confirmed item rows − distinct confirmed units; expected `0`), `confirmationRate = confirmed / total` or `0`.
- Transfers: `totalTransfers`, `completedTransfers` (`received`), `inTransitTransfers`, `rejectedTransfers`, `cancelledTransfers`, and `byStatus` (`requested`, `approved`, `packed`, `dispatched`, `inTransit`, `received`, `rejected`, `cancelled`). A transfer is in scope when either its source or destination facility is in scope.

### 2.5 Expiring inventory view

- Deterministic `expiresAt` query only; no statistical forecast.
- `days` default `30`, range `0..365`; `limit` default `50`, range `1..200`; `offset >= 0`.
- Ordered by `expiresAt ASC, id ASC`; response includes `pagination { total, limit, offset, hasMore }`.
- Only `AVAILABLE` and `QUARANTINED` units are eligible.

---

## 3. CSV Export Endpoints

All exports require the existing `report.export` permission via `@RequireAnywhere('report.export')`. The controller is throttled to 30 requests per minute per client.

| Endpoint | Headers (in order) |
|---|---|
| `GET /api/v1/reports/donations` | `donation_code,state,blood_group,volume_ml,collected_at,created_at,facility_code` |
| `GET /api/v1/reports/inventory` | `unit_code,component_code,component_name,blood_group,state,volume_ml,collected_at,expires_at,created_at,facility_code` |
| `GET /api/v1/reports/requests` | `request_code,status,urgency,units_requested,units_reserved,units_issued,required_by_at,created_at,fulfilled_at,facility_code` |
| `GET /api/v1/reports/issuances` | `issuance_code,status,item_count,created_at,issued_at,confirmed_at,cancelled_at,facility_code` |
| `GET /api/v1/reports/transfers` | `transfer_code,status,item_count,source_facility_code,destination_facility_code,requested_at,dispatched_at,received_at,created_at` |

**Response contract**:

- `Content-Type: text/csv; charset=utf-8`
- `Content-Disposition: attachment; filename="<dataset>-report-YYYYMMDD.csv"`
- `Cache-Control: no-store`
- `X-Report-Row-Count: <number>`
- Body is CRLF-delimited with a trailing CRLF; the header row is always present (empty result → header only, row count `0`).

**Safety controls**:

- **PII minimisation**: no donor names/emails, patient reference codes, operational notes, destination references, or free-text reasons. Only operational identifiers, codes, states, counts, and timestamps.
- **Bounded results**: at most `10,000` rows per export. Queries fetch `10,001`; exceeding the cap returns `422 REPORT_EXPORT_TOO_LARGE` rather than truncating silently.
- **CSV injection**: string cells beginning with `=`, `+`, `-`, `@`, TAB, or CR are prefixed with an apostrophe so spreadsheet tools treat them as text.
- **RFC 4180 escaping**: cells containing commas, quotes, CR, or LF are quoted and embedded quotes doubled.
- **Deterministic order**: `createdAt ASC, id ASC` for stable output.
- **Audit**: each successful export writes one `REPORT_EXPORTED` event (`targetType: 'Report'`) with `dataset`, `rowCount`, ISO `startDate`/`endDate`, organization/facility attribution where available, request ID, IP, and user agent. The audit payload contains no PII.
- Exports are read-only and never mutate domain rows.

---

## 4. Date Range and Scope Semantics

Date filters use inclusive UTC boundaries:

- Date-only `startDate` → `T00:00:00.000Z`; date-only `endDate` → `T23:59:59.999Z`, so a single calendar day is fully covered for every client.
- Both omitted → last `30` days ending now.
- Only `startDate` → start through now.
- Only `endDate` → `30` days before end through end.
- Both present → validated `start <= end`.
- Maximum span `366` days; larger spans are rejected rather than truncated.
- Empty, malformed, reversed, or oversized values return `400 REPORT_DATE_RANGE_INVALID`.
- Date filtering uses `createdAt` for every dataset, so period metrics and exports share one definition.

Scope rules:

- `ReportingScopeService.resolve(actor, permission)` returns a global scope when the actor holds the permission globally, otherwise the facilities where the actor holds it.
- No report permission anywhere → `403 FORBIDDEN` (the guard normally blocks first; the service check is defence in depth).
- A requested `facilityId` outside scope → `404 REPORT_SCOPE_NOT_FOUND`.
- Global actors may request any facility or omit the filter to see all.

---

## 5. Authorization

- Reuses the existing catalogue permissions `report.read` and `report.export` (category `reports`); no new permission strings or migrations.
- Seeded roles holding both: `PLATFORM_SUPER_ADMIN` (all permissions), `PLATFORM_ADMIN`, `FACILITY_MANAGER`, `AUDITOR` (global read/export). `LAB_STAFF`, `HOSPITAL_STAFF`, and `DONOR` intentionally do not hold report permissions.
- Facility scope is permission-driven, not role-name-driven: any facility membership whose role grants the permission is in scope.
- Every protected route is guarded server-side by the global auth guard plus `@RequireAnywhere`; unauthenticated requests return `401`, authorized-but-unpermitted requests return `403`.
- Analytics are read-only; export is the only reporting action that writes (an audit event).

---

## 6. Implementation Order and Status

| Step | Scope | Status |
|---|---|---|
| 7.1 Metric contracts | Pure domain functions, formulas traceable to model fields | Complete |
| 7.2 Inventory dashboard | `/analytics/inventory`, inventory block in `/analytics/summary` | Complete |
| 7.3 Donation metrics | `/analytics/donations`, donation block in `/analytics/summary` | Complete |
| 7.4 Request metrics | `/analytics/requests`, request block in `/analytics/summary` | Complete |
| 7.5 Fulfillment metrics | `/analytics/fulfillment`, fulfillment block in `/analytics/summary` | Complete |
| 7.6 Expiration view | `/analytics/expiring` (deterministic, paginated) | Complete |
| 7.7 Reporting/exports | Five CSV exports with bounds, escaping, PII minimisation, audit | Complete |
| 7.8 Analytics authorization | `report.read` / `report.export`, facility scope, 404 masking, regression tests | Complete |

---

## 7. Testing Strategy and Evidence

| Test type | Coverage |
|---|---|
| Pure unit tests | Date-range normalization, CSV escaping/formula injection/row cap, inventory/donation/request/issuance/transfer metric functions, scope resolution |
| Integration/E2E | Real HTTP sessions, cookies, RBAC guards, Prisma fixtures on isolated PostgreSQL |
| Authorization | 401 unauthenticated, 403 without permission, 404 out-of-scope masking, global auditor visibility |
| Isolation | Facility and organization separation for analytics and every export |
| Date boundaries | Inclusive UTC day, invalid/reversed/oversized/empty ranges |
| CSV contract | Headers, CRLF, quoting, formula neutralisation, PII absence, empty dataset, row-count header |
| Read-only guarantee | Domain row counts unchanged after analytics calls |
| Audit | One `REPORT_EXPORTED` event per export, attribution, no PII |
| Regression | Phases 0–6 unit and E2E suites |

**Verified evidence (2026-11-13, isolated PostgreSQL `localhost:5433/hemavault_test`, container `hemavault-test-db`, postgres:16)**:

- Reporting unit: 8 files / 42 tests pass.
- `analytics-reporting.e2e-spec.ts`: 24/24 pass.
- Full unit: 36 files / 251 tests pass.
- Full E2E: 13 files / 192 tests pass.
- `prisma validate`: valid; `prisma migrate status`: 9 migrations, schema up to date.
- API typecheck clean, API `nest build` success, web `tsc --noEmit` + `vite build` success.
- Targeted ESLint/Prettier clean for reporting files, the new E2E suite, and `app.module.ts`.
- Full-repo lint/format retain pre-existing baseline failures outside Phase 7 (documented in `PROGRESS.md`).

---

## 8. Acceptance Criteria

Phase 7 is complete when:

- [x] All eight step deliverables are implemented with correct, traceable calculations.
- [x] Facility-scoped authorization works on every analytics and export endpoint.
- [x] CSV exports are bounded, escaped, PII-minimised, and audited.
- [x] Unit and integration tests pass with no Phase 0–6 regressions.
- [x] TypeScript strict mode is clean.
- [x] API and web production builds succeed.
- [x] `PROGRESS.md`, this plan, and the completion/closure reports are updated.
- [x] `DECISIONS.md` records ADR-050.
- [x] No new tables or migrations were introduced.

---

## 9. Non-Goals and Known Limitations

**Non-goals** (explicitly out of scope):

- No `AnalyticsEvent` table — the existing audit trail is reused.
- No `MetricSnapshot` or cache table — metrics are computed on demand.
- No `ReportConfiguration` table.
- No clinical value invention, eligibility inference, shelf-life invention, or predictive forecasting.
- No donor/patient PII in exports.
- No Supabase deployment for tests; isolated local PostgreSQL only.
- No operator dashboard UI; Phase 8 owns the UI.

**Known limitations**:

- Analytics are on-demand aggregate queries; there is no caching or pre-aggregation layer yet.
- Exports buffer the CSV in memory; they are not streamed.
- The expiring view is deterministic and shows a point-in-time window, not a trend forecast.
- Reporting roles are global or facility-scoped; there is no organization-scoped report role.
- Full-repository lint/format checks remain red on pre-existing Phase 0–6 issues; Phase 7 files pass targeted checks.

---

*Phase 7 plan aligned to the shipped implementation. See ADR-050 for the binding decisions.*
