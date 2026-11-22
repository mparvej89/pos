# Universal Business Management SaaS — V2.2 Master Correction Register

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Scope:** Master Index of all Confirmed Decisions (BD-01 to BD-09) and Technical Corrections (CR-01 to CR-21)

---

## 1. Confirmed Business Decisions Register

| ID | Title | Summary of Confirmed Policy | Affected Documents |
|---|---|---|---|
| **BD-01** | **Thermal Printing Hardware** | Deferred to V2. V1 supports standard PDF generation and Web/OS system printing dialogs. | 1, 2, 4, 8, 9 |
| **BD-02** | **Customer Credit Limit** | Due visibility and visual warnings only in V1. No hard blocking of cashiers. Hard enforcement deferred to V2. | 1, 2, 4, 8, 9 |
| **BD-03** | **Purchase Freight Landing** | Excluded from V1 product MAC. Freight recorded as separate operational expense. | 1, 2, 3, 4, 8, 9 |
| **BD-04** | **Invoice Numbering** | Server-issued sequential final numbers (`INV-YYYY-000000`). Void records created for cancelled issued invoices. Rejected provisional sales without issued invoice do not create void records. No legal gapless claim. | 1, 2, 3, 4, 5, 8, 9 |
| **BD-05** | **Offline Rejected Sale with Cash** | Preserve evidence in local outbox with state `REJECTED_CONFLICT`. Require manager reconciliation task. Never create negative stock. | 1, 2, 3, 4, 5, 8, 9 |
| **BD-06** | **Reporting Exports** | Basic CSV and printable PDF exports supported directly in V1. | 1, 2, 4, 8, 9 |
| **BD-07** | **Business Deletion & Retention** | Soft deactivation (`isArchived: true`). Permanent statutory retention duration remains `OPEN — REQUIRES APPROVAL`. | 1, 2, 3, 4, 6, 8 |
| **BD-08** | **Sales Returns References & Limits** | Mandatory `originalInvoiceId` and `originalInvoiceLineId`. Cumulative return limit enforced ($\sum Q_{\text{ret}} \le Q_{\text{invoiced}}$). COGS reversed at snapshotted `unitCostAtSaleMicros`. | 1, 2, 3, 4, 6, 8, 9 |
| **BD-09** | **Purchase Returns Valuation** | Supplier credited at purchase price ($Q \times C_{\text{purchase}}$). Inventory asset deducted at carrying MAC ($Q \times \text{MAC}$). Variance recorded in `valuation_difference_minor`. | 1, 2, 3, 4, 8, 9 |

---

## 2. Technical Corrections Register (CR-01 to CR-21)

| ID | Technical Domain | Summary of Canonical V2.2 Specification | Affected Documents |
|---|---|---|---|
| **CR-01** | **Financial Precision Contract** | Scale 2 minor units for currency ($150.50 \rightarrow 15050$). Scale 4 scaled integers for quantities ($2.5000 \rightarrow 25000$). Scale 6 cost micros for MAC ($1.2000 \rightarrow 1200000$). BigInt intermediate multiplication. Deterministic Half-Up rounding. 9 reconciled worked examples. | 1, 2, 3, 4, 8, 9 |
| **CR-02** | **Inventory Valuation Model** | Product-level MAC is the single authoritative valuation authority. Batch lot tracking is physical/informational. Complete 11-event MAC lifecycle. FEFO decoupled from MAC. | 2, 3, 4, 8, 9 |
| **CR-03** | **Purchase Receiving Lifecycle** | `DRAFT` $\rightarrow$ `ORDERED` $\rightarrow$ `PARTIALLY_RECEIVED` $\rightarrow$ `RECEIVED`. Stock increases only upon physical delivery receipts (`purchase_receipts`). | 2, 3, 4, 9 |
| **CR-04** | **Financial Subledger** | `financial_ledger` removed. Authoritative source records for sales, purchases, returns, payments, allocations, refunds, reversals. Derived rebuildable party balances. Over-allocation blocked. | 1, 2, 3, 4, 6, 8, 9 |
| **CR-05** | **Purchase Return Valuation** | Dual-value return accounting: supplier payable credited at purchase cost; inventory valuation reduced at carrying MAC; variance recorded in `valuation_adjustments`. | 1, 2, 3, 8, 9 |
| **CR-06** | **Sales Return Disposition** | Mandatory line references, cumulative limits, dispositions (`GOOD`, `DAMAGED`, `EXPIRED`, `INSPECTION_REQUIRED`), snapshotted COGS reversal. | 2, 3, 4, 6, 8, 9 |
| **CR-07** | **Delta Synchronization** | Monotonic change sequence / composite cursor `(updatedAt ASC, documentId ASC)`. 90-day tombstones. Long-offline full baseline sync. At-least-once delivery with idempotent local upsert. | 1, 4, 5, 8, 9 |
| **CR-08** | **Outbox & Idempotency** | 8 formal states. Canonical JSON payload hash ($SHA\text{-}256$). Membership checked before returning cached receipt. Payload mismatch rejected. Distinct operation required for resolution. | 1, 3, 4, 5, 6, 8, 9 |
| **CR-09** | **Offline Cash Reconciliation** | `RECONCILIATION_REQUIRED` workflow. Local record preserved in `REJECTED_CONFLICT`. Reconciliation task created. Resolution via manager count adjustment or cash refund. | 1, 2, 3, 4, 5, 6, 8, 9 |
| **CR-10** | **Firestore Transaction Capacity** | Proved budget for 50-line sale: 103 reads, 155 writes $\ll 500$ Firestore limit. Size $\approx 75$ KB $\ll 10$ MB limit. No silent transaction splitting. | 1, 3, 4, 5, 8, 9 |
| **CR-11** | **Security & Tenant Isolation** | Default-deny rules covering all 18 collections. Server-side database membership check (`businesses/{businessId}/members/{uid}`). App Check enforced. Protected server-managed fields. | 3, 4, 6, 8, 9 |
| **CR-12** | **Application Lifecycle** | Best-effort lifecycle sync attempts (launch, resume, network-restored, manual pull). No arbitrary background guarantees on mobile OS. | 4, 5, 8, 9 |
| **CR-13** | **Invoice Numbering** | Two-tier model (`PROV-...` vs server `INV-...`). Sequence counter incremented on atomic commit. Void records for cancelled issued invoices. | 1, 2, 3, 5, 8, 9 |
| **CR-14** | **Dashboard Projections** | Derived rebuildable `daily_summaries`. Sharded counters or 5-minute rollup queue for high concurrency contention. Measurable read budget. | 1, 3, 4, 7, 8, 9 |
| **CR-15** | **Estimated Gross Margin** | Formula: $\text{Net Revenue (Gross - Discounts)} - \text{COGS (from snapshotted MAC)}$. Discounts not subtracted twice. Excludes sales tax. | 2, 3, 8, 9 |
| **CR-16** | **Unit Conversion Migration** | Base unit immutable. Secondary conversion updates apply only to future transactions. Historical snapshots preserved. No retroactive stock recalculation. | 1, 2, 3, 8, 9 |
| **CR-17** | **Product & Stock Schema** | Owner-editable metadata vs server-managed inventory fields. Future branch/warehouse identifiers (`branchId: 'main'`, `warehouseId: 'main'`). Soft archival. | 2, 3, 4, 6, 9 |
| **CR-18** | **Business Deactivation** | Soft deactivation (`isArchived: true`). Retention duration open pending legal validation (`OPEN — REQUIRES APPROVAL`). | 1, 2, 3, 6, 8 |
| **CR-19** | **Verified Cost Model** | Official Asia-South1 pricing. Separate instrumented operations from billable estimates. Includes egress, functions, logging, auth, backups. ₹1,000 target. | 1, 7, 8, 9 |
| **CR-20** | **Real Storage Testing** | Real browser IndexedDB mandatory. Node runner uses SQLite WASM. Native mobile uses Capacitor SQLite with SQLCipher. `fake-indexeddb` supplementary. | 3, 4, 8, 9 |
| **CR-21** | **Wave Acceptance Criteria** | Measurable acceptance criteria across Waves 0–8 (scope, dependencies, deliverables, tests, failure scenarios, evidence, exit gates, non-goals). | 9 (and harmonized 1-8) |
