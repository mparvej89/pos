# V2.2 Master Register of Open and Deferred Decisions

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Last Updated:** 2026-11-21  

---

## 1. Overview and Decision Classification Protocol

To prevent scope creep, design paralysis, and silent architectural drift, all non-settled decisions are classified into two strict formal states:
1. `OPEN — REQUIRES APPROVAL`: Strategic product or business trade-offs that have a confirmed, safe default for V1, but require explicit business stakeholder sign-off prior to post-V1 roadmap locking.
2. `OPEN — REQUIRES VERIFICATION`: Technical or mathematical implementation trade-offs that have an established architectural contract for V1, but require empirical validation during Wave 0 tooling and spike testing.

Under no circumstances may an open decision be resolved by ad-hoc developer assumptions during implementation.

---

## 2. Register of Unresolved Decisions

### UD-01: Customer Credit Limit Enforcement (Hard Block vs. Soft Warning)
* **Status:** `OPEN — REQUIRES APPROVAL`
* **Affected Areas:** Sales Checkout, Customer Management, Outbox Sync Validation, Security Rules.
* **Problem Description:** In retail and wholesale environments, customers often exceed pre-agreed credit limits (`creditLimitMinor`). If the system strictly blocks checkout when `outstandingDueMinor + saleAmountMinor > creditLimitMinor`, small store owners may be unable to close sales for trusted long-term clients during emergency offline transactions. Conversely, soft warnings without hard blocks allow field staff or cashiers to extend unauthorized credit.
* **Options Considered:**
  1. *Option A (Hard Server Block):* Reject any transaction (online or offline sync) where current outstanding balance plus new invoice due exceeds `creditLimitMinor`.
  2. *Option B (V1 Baseline: Soft Warning & Due Visibility):* Display clear visual warnings, overdue badges, and current due amounts on the POS/Checkout screen. Allow the transaction to complete without blocking. Record audit log of limit overrun.
  3. *Option C (Role-Based Override):* Require PIN or manager credential to override credit limit. (Deferred because staff authentication is out of scope for V1).
* **V1 Working Baseline:** **Option B (Soft Warning)**. V1 does not implement hard blocking at the database or sync rule level.
* **Trade-Offs:** Option B prevents customer checkout stalls and eliminates rejected offline transactions due to credit limit races. However, it requires shop owners to manually monitor credit reports.
* **Approval Gate:** Product Management sign-off required prior to Wave 2 feature completion.

---

### UD-02: Purchase Freight & Landed Cost Allocation into Moving Average Cost
* **Status:** `OPEN — REQUIRES APPROVAL`
* **Affected Areas:** Purchase Orders, Goods Receiving (`purchase_receipts`), Inventory Valuation (`products.movingAverageCostMicros`).
* **Problem Description:** When raw goods or retail items are purchased, suppliers or shipping agents often bill separate freight and shipping fees (`freightAmountMinor`). In sophisticated ERP systems, freight is capitalized into inventory value by pro-rating it across line items based on weight, volume, or purchase value, increasing the unit Moving Average Cost (MAC).
* **Options Considered:**
  1. *Option A (Value-Pro-Rated Landed Cost):* Automatically distribute `freightAmountMinor` across received lines based on line subtotal, inflating line unit cost prior to computing new MAC:
     $$C_{\text{landed}} = C_{\text{item}} + \left( \frac{\text{Line Amount}}{\text{Total Goods Amount}} \times \text{Freight} \right)$$
  2. *Option B (V1 Baseline: Expense Treatment / Excluded from MAC):* Record `freightAmountMinor` on the purchase order as a payable cost to the supplier, but exclude it entirely from `movingAverageCostMicros`. Treat freight as a period operational expense.
* **V1 Working Baseline:** **Option B (Excluded from MAC)**. Product MAC is updated strictly based on invoiced unit item cost.
* **Trade-Offs:** Option B eliminates complex rounding fractions and fractional freight distribution disputes when purchase receipts are split across multiple partial deliveries. However, gross margins will appear slightly higher since shipping costs are not embedded in COGS.
* **Approval Gate:** Finance / Accounting stakeholder approval required prior to Wave 3 implementation.

---

### UD-03: Business Account Soft Deactivation Retention Window & Hard Purge Protocol
* **Status:** `OPEN — REQUIRES APPROVAL`
* **Affected Areas:** Tenant Management, Subscription Billing, Firestore Security Rules, Cloud Functions Scheduled Jobs.
* **Problem Description:** When a merchant cancels their subscription or requests account closure, immediate hard deletion of tenant subcollections would destroy compliance audit trails and prevent accidental deletion recovery.
* **Options Considered:**
  1. *Option A (Immediate Cascading Purge):* Delete the entire `/businesses/{bId}` hierarchy immediately upon user confirmation.
  2. *Option B (V1 Baseline: Soft Deactivation with 30-Day Retention):* Update `status = 'DEACTIVATED'`, revoke all client read/write tokens via security rules, and retain data for 30 days. Hard cascading purge executed by scheduled Cloud Function after 30 days.
  3. *Option C (Permanent Archive / Indefinite Read-Only Cold Storage):* Export all tenant data to Cloud Storage coldline bucket and delete Firestore documents.
* **V1 Working Baseline:** **Option B (Soft Deactivation with 30-Day Retention)**.
* **Trade-Offs:** Option B protects against accidental deletion and provides a reactivation window, while avoiding indefinite storage costs. Requires automated scheduled cleanup logic in Wave 7.
* **Approval Gate:** Legal / Compliance and Product Lead approval prior to Wave 1 tenant lifecycle sign-off.

---

### UD-04: Multi-Unit Repeating Fractional Quantities & Rational Arithmetic Representation
* **Status:** `OPEN — REQUIRES VERIFICATION`
* **Affected Areas:** Unit Conversion Engine, Inventory Movement Ledger, BigInt Arithmetic Library.
* **Problem Description:** Certain wholesale units have non-terminating decimal conversions in base-10 when converted to base units (e.g., 1 Box = 3 Dozen = 36 pieces; 1 Third = 0.333333... units). Fixed Scale 4 integer scaling ($10^4$) introduces truncation errors ($0.3333 \times 3 = 0.9999 \neq 1.0000$) over repeated transactions.
* **Options Considered:**
  1. *Option A (Fixed Scale 4 Truncation with Conversion Guard):* Require all defined unit conversion factors to be integer multiples or terminating decimals within 4 decimal places. Disallow arbitrary divisors.
  2. *Option B (V1 Baseline: Rational Fraction Representation):* Store conversion factors as rational pairs:
     $$\text{factorNumerator} \in \mathbb{N}, \quad \text{factorDenominator} \in \mathbb{N}$$
     Perform all quantity conversions using rational arithmetic:
     $$Q_{\text{base}} = \frac{Q_{\text{unit}} \times \text{factorNumerator}}{\text{factorDenominator}}$$
     Round to Scale 4 only at final transaction boundaries.
* **V1 Working Baseline:** **Option B (Rational Representation)**.
* **Trade-Offs:** Option B provides exact mathematical precision for repeating fractions (such as 1/3 or 1/12). It requires a tested Rational Arithmetic utility class in Wave 0.
* **Approval Gate:** Empirical testing and verification in Wave 0 (Task 0.2) test harness.

---

### UD-05: Rejected Offline Sale Cash Settlement & Counter Reconciliation Policy
* **Status:** `OPEN — REQUIRES APPROVAL`
* **Affected Areas:** Point of Sale, Outbox Processor, Cash Drawer Management, Manager Dashboard.
* **Problem Description:** When a merchant operating offline executes a cash sale, the cash is physically placed into the cash drawer. If that transaction is later rejected by the server during sync due to authoritative stock exhaustion, the physical cash in the drawer exceeds the server-recorded sales revenue. Under no circumstances may the server create negative stock to match the cash.
* **Options Considered:**
  1. *Option A (Silent Reversal):* Mark transaction rejected; leave cash drawer discrepancy to daily physical cash count discrepancy reporting.
  2. *Option B (V1 Baseline: Formal Reconciliation Task Workflow):* Automatically create an immutable `reconciliation_tasks` document with status `PENDING_REVIEW`, alerting the manager. Provide two explicit resolution actions:
     - Action 1: Cash Refund / Void (return cash to customer or record cash adjustment).
     - Action 2: Stock Inflow Adjustment (record legitimate unrecorded inventory found in store, then re-submit sale).
* **V1 Working Baseline:** **Option B (Formal Reconciliation Task Workflow)**.
* **Trade-Offs:** Option B completely preserves audit trails, prevents hidden shrinkage, and never corrupts inventory valuation, but requires a dedicated manager reconciliation UI in Wave 4.
* **Approval Gate:** Store Operations & Product Architect sign-off required prior to Wave 4 sync engine implementation.
