# Universal Business Management SaaS — Architecture Decision Records (ADRs) (Canonical V1)

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Scope Baseline:** Canonical V1 Architecture  
**Rule:** These records govern all architectural and implementation constraints across the SaaS.

---

## ADR-001: Unified Storage Abstraction Layer & Multi-Environment Testing Strategy

### Status: Confirmed Decision
### Context
The application runs across Android, iOS, and Web. Mobile platforms require durable, performant, and secure local storage capable of offline search and transaction queuing. The storage layer must be tested against real database engines rather than synthetic in-memory mocks.

### Decision
Implement an asynchronous Port-and-Adapter interface `IStorageAdapter`. Inject `CapacitorSqliteStorageAdapter` on Android/iOS via `@capacitor-community/sqlite` and `DexieIndexedDbStorageAdapter` on Web via `dexie.js`.
- **Testing Requirement**:
  - **Node / Test Runner**: SQLite WASM integration (`@capacitor-community/sqlite` + `jeep-sqlite`).
  - **Real Browser**: Native browser IndexedDB runner.
  - **Android Device / Emulator**: Capacitor native SQLite with SQLCipher.
  - **iOS Simulator / Device**: Capacitor native SQLite with Keychain key management.
  - **Supplementary CI**: `fake-indexeddb` used strictly for supplementary CI checks, explicitly documented as **not proof of native browser IndexedDB behavior**.
  - **Contract Tests**: Shared storage abstraction test suite executes identically across all drivers. Code coverage and contract coverage are reported as separate metrics.
- **Why Needed**: Decouples application logic from native storage engines while ensuring that SQL constraints, indexing, and transaction rollback semantics are verified against real database behavior.
- **Performance Implications**: SQLite indexed queries execute in < 15ms for 50,000 product rows on mobile devices; Dexie yields sub-20ms IndexedDB lookups.
- **Offline Implications**: 100% offline data availability; product searches and transaction queuing operate with zero network dependence.
- **Firestore Cost Implications**: Saves thousands of reads daily; 95% of routine catalog reads and POS queries are served locally.
- **Security Implications**: SQLite databases on mobile are transparently encrypted with SQLCipher via native hardware Keystore/Keychain. IndexedDB on web is sandbox-isolated per origin by the browser but lacks hardware-backed encryption.
- **Future Migration Implications**: If storage engines evolve, only the concrete adapter class changes; domain and UI code remains untouched.

---

## ADR-002: Moving Average Cost (MAC) Valuation Method with Micro-Unit Precision

### Status: Confirmed Requirement
### Context
Merchants need to know their inventory valuation and gross margin per sale without manual lot tracking during checkout. Storing costs in floating-point format causes cumulative rounding loss over thousands of purchase divisions.

### Decision
Adopt Moving Average Cost (MAC) as the foundational valuation engine for V1, stored in **Cost Micros (Scale 6, value $\times 1,000,000$)**:
$$\text{New MAC} = \frac{(Q_{\text{current}} \times C_{\text{current}}) + (Q_{\text{inward}} \times C_{\text{inward}})}{Q_{\text{current}} + Q_{\text{inward}}}$$
- **Zero Stock Division Guard**: If current stock is zero, the inward unit cost becomes the new MAC.
- **Why Needed**: Simple for non-technical users, mathematically sound, universally recognized in accounting standards, and calculates in $O(1)$ constant time upon purchase receiving.
- **Alternatives Considered**:
  - *FIFO (First-In, First-Out)*: Requires maintaining individual cost layers for every inward lot. Reconciling FIFO cost layers across distributed offline clients is prone to race conditions and out-of-order execution complexity.
- **Performance Implications**: Instantaneous calculation ($O(1)$). Sales transactions read the single `movingAverageCostMicros` field from the product snapshot.
- **Offline Implications**: Offline sales calculate provisional Cost of Goods Sold (COGS) and gross margin using the locally cached product MAC.
- **Firestore Cost Implications**: Stored directly on product balance documents; zero extra document reads or writes.
- **Security Implications**: Cloud Function recalculates MAC server-side during purchase confirmation to prevent client tampering.
- **Future Migration Implications**: Immutable stock ledger stores raw unit costs and quantities for every movement, allowing historical reconstruction of FIFO layers if upgraded in V2.

---

## ADR-003: Operational Subledger & Derived Projections vs. Deferred Full Double-Entry

### Status: Confirmed Scope Boundary
### Context
Full double-entry accounting (General Ledger, Journals, Chart of Accounts, Debit/Credit balancing, Trial Balance) introduces significant complexity, strict accounting reconciliation rules, and friction for small non-technical shop owners.

### Decision
Full double-entry accounting is **explicitly deferred to V2**. V1 implements an authoritative operational business subledger tracking:
1. `sales_invoices`
2. `purchases`
3. `sales_returns`
4. `purchase_returns`
5. `payments` & `payment_allocations`
6. `stock_adjustments`
- **Derived Projections**: Customer receivables and supplier payables are derived projections (`party_balances`), 100% reconcilable from the underlying transactional event stream.
- **Allocation Invariant**: A payment allocation cannot exceed the unallocated payment amount or the remaining unpaid balance of the referenced invoice/purchase. Excess payment becomes unallocated customer credit / supplier advance.
- **Invoice Status**: Paid amount, due amount, and party balances are derived projections and must never become independent authoritative financial records.
- **Why Needed**: Provides 100% auditability and reconcilable customer/supplier balances without burdening merchants with complex accounting bookkeeping concepts.
- **Performance Implications**: High write performance; appending a record and updating a single projection document occurs within an atomic batch write.
- **Offline Implications**: Local storage replicates these records in local operational tables.
- **Firestore Cost Implications**: Fits comfortably within the ₹1,000 monthly budget.
- **Security Implications**: Financial records are append-only. Security rules forbid client updates or deletions.
- **Future Migration Implications**: Because every underlying transaction, payment, and return is authoritatively recorded with timestamps, a full double-entry General Ledger can be generated automatically in V2 from this foundation.

---

## ADR-004: Strict Non-Negative Stock Validation & Provisional Offline Sales

### Status: Confirmed Invariant
### Context
In multi-device or delayed-sync environments, concurrent offline sales can attempt to sell more inventory than physically exists in stock.

### Decision
V1 strictly **blocks negative stock by default**:
1. Offline sales are recorded locally as **provisional transactions** (`LOCAL_PENDING`).
2. The UI explicitly displays `"Provisional (Local - Unconfirmed)"`. An offline transaction is **never claimed as server-confirmed** until server validation succeeds.
3. When synchronized, the Cloud Function validates authoritative stock. If available stock is insufficient, the transaction is **rejected with `STOCK_INSUFFICIENT_CONFLICT`**.
4. **Negative stock is never silently created**.
- **Why Needed**: Prevents inventory corruption, protects Moving Average Cost calculations from division errors, and enforces physical reality.
- **Alternatives Considered**:
  - *Permissive Negative Stock*: Allows sales to drive stock negative and creates audit tasks. Rejected because it breaks MAC calculations and produces distorted financial reports.
- **Performance Implications**: Stock validation executes inside the Cloud Function transaction in $O(1)$ document lookups.
- **Offline Implications**: Cashiers are clearly informed that an offline sale is provisional. If a conflict occurs, the UI launches a Conflict Resolution Dialog (void sale, adjust stock, or alter items).
- **Firestore Cost Implications**: Zero extra writes; rejected transactions abort before committing ledger writes.
- **Security Implications**: Prevents clients from forcing negative stock states.
- **Future Migration Implications**: Foundation for future multi-counter reservations and warehouse transfers.

---

## ADR-005: Single Atomic Firestore Transaction with Payload Hash for Idempotency

### Status: Confirmed Decision
### Context
Network timeouts and mobile drops frequently trigger transaction retries. If a retry is processed without idempotency, double stock deductions and duplicate billing occur. Two-phase lease locks introduce latency and distributed lock failure modes.

### Decision
The client generates a stable UUID v4 (`clientOperationId`) persisted with the local outbox record, reused across all retries. The Cloud Function processes the entire operation within a **single atomic Firestore transaction**:
1. Verify caller membership in business.
2. Check `idempotency_keys/{clientOperationId}`. If present, compare `payloadHash` ($SHA\text{-}256(\text{canonicalPayload})$).
   - If match: return original cached receipt immediately.
   - If mismatch: abort with `IDEMPOTENCY_PAYLOAD_MISMATCH`.
3. If absent: validate stock, write stock ledger entries, update stock balance projections, allocate payments, write the invoice, and store the receipt in `idempotency_keys/{clientOperationId}`.
4. **No intermediate `IN_PROGRESS` lease write is used**.
5. All Firestore reads precede writes. No external API calls inside transaction. Max 50 line items per transaction.
- **Why Needed**: Eliminates latency, extra write costs, and distributed lock timeout recovery complexities associated with two-phase leases.
- **Performance Implications**: Executes in ~150-250ms inside a single Cloud Function execution.
- **Offline Implications**: Cashiers receive deterministic confirmation receipts upon reconnection.
- **Firestore Cost Implications**: Consumes exactly 1 read and 1 write for idempotency, saving 1 write compared to two-phase patterns.
- **Security Implications**: Prevents replay attacks, payload tampering, and duplicate submissions.
- **Future Migration Implications**: Standard industry pattern compatible with enterprise queuing systems.

---

## ADR-006: Multi-Unit Conversion Engine via Immutable Base Unit Representation & Snapshots

### Status: Confirmed Requirement
### Context
Products are bought in bulk (e.g. Cartons, Bags, Boxes) and sold in smaller units (Packs, Strips, Pieces). Converting between arbitrary unit pairs without a canonical reference causes floating-point drift.

### Decision
Every product defines exactly one immutable **Base Unit of Measure (UOM)**. All internal stock ledger movements and balance calculations are stored in this base unit. Secondary units declare an immutable conversion factor relative to the base unit ($1 \text{ Secondary} = K \times \text{Base Unit}$), stored as a fixed-point integer (scale 4). Non-terminating rational fractions (e.g. 1/3) are stored as rational multipliers ($K_{\text{num}} / K_{\text{den}}$) or scaled integers.
- **Transaction Line Snapshot Invariant**: The conversion factor and unit metadata are permanently snapshotted on every transaction line at the moment of sale or purchase.
- **Why Needed**: Guarantees zero stock discrepancies. Ledger additions and subtractions always operate in a common scalar unit, and historical invoices remain 100% immutable even if product unit settings are modified later.
- **Performance Implications**: Simple constant-time integer arithmetic ($O(1)$).
- **Offline Implications**: Conversion factors are cached locally; unit calculations occur offline in microseconds.
- **Firestore Cost Implications**: Zero.
- **Security Implications**: Server verifies that secondary unit quantities strictly match base unit calculations during transaction validation.
- **Future Migration Implications**: Supports fractional packaging and assembly BOMs (Bill of Materials) in V2.

---

## ADR-007: Composite Ordered Cursor Pagination, Tombstones & Overlap Window for Delta Sync

### Status: Confirmed Decision
### Context
Syncing product catalogs and party data using naive `updatedAt > lastSyncTimestamp` queries misses updates when documents share identical timestamps or when writes commit slightly out of order due to distributed clock skew.

### Decision
Implement inbound delta synchronization using:
1. Stable composite ordering: `orderBy('updatedAt', 'asc').orderBy('__name__', 'asc')`.
2. Cursor-based pagination: `startAfter(lastUpdatedAt, lastDocId).limit(PAGE_SIZE)`.
3. Server-generated timestamps: All syncable entities use server-generated `FieldValue.serverTimestamp()`.
4. Soft-delete tombstones: `{ isDeleted: true, deletedAt, updatedAt }` with a **90-day retention policy**.
5. Long-Offline Recovery: If a device is offline $> 90$ days, delta sync aborts and a **Full Baseline Snapshot Sync** is executed.
6. 5-second safe overlap window: Queries query from `lastPersistedTimestamp - 5s` to catch in-flight commits. (Optimization; correctness guaranteed by composite cursor and idempotent upserts).
7. Idempotent local upserts: Applied safely via `INSERT OR REPLACE` / `put()`.
8. Cursor persistence only after successful local storage commit.
9. Periodic reconciliation: 24-hour background count check catches any anomalous skipped documents.
- **Why Needed**: Guarantees zero missed updates, clean recovery from interrupted network connections, and stable pagination across large catalogs.
- **Performance Implications**: Minimal bandwidth; typical delta sync completes in < 500ms with 1-10 updated documents.
- **Offline Implications**: Offline clients can remain disconnected for days and cleanly catch up upon reconnection.
- **Firestore Cost Implications**: Keeps read operations well within the daily 50,000 free quota.
- **Security Implications**: Tenant-scoped queries enforced via `businesses/{businessId}/...` path.
- **Future Migration Implications**: Cursor state protocol easily maps to WebSockets or SSE in V2.

---

## ADR-008: Pre-Aggregated Daily Summaries for Cost-Effective Dashboards

### Status: Confirmed Decision
### Context
Merchants check dashboard sales and profit metrics multiple times a day. Querying historical invoices directly destroys the Firestore read quota.

### Decision
Maintain a single aggregated projection document per day: `businesses/{businessId}/daily_summaries/{YYYY-MM-DD}`. Cloud Functions update daily summary counters atomically inside the transaction.
- **Derived Projection**: Incorporates sales, purchase inwards, sales returns (deducts revenue, restores gross margin), purchase returns, and payments.
- **Data Freshness Indicator**: Mobile dashboard displays a prominent badge showing local cache freshness timestamp.
- **Contention Mitigation**: In high-concurrency environments, updates can route through a short 5-minute delayed rollup queue or 10-shard distributed counter to eliminate document write lock contention.
- **Why Needed**: Reduces dashboard load cost from hundreds of reads to **exactly 1 document read**.
- **Performance Implications**: Sub-50ms dashboard load times.
- **Offline Implications**: Local storage maintains a mirror `local_daily_summaries` table for instant offline metrics.
- **Firestore Cost Implications**: Saves over 2,000,000 document reads monthly across 100 businesses.
- **Security Implications**: Daily summary documents are read-only to clients; only Cloud Functions can update them.
- **Future Migration Implications**: Permanent daily audit trail for year-over-year reporting.

---

## ADR-009: Printing Strategy: Standard PDF & System Printing in V1 vs. Deferred Hardware Thermal Printing in V2

### Status: Confirmed Decision (BD-01)
### Context
Target merchants in Bangladesh and West Bengal require native Bengali (বাংলা) support. Direct ESC/POS hardware thermal printer integration via Bluetooth SPP/BLE and USB requires native driver plugins, platform-specific permissions, and complex baud/raster negotiation.

### Decision
**ESC/POS Bluetooth/USB thermal hardware printing is deferred to V2**. V1 implements **Standard PDF Generation and Web/OS System Printing**:
- Invoice receipts render crisp layouts using standard HTML/CSS templates.
- Mobile and web clients export high-resolution PDF receipts with embedded Bengali Unicode fonts (`Noto Sans Bengali` / `Kalpurush`).
- Cashiers can print directly to any connected printer via standard Android/iOS/Web system print dialogs.
- **Why Needed**: Eliminates mobile hardware plugin fragmentation and allows immediate release stability across 100% of devices.
- **Performance Implications**: Sub-second PDF generation on client using standard JS libraries (`jspdf`).
- **Offline Implications**: Fully operational offline; fonts and PDF engines are bundled locally.
- **Firestore Cost Implications**: Zero.
- **Security Implications**: None.
- **Future Migration Implications**: ESC/POS bitmap rasterization can be layered onto this identical HTML/Canvas layout in V2.

---

## ADR-010: Multi-Tenant Partitioning Scheme & Server-Side Membership Enforcement

### Status: Confirmed Requirement
### Context
SaaS multi-tenancy requires ironclad data isolation to prevent cross-tenant data leakage. Custom claims can lag if token refresh fails.

### Decision
Structure all tenant records under `businesses/{businessId}/{collectionName}/{docId}`. Firebase Auth custom claims store the user's active `businessId`.
- **Server-Side Membership Enforcement**: Cloud Functions independently query `businesses/{businessId}/members/{uid}` inside database transactions, never relying solely on custom claims or client-supplied IDs.
- **Why Needed**: Enables simple, tamper-proof Firestore Security Rules (`request.auth.token.businessId == businessId`) while guaranteeing that revoked members cannot execute transactions even with an unexpired token.
- **Performance Implications**: Subcollections scale infinitely in Firestore.
- **Offline Implications**: Local database files are isolated by tenant: `pos_store_${businessId}.db`.
- **Firestore Cost Implications**: Identical billing.
- **Security Implications**: Eliminates cross-tenant data leakage risks.
- **Future Migration Implications**: When V2 introduces multi-business switching for a single owner, the owner's auth claims can hold multiple authorized `businessIds`.

---

## ADR-011: POS Search/Selection Model vs. Deferred Barcode Scanning in V1

### Status: Confirmed Scope Boundary
### Context
Barcode scanning (camera scanner plugins and USB/Bluetooth HID barcode guns) introduces external hardware variability, native plugin camera permissions, and complex focus management on mobile web browsers.

### Decision
Barcode scanning (camera-based scanning and hardware barcode guns) is **explicitly deferred to V2**. V1 POS is built around **lightning-fast indexed text and category search** (instant filtering by product name, SKU, and category hierarchy).
- **Why Needed**: Keeps V1 focused, reliable, and eliminates camera plugin compatibility headaches on budget Android devices.
- **Performance Implications**: Local SQLite/IndexedDB queries using `name` and `sku` indexes return in < 15ms.
- **Offline Implications**: Search executes entirely against the local database with zero latency.
- **Firestore Cost Implications**: Zero.
- **Security Implications**: None.
- **Future Migration Implications**: The product schema already includes a `barcode` text field, ensuring seamless activation of barcode scanning in V2 without schema migrations.

---

## ADR-012: Categorized Error Handling & Infinite Transient Retry Policy

### Status: Confirmed Decision
### Context
Halting outbox synchronization after an arbitrary number of retries causes permanent data loss for merchants experiencing prolonged network outages.

### Decision
Implement typed error classification with infinite transient retry across 8 formal states:
1. **Transient Errors (Network, 503, Timeouts)**: State = `TRANSIENT_BACKOFF`. Exponential backoff with jitter capped at 5 minutes ($T = \min(300, 2^{\text{attempt}} + \text{rand}(0, 3))$). **Never permanently discarded**. Retried indefinitely whenever network returns or the app resumes.
2. **Authentication Errors**: State = `AUTH_REQUIRED`. Sync worker pauses; user is prompted to re-authenticate; sync resumes automatically.
3. **Permanent Business Conflicts (`STOCK_INSUFFICIENT_CONFLICT`)**: State = `REJECTED_CONFLICT`. Preserves evidence; alerts cashier with Conflict Dialog. Does not block independent outbox items.
4. **Lifecycle Triggers**: Best-effort background sync + guaranteed sync on **App Resume** and **App Launch**. Local pending data is **never deleted before explicit server acknowledgement**.
- **Why Needed**: Prevents silent data loss and maintains ledger integrity during prolonged internet cuts.
- **Performance Implications**: Minimal overhead; backoff ceiling prevents battery drain.
- **Offline Implications**: Uncompromising data durability.
- **Firestore Cost Implications**: Exponential backoff prevents request thrashing.
- **Security Implications**: Protects credentials and prevents unauthorized retry loops.
- **Future Migration Implications**: Forms the architectural bedrock for enterprise message queuing.

---

## ADR-013: Exact Decimal, Fixed-Point Precision & BigInt Arithmetic Strategy

### Status: Confirmed Decision
### Context
JavaScript floating-point arithmetic (IEEE 754) introduces binary rounding errors (e.g., $0.1 + 0.2 = 0.30000000000000004$), corrupting stock quantities and financial reports over thousands of transactions.

### Decision
Implement an explicit fixed-point numerical standard:
1. **Currency & Money**: Stored as **Integer Minor Units** (scale 2, e.g. paisa/cents). 150.50 BDT = `15050`. 1.20 BDT = `120`.
2. **Stock Quantities**: Stored as **Fixed-Point Scaled Integers (Scale 4)**: Value $\times 10,000$. 2.5000 kg = `25000`.
3. **Unit Conversion Factors**: Stored as Fixed-Point Scaled Integers (Scale 4). Non-terminating repeating fractions (e.g. 1/3) stored with integer numerator/denominator.
4. **Moving Average Cost (MAC)**: Stored as **Cost Micros (Scale 6)**: Unit cost in currency $\times 1,000,000$ (or minor units $\times 10,000$). 1.20 BDT = `1200000` micros.
5. **BigInt Arithmetic**: Intermediate products ($(Q_{\text{scaled}} \times C_{\text{micros}})$) use `BigInt` to prevent 64-bit integer overflow before scaling down.
6. **Tax & Discount Rounding**: Calculated using **Half-Up Rounding** at the line-item level.
7. **Prohibition**: JavaScript floating-point numbers are strictly forbidden for domain logic and calculations.
- **Why Needed**: Guarantees mathematical correctness across Android, iOS, Web, and Cloud Functions.
- **Performance Implications**: High-speed integer arithmetic natively supported across all JS engines.
- **Offline Implications**: Zero floating-point drift between offline client calculations and server validation.
- **Firestore Cost Implications**: Zero.
- **Security Implications**: Prevents rounding arbitrage attacks.
- **Future Migration Implications**: Seamlessly integrates with enterprise SQL/ledger systems.

---

## ADR-014: Two-Tier Invoice Numbering & Void Records (No Legal Gapless Claim)

### Status: Confirmed Decision (BD-04)
### Context
Demanding gapless invoice numbering across distributed offline devices creates an impossible concurrency problem when offline devices cannot coordinate a shared sequence counter. Pre-allocating numbers offline causes permanent gaps whenever an offline sale is cancelled or rejected.

### Decision
Implement a two-tier invoice numbering architecture:
1. **Provisional Reference ID**: Generated locally by the client for offline receipts: `PROV-{deviceId}-{timestamp}-{seq}`.
2. **Server-Confirmed Final Invoice Number**: Allocated **exclusively by the Cloud Function upon successful atomic commit** using an atomic tenant counter: `INV-{YYYY}-{000000}`.
3. **Void Records**: Issued invoices that are cancelled create an immutable void record. Sequence numbers are never reused or rolled back. Rejected provisional sales without an issued invoice number do NOT generate void records.
4. **Explicit Disclaimer**: **The system does NOT claim legally guaranteed gapless numbering** across distributed offline nodes.
- **Why Needed**: Reconciles the requirement for offline provisional billing with server-authoritative audit sequences without making false legal compliance claims.
- **Performance Implications**: Atomic counter increment inside Cloud Function transaction ($O(1)$).
- **Offline Implications**: Cashiers print provisional receipts offline; final invoice numbers are assigned upon sync.
- **Firestore Cost Implications**: 1 write to increment tenant sequence counter.
- **Security Implications**: Prevents invoice sequence spoofing by clients.
- **Future Migration Implications**: Compatible with government E-invoicing and fiscal tax portal APIs in V2.

---

## ADR-015: Sales Returns: Mandatory References, Cumulative Limits & Snapshotted COGS Reversal

### Status: Confirmed Decision (BD-08)
### Context
Returns must accurately reverse inventory and financial effects without distorting Moving Average Cost or placing damaged goods back into sellable inventory.

### Decision
1. **Mandatory References**: Every sales return line must reference `originalInvoiceId` and `originalInvoiceLineId`. Unreferenced returns are deferred to V2.
2. **Cumulative Return Limits**: Server enforces $\sum Q_{\text{returned}} \le Q_{\text{invoiced}}$ across all historical returns for that line item.
3. **Line Disposition**:
   - `GOOD`: Restores stock to active sellable inventory.
   - `DAMAGED`: Stock written off to loss; does not increase sellable inventory.
   - `EXPIRED`: Stock quarantined for disposal; not sellable.
   - `INSPECTION_REQUIRED`: Quarantined pending approval.
4. **COGS Reversal Invariant**: Cost of Goods Sold (COGS) reversal MUST use the **original sale line's snapshotted `unitCostAtSaleMicros`**, never the current MAC.
- **Why Needed**: Prevents merchants from suffering artificial profit inflation or deflation due to post-sale MAC fluctuations.
- **Performance Implications**: Evaluated in single atomic Cloud Function transaction.
- **Offline Implications**: Returns can be drafted offline and validated upon sync.
- **Firestore Cost Implications**: Standard operation footprint (~6 writes).
- **Security Implications**: Prevents cashiers from over-returning items or manipulating return costs.
- **Future Migration Implications**: Foundation for advanced RMA (Return Merchandise Authorization) workflows in V2.

---

## ADR-016: Operational Gross Margin Reporting vs. Deferred Statutory Accounting P&L

### Status: Confirmed Scope Boundary
### Context
Generating a true statutory accounting Profit & Loss (P&L) statement requires tracking operating expenses, rent, utilities, depreciation, payroll, and tax liabilities. Small shop owners need simple visibility into gross trading profit without confusing operational metrics with statutory accounting statements.

### Decision
Formal accounting P&L statements are **explicitly deferred to V2**. V1 reports provide **Operational Business Summaries**:
- Sales Register
- Purchase Register
- Stock Movement Ledger
- Customer Due Aging
- **Estimated Gross Margin Report**: Calculated as:
  $$\text{Estimated Gross Margin} = \text{Net Revenue} - \text{COGS (from snapshotted MAC)}$$
  Where $\text{Net Revenue} = \text{Gross Sales} - \text{Line Discounts}$. Discounts are never subtracted twice. Excludes sales taxes.
- Reports are explicitly labeled as operational estimates, not statutory financial statements.
- **Why Needed**: Prevents legal and tax confusion while delivering immediate operational value to shop owners.
- **Performance Implications**: Rapid query execution against indexed operational tables.
- **Offline Implications**: Available offline from local operational tables.
- **Firestore Cost Implications**: Zero extra cost.
- **Security Implications**: None.
- **Future Migration Implications**: Forms the gross profit component of a future full P&L module in V2.

---

## ADR-017: Customer Credit Limits: Due Visibility & Warnings Only in V1

### Status: Confirmed Decision (BD-02)
### Context
Emerging market retail often relies on relationship-based credit where cashiers allow trusted customers to exceed formal credit limits temporarily. Hard-blocking checkout can halt customer lines.

### Decision
In V1, customer credit limits function as **Due Visibility and Visual Warnings Only**:
- Customer outstanding due and credit limit are prominently displayed during POS checkout.
- If the sale causes total due to exceed the credit limit, an amber warning badge is displayed, but the cashier is **not hard-blocked** from completing the transaction.
- Hard credit limit enforcement is deferred to V2 (`OPEN — REQUIRES APPROVAL`).
- **Why Needed**: Prevents sales line friction while providing complete credit risk transparency.
- **Performance Implications**: Evaluated locally in microseconds.
- **Offline Implications**: Works offline against locally cached customer balance data.
- **Firestore Cost Implications**: Zero.
- **Security Implications**: None.
- **Future Migration Implications**: Can be upgraded to an enforceable policy toggle in V2.

---

## ADR-018: Purchase Freight Landing Excluded from V1 MAC Allocation

### Status: Confirmed Decision (BD-03)
### Context
Allocating freight and handling charges across multi-item purchase orders requires volumetric/weight distribution algorithms and creates complexity when items are partially received or returned.

### Decision
**Freight landing is excluded from V1 product MAC calculations**:
- Product unit purchase cost strictly equals the supplier invoiced item price.
- Inward freight and transportation charges are recorded as separate operational expense entries.
- Proportional landed cost freight allocation across product MAC is deferred to V2 (`OPEN — REQUIRES APPROVAL`).
- **Why Needed**: Ensures predictable, simple MAC calculations for non-technical shop owners in V1.
- **Performance Implications**: Simplifies purchase receiving math ($O(1)$).
- **Offline Implications**: Instant purchase receiving calculation offline.
- **Firestore Cost Implications**: Zero.
- **Security Implications**: None.
- **Future Migration Implications**: Landed cost allocation algorithms can be added in V2 as a configurable setting.

---

## ADR-019: Rejected Offline Sale Reconciliation & Evidence Preservation Protocol

### Status: Confirmed Decision (BD-05)
### Context
If a cashier completes an offline cash sale and collects cash from the customer, but the transaction is rejected by the server upon sync due to insufficient stock, deleting the transaction loses cash collection evidence, while driving stock negative violates inventory invariants.

### Decision
Implement the **Evidence Preservation & Reconciliation Protocol**:
1. When a sale fails server stock validation, the outbox record transitions to `REJECTED_CONFLICT`. **The record is NEVER deleted**.
2. **Authoritative stock balance is NEVER driven negative**.
3. The server generates a high-priority **Reconciliation Task** visible on the manager dashboard detailing:
   - Provisional reference ID, cashier UID, timestamp.
   - Products and quantities requested vs server available stock.
   - Cash amount collected from customer.
4. The manager resolves the discrepancy via one of two supported workflows:
   - *Workflow A (Physical Discrepancy)*: Manager executes an emergency physical stock adjustment (reason: `FOUND_STOCK_RECONCILIATION`), bringing stock balance up to cover the sale, and triggers a re-sync.
   - *Workflow B (Sale Annulment)*: Manager voids the provisional sale, records an operational cash refund, and updates customer balance.
- **Why Needed**: Protects cash auditability while upholding absolute non-negative inventory safety.
- **Performance Implications**: Conflict state handled asynchronously.
- **Offline Implications**: Cashier is notified via a prominent Conflict Alert banner.
- **Firestore Cost Implications**: Zero extra writes during rejection.
- **Security Implications**: Prevents cash shrinkage and maintains complete audit trails.
- **Future Migration Implications**: Forms the basis of an advanced store manager override approval queue in V2.

---

## ADR-020: Operational Report Exports: Basic CSV & Printable PDF in V1

### Status: Confirmed Decision (BD-06)
### Context
Merchants need to export sales registers, stock audit ledgers, and customer due balances for external tax filings and desktop analysis.

### Decision
Support **Basic CSV and Printable PDF Exports directly in V1**:
- Reports (Sales Register, Purchase Register, Stock Movement Ledger, Customer Due Aging, Estimated Gross Margin) export to standard RFC 4180 CSV files.
- Printable PDF generation includes embedded Bengali fonts (`Noto Sans Bengali` / `Kalpurush`) for bilingual legibility.
- **Why Needed**: Essential operational requirement for SME accounting and tax compliance.
- **Performance Implications**: Client-side streaming generation; zero server compute load.
- **Offline Implications**: Exports execute 100% offline from local database queries.
- **Firestore Cost Implications**: Zero.
- **Security Implications**: Exports are strictly client-side and scoped to active tenant data.
- **Future Migration Implications**: Foundation for scheduled automated cloud exports in V2.

---

## ADR-021: Multi-Tenant Business Lifecycle: Soft Deactivation

### Status: Confirmed Decision (BD-07)
### Context
Businesses may close or cancel subscriptions. Hard deleting business data immediately destroys tax audit trails and prevents audit compliance.

### Decision
Implement **Soft Deactivation (`isArchived: true`)**:
- When a business owner cancels or deactivates, the business document sets `isArchived: true`, revoking all active member write access.
- All historical invoices, purchase records, stock ledger entries, and party balances remain locked and read-only.
- **Permanent retention duration remains `OPEN — REQUIRES APPROVAL`** (pending legal tax audit determination, e.g. 5 vs 7 years).
- **Why Needed**: Guarantees compliance with commercial tax record retention laws.
- **Performance Implications**: Single document update.
- **Offline Implications**: Client halts sync for archived business.
- **Firestore Cost Implications**: Storage costs for archived data (~$0.198/GiB/mo).
- **Security Implications**: Security rules immediately block writes when `isArchived == true`.
- **Future Migration Implications**: Enables automated compliance archiving pipelines in V2.

---

## ADR-022: Purchase Returns Accounting: Invoiced Supplier Credit vs. Carrying Value Asset Deduction

### Status: Confirmed Decision (BD-09)
### Context
When returning goods to a supplier, the supplier credits the merchant at the original invoiced purchase cost. However, the inventory asset value on the balance sheet is carried at current Moving Average Cost (MAC), which may have drifted due to subsequent purchases.

### Decision
Implement **Dual-Value Purchase Return Accounting**:
1. **Supplier Credit**: The supplier payable balance is credited for the exact original purchase price: $\text{Credit} = Q_{\text{return}} \times C_{\text{purchase}}$.
2. **Inventory Asset Deduction**: Authoritative inventory valuation is reduced by the current carrying cost: $\Delta \text{Valuation} = Q_{\text{return}} \times \text{MAC}_{\text{current}}$.
3. **Variance Tracking**: Any difference between invoiced return credit and inventory carrying cost reduction is explicitly recorded in `valuation_difference_minor`:
   $$\text{Valuation Difference} = (Q_{\text{return}} \times C_{\text{purchase}}) - (Q_{\text{return}} \times \text{MAC}_{\text{current}})$$
4. Moving Average Cost is recalculable based on the remaining inventory quantity and asset value.
- **Why Needed**: Prevents supplier balance discrepancies while keeping inventory asset valuation mathematically true to physical reality.
- **Performance Implications**: Handled in single atomic Cloud Function transaction ($O(1)$).
- **Offline Implications**: Purchase returns drafted offline and validated upon sync.
- **Firestore Cost Implications**: Standard operation footprint.
- **Security Implications**: Prevents inventory valuation distortion.
- **Future Migration Implications**: Maps directly to standard ERP purchase return variance accounts.
