# Universal Business Management SaaS — Consolidated Requirements Conflict Register

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Scope Baseline:** Canonical V1 Architecture  
**Rule:** Every decision in this register overrides any prior conflicting statements across the documentation suite.

---

## 1. Mandatory Confirmed Business Decisions Matrix

The following nine business decisions are confirmed as canonical for V1 and govern all architectural documents:

| # | Business Decision | Canonical V1 Specification | Rationale & Architectural Rule |
|---|---|---|---|
| **BD-01** | **Thermal Printing Hardware** | **Deferred to V2**. V1 supports **Standard Printable PDF Generation and Web/System Browser Printing** only. | ESC/POS raw byte rasterization, Bluetooth serial SPP/BLE, and USB thermal printer drivers introduce hardware fragmentation and platform native plugin overhead. V1 delivers crisp printable PDF invoices via standard OS print dialogs. |
| **BD-02** | **Customer Credit Limit** | **Due Visibility & Warnings Only**. No hard blocking in V1. | During sales checkout, the customer's current outstanding due and credit limit are clearly displayed with visual warning banners if exceeded. Cashiers are not hard-blocked, accommodating real-world emerging market discretion. Hard blocking is deferred to V2. |
| **BD-03** | **Purchase Freight & Extra Costs** | **Excluded from V1 MAC Allocation**. Recorded as separate operational expenses. | Landed cost allocation across multi-item purchase orders requires complex volumetric/weight distribution algorithms. In V1, product purchase unit cost strictly equals the supplier invoice item price. Freight accounting is handled in V2. |
| **BD-04** | **Invoice Numbering & Sequence** | **Server-Issued Sequential Numbers with Immutable Void Records**. No sequence reuse. | The server atomically assigns sequential numbers (`INV-YYYY-000000`) upon successful commit. Cancelled issued invoices generate an immutable void record. Rejected provisional transactions without an issued final invoice number do NOT generate void records. **The system does NOT claim legally guaranteed gapless numbering** across offline distributed nodes. |
| **BD-05** | **Offline Rejected Sale with Cash Collected** | **Evidence Preserved in Local Outbox; Reconciliation Required**. Zero negative stock. | When an offline provisional sale where cash was collected is rejected on sync due to insufficient server stock, the local outbox entry transitions to `REJECTED_CONFLICT`. The sale is NOT deleted. A high-priority **Reconciliation Task** is created requiring manager count/adjustment or cash refund. **Authoritative stock balance is never driven negative**. |
| **BD-06** | **Reporting Exports** | **Basic CSV and PDF Exports Supported in V1**. | Merchants can export all operational reports (Sales Register, Purchase Register, Stock Movement, Customer Due Aging, and Estimated Gross Margin) to standard CSV and printable PDF formats directly from the application. |
| **BD-07** | **Business Deletion & Retention** | **Soft Deactivation (`isArchived: true`)**. Permanent retention duration remains `OPEN — REQUIRES APPROVAL`. | When a business is deactivated, all access is revoked and data is locked. Hard deletion is prohibited in V1 to preserve tax/audit records. The final statutory retention window (e.g. 5 vs 7 years) remains open for policy confirmation. |
| **BD-08** | **Sales Returns References & Limits** | **Original Invoice and Line Item Reference Mandatory. Cumulative Return Limit Enforced**. | A sales return cannot be unreferenced in V1. Each return line item must reference `originalInvoiceId` and `originalInvoiceLineId`. Cumulative returned quantity across all returns for a line item cannot exceed the original invoiced quantity: $\sum Q_{\text{returned}} \le Q_{\text{invoiced}}$. Cost reversal strictly uses original snapshotted `unitCostAtSaleMicros`. |
| **BD-09** | **Purchase Returns & Valuation Adjustment** | **Supplier Credit at Purchase Cost; Carrying Value Deducted at Current MAC; Valuation Difference Recorded Separately**. | Returning purchased items credits the supplier account for the exact invoiced purchase price ($Q \times C_{\text{purchase}}$). Authoritative inventory asset value is reduced by the current carrying cost ($Q \times \text{MAC}$). Any variance is explicitly recorded in `valuation_difference_minor` to prevent inventory balance distortion. |

---

## 2. Consolidated Technical Correction Mapping (CR-01 to CR-21)

### CR-01: Canonical Financial Precision Contract
- **Previous Decision**: Floating-point numbers used inconsistently; Cost Micros defined ambiguously (`12000` for 1.20 BDT vs scale 6 definition).
- **Corrected Decision**:
  - `amount_minor` (Scale 2): Integer currency minor units ($\text{Currency} \times 100$). 150.50 BDT = `15050`. 1.20 BDT = `120`.
  - `quantity_scaled` (Scale 4): Fixed-point integer ($\text{Quantity} \times 10,000$). 2.5000 units = `25000`. 1.0000 unit = `10000`.
  - `unit_cost_micros` (Scale 6): Micro-currency integer ($\text{Currency} \times 1,000,000$ or $\text{amount\_minor} \times 10,000$). 1.20 BDT = `1200000` micros. 1.0933 BDT = `1093333` micros.
  - Intermediate multiplications ($(Q_{\text{scaled}} \times C_{\text{micros}})$) execute in `BigInt`.
  - Line-item Half-Up deterministic rounding: $\text{roundHalfUp}(N, D) = (N + (D / 2n)) / D$.
  - BigInts are converted to safe 64-bit integer numbers before Firestore serialization.
- **Affected Documents**: 1, 2, 3, 4, 8, 9.

### CR-02: Complete Inventory Valuation Model
- **Previous Decision**: Ambiguity between batch-level cost history and product-level MAC.
- **Corrected Decision**:
  - Product-level MAC is the **single authoritative valuation authority** for inventory asset balances.
  - Batch records track physical lot details (batch number, mfg date, expiry date, initial lot purchase cost as informational history, current batch quantity, status).
  - Authoritative total stock = Sellable stock + Quarantined stock + Damaged stock + Expired stock. Only sellable stock can be selected for sales.
  - FEFO (First Expired, First Out) is purely a stock selection recommendation, completely decoupled from MAC accounting.
  - Full MAC lifecycle defined across 11 inventory events.
- **Affected Documents**: 2, 3, 4, 8, 9.

### CR-03: Purchase Receiving Lifecycle & Stock Movement Records
- **Previous Decision**: Direct purchase inward entry without lifecycle states or partial receiving support.
- **Corrected Decision**:
  - Purchases transition through formal states: `DRAFT` $\rightarrow$ `ORDERED` $\rightarrow$ `PARTIALLY_RECEIVED` $\rightarrow$ `RECEIVED` (or `CANCELLED`).
  - Draft and ordered states do NOT increase stock.
  - Only physical receipt creation (`purchase_receipts`) increases authoritative stock and updates MAC for exact `receivedQuantityScaled`.
  - Historical receipt records are immutable and duplicate receipts are blocked via idempotency.
- **Affected Documents**: 2, 3, 4, 9.

### CR-04: Financial Data Model & Subledger Integrity
- **Previous Decision**: `financial_ledger` simulated double-entry accounting.
- **Corrected Decision**:
  - `financial_ledger` is completely removed.
  - Authoritative financial records: `sales_invoices`, `purchases`, `sales_returns`, `purchase_returns`, `payments`, `payment_allocations`, `unallocated_advances`, `refunds`, `payment_reversals`, `opening_balances`, `valuation_adjustments`, and `reconciliation_tasks`.
  - Party balances are derived, 100% rebuildable projections. Over-allocation is strictly blocked.
- **Affected Documents**: 1, 2, 3, 4, 6, 8, 9.

### CR-05: Purchase Return Valuation & Variance Tracking
- **Previous Decision**: Incomplete purchase return variance accounting.
- **Corrected Decision**:
  - Mandatory `originalPurchaseId` and `originalPurchaseLineId` references.
  - Supplier credited at invoiced purchase price ($Q \times C_{\text{purchase}}$).
  - Inventory asset valuation deducted at current carrying MAC ($Q \times \text{MAC}_{\text{current}}$).
  - Variance recorded in `valuation_adjustments` as `valuationDifferenceMinor`.
- **Affected Documents**: 1, 2, 3, 8, 9.

### CR-06: Sales Return Line References & Stock Disposition
- **Previous Decision**: Returns allowed unreferenced entries without cumulative limit tracking.
- **Corrected Decision**:
  - Mandatory `originalInvoiceId` and `originalInvoiceLineId` references.
  - Concurrency-safe cumulative return limit: $\sum Q_{\text{returned}} \le Q_{\text{invoiced}}$.
  - Stock dispositions: `GOOD` (restores sellable stock), `DAMAGED` (quarantined/loss), `EXPIRED` (quarantined/disposal), `INSPECTION_REQUIRED` (quarantined).
  - COGS reversal strictly uses original snapshotted `unitCostAtSaleMicros`.
- **Affected Documents**: 2, 3, 4, 6, 8, 9.

### CR-07: Delta Synchronization & Change Sequence Architecture
- **Previous Decision**: Relied on mutable timestamp cursor plus 5-second overlap as a zero-loss guarantee.
- **Corrected Decision**:
  - Change-feed synchronization using monotonic server change sequences or composite cursors `(updatedAt ASC, documentId ASC)` with server timestamps.
  - At-least-once delivery with idempotent local upsert (`INSERT OR REPLACE` / `put()`).
  - 90-day soft-delete tombstone retention.
  - Clients offline $> 90$ days trigger a Full Baseline Snapshot Sync.
  - Cursors persisted locally ONLY after local database transaction commits successfully.
- **Affected Documents**: 1, 4, 5, 8, 9.

### CR-08: Outbox FSM & Canonical Idempotency Contract
- **Previous Decision**: State machine had loose retry transitions; payload hash normalization was undefined.
- **Corrected Decision**:
  - Outbox FSM across 8 explicit states (`LOCAL_PENDING`, `SYNCING`, `SERVER_CONFIRMED`, `TRANSIENT_BACKOFF`, `AUTH_REQUIRED`, `PERMISSION_BLOCKED`, `REJECTED_CONFLICT`, `MANUAL_REVIEW`).
  - Canonical JSON payload hashing ($SHA\text{-}256$ with sorted keys, trimmed strings, normalized casing).
  - Server verifies caller membership before returning cached receipt.
  - Payload mismatch aborts with `IDEMPOTENCY_PAYLOAD_MISMATCH`.
  - Rejection does not reuse idempotency key; resolution requires distinct authorized operation.
- **Affected Documents**: 1, 3, 4, 5, 6, 8, 9.

### CR-09: Offline Cash Reconciliation Protocol
- **Previous Decision**: Rejected offline sales with cash collected risked data loss or negative stock.
- **Corrected Decision**:
  - Separate `RECONCILIATION_REQUIRED` workflow.
  - Outbox entry transitions to `REJECTED_CONFLICT`; record is NEVER deleted.
  - High-priority Reconciliation Task preserves local operation ID, payload, cash collected, timestamp, rejection reason, customer ref.
  - Authorized resolution paths: Manager physical count adjustment (`FOUND_STOCK_RECONCILIATION`) or sale annulment with cash refund. Never creates negative stock.
- **Affected Documents**: 1, 2, 3, 4, 5, 6, 8, 9.

### CR-10: Firestore Transaction Capacity & Line-Item Budget
- **Previous Decision**: 50-line limit asserted without worst-case document budget proof.
- **Corrected Decision**:
  - Proved worst-case Firestore transaction budget for 50-line sales:
    - Reads: 50 stock balances + 50 batches + 1 customer + 1 idempotency + 1 invoice sequence = 103 reads.
    - Writes: 1 invoice + 50 stock ledger + 50 stock balances + 50 batches + 1 customer + 1 idempotency + 1 invoice sequence + 1 daily summary = 155 writes.
    - Total operations: 258 operations $\ll 500$ Firestore transaction limit.
    - Total size: ~75 KB $\ll 10$ MB Firestore transaction payload limit.
  - Operations requiring atomic validation are NEVER silently split.
- **Affected Documents**: 1, 3, 4, 5, 8, 9.

### CR-11: Security Rules & Multi-Tenant Authorization
- **Previous Decision**: Incomplete rule coverage; client writes permitted on sensitive inventory fields.
- **Corrected Decision**:
  - Default-deny security model.
  - Explicit rule coverage for all collections: `refunds`, `payment_reversals`, `opening_balances`, `payment_allocations`, `valuation_adjustments`, `stock_adjustments`, `reconciliation_tasks`, `tombstones`, `purchase_receipts`.
  - Database membership check (`businesses/{businessId}/members/{uid}`) enforced for all Cloud Functions.
  - App Check enforced as perimeter defense, not authorization replacement.
- **Affected Documents**: 3, 4, 6, 8, 9.

### CR-12: Application Lifecycle Guarantees
- **Previous Decision**: Guaranteed sync on resume/launch claimed unrealistically.
- **Corrected Decision**:
  - Replaced unsupported OS guarantees with **best-effort lifecycle attempts**:
    - Launch sync attempt.
    - Resume sync attempt (`visibilitychange` / `appStateChange: active`).
    - Network-restored retry.
    - Manual pull-to-refresh retry.
  - Explicit acknowledgement that mobile OS throttles background tasks.
- **Affected Documents**: 4, 5, 8, 9.

### CR-13: Invoice Numbering & Void Records
- **Previous Decision**: Claimed legally guaranteed gapless numbering while permitting offline provisional billing.
- **Corrected Decision**:
  - Two-tier identifier model: local provisional reference (`PROV-...`) vs server-issued sequential number (`INV-YYYY-000000`).
  - Issued invoices that are cancelled create immutable void records.
  - Rejected provisional sales without an issued invoice number do NOT generate void records.
  - System explicitly does NOT claim legally guaranteed gapless numbering across offline distributed nodes.
- **Affected Documents**: 1, 2, 3, 5, 8, 9.

### CR-14: Dashboard Projections & Contention Mitigation
- **Previous Decision**: Inconsistency between atomic updates and delayed rollup queues.
- **Corrected Decision**:
  - `daily_summaries/{YYYY-MM-DD}` is a derived, rebuildable projection updated atomically inside Cloud Function transactions.
  - High concurrency contention mitigated via distributed counter sharding (10 shards) or 5-minute delayed rollup queue.
  - Rebuild function reconstructs daily summaries from source transactions.
- **Affected Documents**: 1, 3, 4, 7, 8, 9.

### CR-15: Estimated Gross Margin Report Formula
- **Previous Decision**: Subtracted discounts twice from gross revenue.
- **Corrected Decision**:
  - Formula: $\text{Estimated Gross Margin} = \text{Net Revenue} - \text{COGS (from snapshotted MAC)}$.
  - Where $\text{Net Revenue} = \text{Gross Sales} - \text{Discounts}$. Discounts are never subtracted twice.
  - Excludes sales taxes.
  - Explicitly labeled as operational gross trading estimate, not statutory accounting P&L.
- **Affected Documents**: 2, 3, 8, 9.

### CR-16: Unit Conversion Migration Policy
- **Previous Decision**: Ambiguity on historical transaction behavior if unit conversion factor changes.
- **Corrected Decision**:
  - Base unit is immutable.
  - Secondary unit conversion updates apply strictly to future transactions.
  - Historical transactions permanently preserve their snapshotted conversion factor.
  - Changing conversion factor NEVER triggers retroactive stock or ledger recalculations.
- **Affected Documents**: 1, 2, 3, 8, 9.

### CR-17: Product and Stock Schema Extensibility
- **Previous Decision**: Schema lacked explicit separation of editable metadata vs server-managed inventory fields.
- **Corrected Decision**:
  - Clear separation: owner-editable metadata (name, description, category, unit, retail price, min alert) vs server-managed inventory fields (`currentStockScaled`, `movingAverageCostMicros`, `totalValuationMinor`).
  - Includes `branchId: 'main'` and `warehouseId: 'main'` for future extensibility while hiding multi-branch UI in V1.
  - Non-cascading soft archival (`isActive: false`, `isArchived: true`).
- **Affected Documents**: 2, 3, 4, 6, 9.

### CR-18: Business Retention & Soft Deactivation
- **Previous Decision**: Claimed statutory compliance without defined retention policy.
- **Corrected Decision**:
  - Soft deactivation (`isArchived: true`) locks all tenant operations.
  - Data retention duration (e.g. 5 vs 7 years) explicitly documented as `OPEN — REQUIRES APPROVAL` pending legal tax compliance review.
- **Affected Documents**: 1, 2, 3, 6, 8.

### CR-19: Verified Regional Firestore Cost Model
- **Previous Decision**: Hand-waved costs as ~$4.91 or ~₹279 with unsupported billing claims.
- **Corrected Decision**:
  - Rebuilt cost model based on official Google Cloud Asia-South1 (Mumbai) pricing.
  - Separates instrumented operation counts from estimated billable usage.
  - Includes egress, Cloud Functions, logging, auth, backups, and retry contention.
  - ₹1,000/month is an architectural design target, not a guaranteed bill.
- **Affected Documents**: 1, 7, 8, 9.

### CR-20: Real Storage Platform Testing Matrix
- **Previous Decision**: Ambiguous distinction between mock CI, SQLite WASM, and native platform engines.
- **Corrected Decision**:
  - Real browser IndexedDB testing is mandatory evidence.
  - `fake-indexeddb` is supplementary for CI only.
  - Node runner uses SQLite WASM (`jeep-sqlite`).
  - Native mobile uses Capacitor native SQLite with SQLCipher.
- **Affected Documents**: 3, 4, 8, 9.

### CR-21: Measurable Wave Acceptance Criteria
- **Previous Decision**: Roadmap exit gates lacked measurable performance, environment, and failure scenario criteria.
- **Corrected Decision**:
  - Every Wave (0–8) specifies: Scope, Dependencies, Deliverables, Technical Assumptions, Automated Tests, Integration Tests, Failure Scenarios, Evidence Requirements, Exit Criteria, and Explicit Non-Goals.
  - Code coverage separated from contract coverage.
- **Affected Documents**: 9 (and harmonized with 1, 2, 3, 4, 5, 6, 7, 8).

---

## 3. Unresolved Technical & Business Decisions Register

The following five decisions remain open and are explicitly cataloged:

| ID | Unresolved Decision | Status | Current Specification / Recommendation | Required Approval Gate |
|---|---|---|---|---|
| **UD-01** | **Customer Due Hard Limit Enforcement** | `OPEN — REQUIRES APPROVAL` | V1 implements due visibility and visual warnings. Hard blocking cashier checkout is proposed for V2. | Product Lead decision before Wave 5. |
| **UD-02** | **Purchase Freight Landing Allocation** | `OPEN — REQUIRES APPROVAL` | Excluded from V1 MAC. Freight recorded as separate operational expense. Landed cost allocation proposed for V2. | Accounting Lead decision before Wave 6. |
| **UD-03** | **Long-Offline Data Retention & Archival Policy** | `OPEN — REQUIRES APPROVAL` | Soft deactivation for businesses; 90-day tombstone retention; full baseline sync after 90 days offline. Permanent deletion timeline (5 vs 7 years) open. | Legal/Compliance approval before production release. |
| **UD-04** | **Repeating Fractional Unit Conversions** | `OPEN — REQUIRES VERIFICATION` | Fixed-point scale 4 ($K \times 10,000$) handles standard packaging. Non-terminating fractions represented via rational fraction ($K_{\text{num}} / K_{\text{den}}$) or capped at scale 4. | Empirical verification in Wave 1 test runner. |
| **UD-05** | **Offline Cash Rejection Final Settlement Policy** | `OPEN — REQUIRES APPROVAL` | Rejection flags local outbox entry as `REJECTED_CONFLICT` and generates a manager reconciliation task. Cashier cannot delete record. | Operations Lead decision before Wave 5. |
