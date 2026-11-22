# Universal Business Management SaaS — Development Roadmap (Canonical V1)

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Execution Standard:** Strict GSD Wave Protocol (SPEC → PLAN → EXECUTE → VERIFY → COMMIT).  
**Governance Invariant:** No Wave starts without preceding Wave empirical verification passing with captured proof.

---

## 1. Roadmap Overview & Execution Methodology

The project adheres strictly to the **GSD Wave Protocol**:
- **Scope Containment**: V1 includes only confirmed features. Barcode scanning, barcode generation/printing, product matrix variants, full double-entry accounting, general ledger, staff accounts, multi-branch UI, and multiple businesses UI are **strictly deferred to V2**.
- **Real Storage Engine Validation**: All storage adapter tests must run against real SQLite (`@capacitor-community/sqlite` with `jeep-sqlite` WASM engine) and real IndexedDB (browser engine). Mock-only test evidence is forbidden.
- **Critical Architecture Invariant**: **Server operation contracts for returns, payments, allocations, refunds, and reversals MUST be designed and implemented in Wave 3**, even if their full client UI screens are completed in Wave 6.
- **Empirical Verification Gate**: No wave begins until its predecessor has passed all empirical verification criteria with captured command output, screenshots, or test results. Code coverage and contract coverage are reported as separate metrics.

---

## 2. Phase Breakdown & Wave Dependency Graph

```
Wave 0: Foundation, Real Storage Drivers & Firebase Emulators
   └── Wave 1: Master Data, Precision Math & Units Engine
        └── Wave 2: Product Catalog, Batch/Expiry & MAC Engine
             └── Wave 3: Server Functions, Atomic Transactions, Ledgers & Security Rules
                  └── Wave 4: Resilient Outbox, Delta Sync & 8-Scenario Interruption Suite
                       └── Wave 5: High-Speed POS Search, Billing & Customer Dues
                            └── Wave 6: Purchases, Payables, Returns & Allocations UI
                                 └── Wave 7: Daily Summary Dashboard, Operational Reports & Bengali i18n
                                      └── Wave 8: Multi-Platform Hardening & Cost Instrumentation
```

---

### Wave 0: Foundation, Real Storage Drivers & Firebase Emulators
- **Scope**: Development workspace setup, Firebase Emulator Suite configuration, Ionic 8 / Angular 19 standalone scaffolding, and the `IStorageAdapter` port with real SQLite and IndexedDB drivers.
- **Dependencies**: None.
- **Deliverables**:
  1. Scaffold Ionic 8 / Angular 19 standalone application with Capacitor 7.
  2. Configure Firebase Emulator Suite (Firestore, Functions, Auth, Storage) on local ports.
  3. Implement `IStorageAdapter` interface with:
     - `CapacitorSqliteStorageAdapter` using `@capacitor-community/sqlite` + `jeep-sqlite` WASM for test runner.
     - `DexieIndexedDbStorageAdapter` using `dexie` for real browser runner and `fake-indexeddb` for supplementary CI checks.
  4. Build real database automated test suite verifying identical behavior across both engines (transactions, compound queries, upserts).
- **Technical Assumptions**: Node.js v22.x LTS, Chrome/Chromium headless runner for IndexedDB, WebAssembly support for SQLite WASM.
- **Automated & Integration Tests**:
  - `storage-contract.spec.ts`: Executes identical CRUD, batch put, query criteria, and transaction rollback tests against SQLite WASM and browser IndexedDB.
- **Failure Scenarios Tested**: Transaction rollback upon mid-operation throw; database locked concurrency contention; schema creation failure.
- **Evidence Requirements**: Command output of `npm run test` demonstrating 100% contract test pass across both drivers; emulator startup logs.
- **Exit Criteria**: All storage contract tests pass on real SQLite WASM and browser IndexedDB; Firebase Emulators start cleanly.
- **Explicit Non-Goals**: No production Firebase project creation; no application UI implementation.

---

### Wave 1: Master Data, Precision Math & Units Engine
- **Scope**: Business profile setup, dynamic category tree, custom fields schema, `FixedPointMath` utility with BigInt arithmetic, and the multi-unit conversion engine.
- **Dependencies**: Wave 0.
- **Deliverables**:
  1. Implement Business Profile & Industry Presets (Pharmacy, Grocery, Retail, Hardware, etc.).
  2. Implement `FixedPointMath` utility: Integer minor units for money (scale 2), scaled integers for quantities (scale 4), cost micros (scale 6), intermediate `BigInt` multiplication, and line-item Half-Up rounding.
  3. Implement Category Tree with parent-child hierarchy.
  4. Implement Unit of Measure (UOM) engine supporting immutable base units, secondary units, and constant conversion factors ($1 \text{ Secondary} = K \times \text{Base Unit}$). Include fixed rational representation ($K_{\text{num}} / K_{\text{den}}$) for repeating fractions.
  5. Build dynamic custom product fields schema builder.
- **Technical Assumptions**: JavaScript `BigInt` available natively; line-item Half-Up rounding deterministic.
- **Automated & Integration Tests**:
  - `fixed-point-math.spec.ts`: 10,000 randomized operations testing precision, BigInt intermediate scaling, and overflow boundaries.
  - `unit-conversion.spec.ts`: Conversions across fractional, bulk, and repeating rational units ($1/3$ dozen, $2.5$ boxes).
- **Failure Scenarios Tested**: Division by zero; integer overflow past safe range; negative conversion factors; circular parent-child category references.
- **Evidence Requirements**: Test runner output showing 100% test pass on math and conversion suites.
- **Exit Criteria**: Zero precision loss or float drift across 10,000 math operations; unit conversion matrix fully verified.
- **Explicit Non-Goals**: No product catalog UI; no stock balances.

---

### Wave 2: Product Catalog, Batch/Expiry & MAC Valuation Engine
- **Scope**: Product master catalog management, configurable batch & expiry tracking, and the pure Moving Average Cost (MAC) domain calculator.
- **Dependencies**: Wave 1.
- **Deliverables**:
  1. Implement Product CRUD (Name, SKU, category, units, prices, rack location) with soft archival (`isActive: false`, `isArchived: true`).
  2. Implement Configurable Batch & Expiry sub-module with FEFO (First Expired, First Out) ordering.
  3. Build pure domain calculator for Moving Average Cost (MAC):
     $$\text{New MAC} = \frac{(Q_{\text{current}} \times C_{\text{current}}) + (Q_{\text{inward}} \times C_{\text{inward}})}{Q_{\text{current}} + Q_{\text{inward}}}$$
  4. Implement complete 11-event MAC lifecycle rules (initial purchase, subsequent purchase, sale, good return, damaged return, write-off, positive adjustment, negative adjustment, purchase return, zero stock reset, receiving correction).
- **Technical Assumptions**: Product-level MAC is authoritative; batch-level cost history is informational.
- **Automated & Integration Tests**:
  - `mac-calculator.spec.ts`: Test edge cases: initial purchase, subsequent purchase at varying prices, zero stock division reset, fractional quantities.
  - `batch-fefo.spec.ts`: Auto-suggests earliest expiry batch; rejects expired batches for sale.
- **Failure Scenarios Tested**: Zero remaining stock division; negative stock adjustment attempted on zero balance; expired batch selection attempt.
- **Evidence Requirements**: Test runner output verifying all 11 MAC lifecycle scenarios.
- **Exit Criteria**: 100% MAC unit test pass with zero division errors; product soft-archival preserves historical integrity.
- **Explicit Non-Goals**: No barcode scanning; no matrix variants.

---

### Wave 3: Server Functions, Atomic Transactions, Ledgers & Security Rules
- **Scope**: Implement Cloud Functions v2 for all transaction processing, single atomic transactions with payload hashing, server-side membership validation, and multi-tenant security rules.
- **CRITICAL DEPENDENCY RULE**: Server operation contracts for **Returns, Payments, Allocations, Refunds, and Reversals MUST be designed and implemented in this wave**, even if their full client UI screens are completed in Wave 6.
- **Dependencies**: Wave 2.
- **Deliverables**:
  1. Author Cloud Functions v2 callable endpoints (`submitSale`, `submitPurchase`, `submitReturn`, `submitPayment`, `adjustStock`).
  2. Implement **Single Atomic Firestore Transaction with Payload Hash Check**:
     - Check `businesses/{businessId}/members/{callerUid}` inside transaction.
     - Check `idempotency_keys/{clientOperationId}`. If present, compare `payloadHash`. If match, return cached receipt; if mismatch, abort with `IDEMPOTENCY_PAYLOAD_MISMATCH`.
     - Validate authoritative stock. **If stock < requested quantity, abort and return `STOCK_INSUFFICIENT_CONFLICT`**.
     - Allocate server-confirmed sequential invoice number (`INV-YYYY-000000`).
     - Atomically write stock ledger, balance projections, invoice, payment allocations, and idempotency key.
     - **No intermediate `IN_PROGRESS` lease writes**.
  3. Implement subledger business records (Purchases, Sales, Returns, Payments, and customer/supplier balance projections).
  4. Deploy and verify `firestore.rules` preventing direct client writes to ledgers, invoices, balances, and server-managed product fields.
- **Technical Assumptions**: Firestore transaction limit of 500 operations; 50-line sale consumes max 258 operations $\ll 500$.
- **Automated & Integration Tests**:
  - `idempotency.spec.ts`: Resubmitting identical `clientOperationId` returns cached receipt without duplicating stock or financial records. Submitting modified payload with reused ID fails with `IDEMPOTENCY_PAYLOAD_MISMATCH`.
  - `stock-invariants.spec.ts`: Selling 5 units when stock is 4 fails with `STOCK_INSUFFICIENT_CONFLICT`, leaving server stock unchanged.
  - `security-rules.spec.ts`: Direct client writes to `stock_balances`, `stock_ledger`, or `invoices` fail with `PERMISSION_DENIED`.
- **Failure Scenarios Tested**: Tenant mismatch; deactivated user membership; duplicate submission; payload hash tampering; negative stock attempt.
- **Evidence Requirements**: Firebase Emulator test suite logs capturing atomic rollback and idempotency cache hit.
- **Exit Criteria**: Idempotency verified; negative stock strictly blocked server-side; default-deny security rules 100% enforced.
- **Explicit Non-Goals**: No client UI implementation.

---

### Wave 4: Resilient Outbox, Delta Sync & 8-Scenario Interruption Suite
- **Scope**: Durable local outbox queuing, typed error retries, composite cursor delta sync, and the mandatory 8-scenario interruption test suite.
- **Dependencies**: Wave 3.
- **Deliverables**:
  1. Implement local `sync_queue` table in SQLite and IndexedDB with persisted `clientOperationId` and `payloadHash`.
  2. Implement Outbox Sync Worker with typed error handling across 8 formal states (`LOCAL_PENDING`, `SYNCING`, `SERVER_CONFIRMED`, `TRANSIENT_BACKOFF`, `AUTH_REQUIRED`, `PERMISSION_BLOCKED`, `REJECTED_CONFLICT`, `MANUAL_REVIEW`).
  3. Implement Lifecycle Sync Triggers: Best-effort background sync + guaranteed sync attempts on **App Resume** and **App Launch**.
  4. Implement Inbound Delta Sync:
     - Composite ordering `(updatedAt ASC, __name__ ASC)`.
     - Cursor pagination with 90-day soft-delete tombstones.
     - Long-offline recovery: Full baseline snapshot sync if offline $> 90$ days.
     - 5-second safe overlap window.
     - Cursor persisted only after local commit.
  5. Build the **Mandatory 8 Interruption Tests**:
     - Scenario 1: App crash during local outbox commit.
     - Scenario 2: App crash during server HTTP sync.
     - Scenario 3: Internet disconnect during server request.
     - Scenario 4: Duplicate retry after network timeout.
     - Scenario 5: Account switching with pending unsynced operations.
     - Scenario 6: Concurrent offline sales of identical stock from two devices.
     - Scenario 7: Server stock conflict rejection handling with cash collection evidence preservation.
     - Scenario 8: Authentication expiry mid-sync.
- **Technical Assumptions**: At-least-once delivery with idempotent local upsert; pending local data is never deleted before server acknowledgement.
- **Automated & Integration Tests**:
  - `interruption-suite.spec.ts`: Simulates network cuts, process kill signals, and simulated crashes across all 8 scenarios.
  - `delta-sync.spec.ts`: Tests composite pagination across identical timestamps and verifies 90-day tombstone expiration.
- **Failure Scenarios Tested**: Network timeout mid-sync; account switch with unsynced sales; stock conflict rejection with collected cash.
- **Evidence Requirements**: Test report showing all 8 interruption scenarios passing with zero data loss.
- **Exit Criteria**: All 8 interruption tests pass completely in automated test runner against real local storage and Firebase Emulator.
- **Explicit Non-Goals**: No production network deployment.

---

### Wave 5: High-Speed POS Search, Billing & Customer Dues
- **Scope**: High-speed touch POS register driven by indexed search, partial payments, customer credit limit warnings, and two-tier invoice generation.
- **Dependencies**: Wave 4.
- **Deliverables**:
  1. Build POS checkout register optimized for touch and rapid indexed text search (sub-100ms response by Name, SKU, Category).
  2. Implement two-tier invoicing: Print/display local provisional receipt (`PROV-...`) with `"Provisional (Local - Unconfirmed)"` badge until server confirmation.
  3. Implement Customer Due visibility and credit limit warning banners (no hard blocking).
  4. Implement Line item discounts, cart-level discounts, and multi-unit switcher.
  5. Implement Receipt printing engine (Web/OS system print dialog and PDF generation). (ESC/POS thermal printing deferred to V2).
- **Technical Assumptions**: Search queries executed against local indexed SQLite/IndexedDB tables; printable PDF rendered via `jspdf`.
- **Automated & Integration Tests**:
  - `pos-checkout.spec.ts`: Sub-100ms search benchmark; line discount math; cart discount distribution.
  - `invoice-numbering.spec.ts`: Verifies provisional reference generation and subsequent server sequence assignment.
- **Failure Scenarios Tested**: Rapid checkout queue; offline checkout; credit limit warning trigger.
- **Evidence Requirements**: End-to-end checkout execution video/screenshot under 3 seconds total duration.
- **Exit Criteria**: POS search responds in < 100ms; provisional receipts clearly marked; server assigns sequential numbers upon sync.
- **Explicit Non-Goals**: No camera barcode scanning; no thermal printer hardware drivers.

---

### Wave 6: Purchases, Payables, Returns & Allocations UI
- **Scope**: Complete supply chain cycle with purchase receiving lifecycle, supplier payables, return debit/credit notes, and payment allocation UI.
- **Dependencies**: Wave 5.
- **Deliverables**:
  1. Build Purchase Inward Entry screen with receiving lifecycle (`DRAFT`, `ORDERED`, `PARTIALLY_RECEIVED`, `RECEIVED`, `CANCELLED`). Freight excluded from MAC.
  2. Implement Supplier Directory and Supplier Payable account statement.
  3. Implement Purchase Returns (Debit Note) with supplier credit at purchase cost, inventory carrying value deduction at MAC, and variance tracking in `valuation_difference_minor`.
  4. Implement Sales Returns (Credit Note) with mandatory invoice line reference, cumulative return limit validation ($\sum Q_{\text{ret}} \le Q_{\text{orig}}$), stock disposition (`GOOD`, `DAMAGED`, `EXPIRED`, `INSPECTION_REQUIRED`), and original `unitCostAtSaleMicros` COGS reversal.
  5. Implement Payments & Payment Allocation screen (allocating payments to specific invoices/purchases without exceeding due balances).
  6. Build Physical Stock Audit & Adjustment screen with discrepancy reason codes.
- **Technical Assumptions**: Payment allocation cannot exceed invoice due balance; cumulative returns cannot exceed sold quantity.
- **Automated & Integration Tests**:
  - `purchase-receiving.spec.ts`: Partial receiving lifecycle; stock increases only on physical receipt.
  - `returns-reconciliation.spec.ts`: Sales return cumulative limits; purchase return dual-value accounting.
  - `payment-allocation.spec.ts`: Prevents over-allocation; excess payment creates unallocated advance.
- **Failure Scenarios Tested**: Attempt to return more than purchased; attempt to allocate payment beyond invoice balance; partial receipt cancellation.
- **Evidence Requirements**: Test runner output verifying purchase receiving, return limits, and payment allocations.
- **Exit Criteria**: Dual-value purchase return accounting verified; cumulative return limits enforced; payment allocations reconciled.
- **Explicit Non-Goals**: No freight landing allocation into MAC.

---

### Wave 7: Daily Summary Dashboard, Operational Reports & Bengali i18n
- **Scope**: Derived summary dashboard, operational reporting suite with basic CSV and PDF exports, and English + Bengali bilingual localization.
- **Dependencies**: Wave 6.
- **Deliverables**:
  1. Build Dashboard KPI cards reading from single `daily_summaries/YYYY-MM-DD` documents with local cache freshness indicator.
  2. Implement Operational Reports Suite (Sales Register, Purchase Register, Stock Ledger, Customer Due Aging) with **Basic CSV and Printable PDF export**.
  3. Implement **Estimated Gross Margin Report** (Revenue - Line Discounts - COGS based on recorded MAC snapshot), explicitly labeled as an operational estimate.
  4. Integrate `@ngx-translate/core` with complete English and Bengali dictionaries.
  5. Implement Bengali Unicode font embedding for PDF exports.
- **Technical Assumptions**: Dashboard reads from derived pre-aggregated projections; reports export directly on client.
- **Automated & Integration Tests**:
  - `dashboard-reconciliation.spec.ts`: Verifies daily summary counters match sum of individual transactions after sales, purchases, and returns.
  - `report-export.spec.ts`: Generates CSV and PDF exports and validates data accuracy.
  - `i18n-localization.spec.ts`: Validates 100% dictionary key coverage for English and Bengali.
- **Failure Scenarios Tested**: Dashboard load during high write contention; missing translation keys; large report export pagination.
- **Evidence Requirements**: Sample CSV and PDF report outputs; Bengali UI screenshots.
- **Exit Criteria**: Dashboard loads with 1 document read; reports export cleanly to CSV and PDF; Bengali UI renders with correct ligatures.
- **Explicit Non-Goals**: No statutory accounting P&L; no external BI tool connectors.

---

### Wave 8: Multi-Platform Hardening & Cost Instrumentation
- **Scope**: Validate Asia-South1 Firestore cost instrumentation, build native Capacitor packages, and execute final audit.
- **Dependencies**: Wave 7.
- **Deliverables**:
  1. Run automated Cost Instrumentation test harness measuring reads and writes per operation against the ₹1,000 budget target.
  2. Configure Capacitor Android project with SQLCipher encryption.
  3. Configure Capacitor iOS project with Keychain integration.
  4. Build Web PWA distribution bundle with service worker offline caching.
- **Technical Assumptions**: Asia-South1 regional rates apply; SQLCipher provides hardware-backed native mobile encryption.
- **Automated & Integration Tests**:
  - `cost-instrumentation.spec.ts`: Measures actual Firestore reads/writes per transaction under simulated load (confirms 3-item sale $\le 5$ reads, $\le 11$ writes).
  - `native-build.spec.ts`: Confirms clean native Android APK and iOS build compilation.
- **Failure Scenarios Tested**: Database encryption key rotation failure; memory exhaustion under 1,000 offline cached transactions.
- **Evidence Requirements**: Cost instrumentation measurement report; native Android APK build artifact.
- **Exit Criteria**: Cost instrumentation proves ₹1,000 monthly budget target feasibility; native Android and iOS packages compile with zero errors.
- **Explicit Non-Goals**: No production deployment to Google Play Store or Apple App Store.
