# V2.2 Documentation Changelog: V2.1 → V2.2 Harmonization

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Last Updated:** 2026-11-21  
**Scope:** File-by-file record of modifications, additions, and harmonization updates made across the Universal Business Management SaaS specification suite.

---

## 1. Document Changelog Summary

| # | Document Name | Primary Corrections Addressed | Summary of Major Changes |
|---|---|---|---|
| 1 | `REQUIREMENTS_CONFLICT_REGISTER.md` | CR-01 to CR-21, BD-01 to BD-09, UD-01 to UD-05 | Promoted to v2.2; mapped all 21 Critical Corrections and 9 Confirmed Business Decisions; added Section 5 formalizing 5 Unresolved Decisions with explicit status tags. |
| 2 | `PROJECT_REQUIREMENTS.md` | CR-01 to CR-06, CR-13, BD-01 to BD-07 | Integrated canonical integer scaling and cost micros contract; added 9 fully worked, end-to-end mathematical examples; formalized purchase receiving and return lifecycles; updated gross margin definition. |
| 3 | `DATABASE_SCHEMA.md` | CR-01 to CR-07, CR-09, CR-12, CR-18 | Standardized all schema fields to Scale 2 (`amountMinor`), Scale 4 (`quantityScaled`), and Scale 6 (`costMicros`); added `purchase_receipts`, `valuation_adjustments`, `reconciliation_tasks`, and `tombstones` collections; added BigInt serialization constraints. |
| 4 | `ARCHITECTURE.md` | CR-01, CR-08, CR-10, CR-11, CR-14, CR-15, CR-19 | Formalized transaction capacity limits with mathematical proof (50 lines = 103 reads / 155 writes); added BigInt arithmetic engine contract; added cross-platform storage adapter requirements; detailed printer service. |
| 5 | `OFFLINE_FIRST_DESIGN.md` | CR-07, CR-08, CR-09, CR-10, CR-11, BD-05 | Defined 8-state outbox finite state machine; detailed cash discrepancy resolution protocol; defined composite cursor delta sync (`updatedAt ASC, documentId ASC`); added 90-day tombstone retention and safe account switching. |
| 6 | `SECURITY_ARCHITECTURE.md` | CR-08, CR-15, CR-16, BD-08 | Established default-deny rule architecture; provided exhaustive security rules covering all 18 collections/subcollections; enforced database-backed tenant membership checks; secured Firebase Storage paths. |
| 7 | `FIRESTORE_COST_BUDGET.md` | CR-17, CR-19, CR-20 | Re-anchored pricing strictly to Asia-South1 (Mumbai); eliminated pooling assumption for daily free quotas; provided detailed operational read/write breakdowns per tenant size; added emulator cost harness. |
| 8 | `ARCHITECTURE_DECISIONS.md` | ADR-001 to ADR-022, CR-01 to CR-21, BD-01 to BD-09 | Expanded ADR catalog to 22 formal Architecture Decision Records covering every critical architectural pattern, schema design, and operational constraint. |
| 9 | `DEVELOPMENT_ROADMAP.md` | CR-20, CR-21, BD-01 to BD-09 | Formalized Wave 0 through Wave 8 with measurable acceptance criteria; introduced Wave 3 Server-Side Contract Rule; added Wave 4 Network Interruption Suite; anchored test coverage matrix. |

---

## 2. Detailed Modifications by File

### 2.1 `REQUIREMENTS_CONFLICT_REGISTER.md`
- **Header & Metadata:** Promoted document status to Version 2.2 with explicit audit pending note.
- **Section 3 (Confirmed Business Decisions):** Consolidated decisions BD-01 through BD-09 into authoritative statements with cross-document references.
- **Section 4 (Resolved Technical Conflicts):** Added complete analysis and resolution for all 21 Critical Corrections (CR-01 through CR-21).
- **Section 5 (Unresolved Decisions):** Added formal register of UD-01 through UD-05, tagging each with either `OPEN — REQUIRES APPROVAL` or `OPEN — REQUIRES VERIFICATION`.

### 2.2 `PROJECT_REQUIREMENTS.md`
- **Section 1 (System Scope & Scope Boundaries):** Aligned scope with BD-01 through BD-09. Confirmed PDF/system printing for V1 and deferred ESC/POS thermal printing to V2.
- **Section 2 (Canonical Financial Precision Contract):** Standardized currency to minor units ($10^2$), quantity to scaled units ($10^4$), and unit cost to micro-currency ($10^6$). Defined line-item Half-Up deterministic rounding formula. Added rational fraction specification for multi-unit conversions.
- **Section 2.2 (Reconciled Worked Numerical Examples):** Provided 9 comprehensive, exact arithmetic examples covering standard sales, tiered multi-line sales, fractional unit sales, stock receiving at varying costs, purchase returns with MAC variance, sales returns with COGS reversal, offline cash conflict resolution, and gross margin calculations.
- **Section 3 (Purchase & Inventory Lifecycle):** Formalized 4-stage purchase receiving workflow (`DRAFT` $\rightarrow$ `ORDERED` $\rightarrow$ `PARTIALLY_RECEIVED` $\rightarrow$ `RECEIVED`). Physical stock and MAC mutate strictly via `purchase_receipts`.
- **Section 4 (Sales & Invoicing Workflow):** Codified two-tier numbering (provisional `PROV-...` vs final server sequential `INV-...`). Added cumulative return limits ($\sum Q_{\text{ret}} \le Q_{\text{orig}}$). Corrected gross margin calculation to $\text{Net Revenue} - \text{COGS}$.

### 2.3 `DATABASE_SCHEMA.md`
- **Collection Standards:** Renamed legacy table names to canonical snake_case collection names. Added tenant root path `/businesses/{businessId}/`.
- **Field-Level Integer Standardization:** Replaced all float types with integer scaling across all documents.
- **New Collections Added:**
  - `purchase_receipts`: Subcollection of purchases capturing individual delivery receipts.
  - `valuation_adjustments`: Audit ledger recording variance between return price and current MAC.
  - `reconciliation_tasks`: Actionable queue for store managers resolving rejected offline cash sales.
  - `tombstones`: Audit trail of deleted documents for delta synchronization.
- **Technical Invariants:** Added BigInt serialization warnings prohibiting raw BigInt storage in Firestore. Added 1MB document size limits and byte budgeting calculations.

### 2.4 `ARCHITECTURE.md`
- **Section 3.1 (Transaction Capacity Proof):** Added rigorous mathematical analysis proving a 50-line order generates at most 103 reads and 155 writes, well within Firestore's 500-operation and 10MB transaction limits.
- **Section 3.3 (Mathematical Precision Engine):** Defined TypeScript contract for `MathEngine` utilizing native `BigInt` for intermediate multiplications, preventing JavaScript floating-point corruption.
- **Section 5 (Storage & Testing Matrix):** Established cross-platform abstraction isolating SQLite (iOS/Android) and IndexedDB (Web) behind a common reactive repository interface. Added automated test harness spanning Node, Browser, Android Emulator, and iOS Simulator.
- **Section 7 (Printing Architecture):** Documented OS-level PDF rendering and system print dialog integration for V1.

### 2.5 `OFFLINE_FIRST_DESIGN.md`
- **Section 2 (Transaction Generation):** Enforced client-generated UUIDs and provisional reference identifiers.
- **Section 3 (Outbox State Machine):** Defined 8 formal outbox states (`PENDING`, `SYNCING`, `SERVER_CONFIRMED`, `REJECTED_STOCK_EXHAUSTED`, `REJECTED_VALIDATION_FAILED`, `REJECTED_CONFLICT`, `RECONCILIATION_REQUIRED`, `TERMINAL_ERROR`).
- **Section 3.3 (Cash Rejection Reconciliation Protocol):** Established step-by-step workflow for handling rejected offline cash transactions without creating negative stock.
- **Section 4 (Delta Synchronization):** Specified composite index cursor `(updatedAt ASC, documentId ASC)` using server timestamps. Added 90-day tombstone retention and fallback full-baseline sync.
- **Section 5 (Multi-User Device Switching):** Implemented database partition purge and key clearing on user logout to prevent cross-tenant data leakage.

### 2.6 `SECURITY_ARCHITECTURE.md`
- **Section 1 & 2 (Architecture & Foundation):** Established default-deny rule model (`read, write: if false;`).
- **Section 3 (Comprehensive Security Rules):** Authored full, syntactically correct security rules covering all 18 collections and subcollections. Enforced database-backed active tenant membership validation (`isBusinessMember(businessId)`).
- **Section 4 (Firebase Storage Security):** Secured storage buckets under `/businesses/{businessId}/...` paths, restricting upload size to 5MB and allowing only images and PDFs.
- **Section 5 (App Check & Perimeter Security):** Specified Firebase App Check enforcement with Play Integrity (Android), DeviceCheck (iOS), and reCAPTCHA Enterprise (Web).

### 2.7 `FIRESTORE_COST_BUDGET.md`
- **Section 1 & 2 (Regional Pricing Baseline):** Re-anchored all cost models exclusively to Asia-South1 (Mumbai) prices: \$0.06/100K reads, \$0.18/100K writes, \$0.02/100K deletes, \$0.18/GB-month storage.
- **Section 3 (Daily Free Quota Modeling):** Eliminated multi-tenant free quota pooling assumption. Modeled free tiers as fixed project-level offsets applied once per day across the entire Firebase project.
- **Section 4 & 5 (Cost Models & Emulators):** Modeled Small (50 ops/day), Medium (200 ops/day), and High-Volume (500 ops/day) retail profiles. Added CI/CD automated Firestore emulator read/write counting harness to guard against query regressions.

### 2.8 `ARCHITECTURE_DECISIONS.md`
- **Complete ADR Harmonization:** Expanded architectural decisions to 22 formal ADR records (ADR-001 through ADR-022) with context, decision, consequences, and compliance verification criteria for all 21 Critical Corrections and 9 Confirmed Business Decisions.

### 2.9 `DEVELOPMENT_ROADMAP.md`
- **Wave Restructuring:** Refined Waves 0 through 8 to incorporate strict quality gates.
- **Wave 0 (Tooling & Architecture Spike):** Dedicated to arithmetic precision test harness, multi-platform SQLite/IndexedDB validation, and emulator budget verification.
- **Wave 3 (Server Contract Rule):** Mandated that no client UI may be considered complete until server-side transaction functions, invariant validation, and failure simulations pass 100% of automated tests.
- **Wave 4 (Network Interruption Suite):** Added mandatory battery of 15 automated network drop, timeout, kill-switch, and concurrent sync tests prior to marking offline sync complete.
- **Section 4 (Multi-Environment Quality Matrix):** Established automated test matrix executed across Unit, Integration, E2E, and Mobile emulation environments.
