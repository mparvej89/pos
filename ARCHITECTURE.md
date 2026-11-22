# Universal Business Management SaaS — System Architecture (Canonical V1)

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Core Architectural Philosophy:** Simple Outside, Powerful Inside.  
**System Invariant:** Absolute Inventory Integrity & Zero Financial Data Loss.

---

## 1. Architectural Philosophy & Layered Structure

The application is structured according to **Clean Architecture / Hexagonal Architecture** combined with an **Offline-First, Server-Authoritative** execution model.

```
+-----------------------------------------------------------------------------------+
|                           PRESENTATION LAYER (Ionic 8 + Angular 19)              |
|   [POS Search UI]   [Inventory UI]   [Parties UI]   [Reports UI]   [Settings UI]  |
|                                    |                                              |
|                           APPLICATION LAYER (Services & State)                    |
|   [SalesFacade]  [InventoryFacade]  [SyncEngine]  [AuthService]  [NetworkMonitor] |
|                                    |                                              |
|                           DOMAIN CORE (Pure Logic, 0 External Deps)               |
|   - FixedPointMath (BigInt)        - Unit Conversion Engine      - Tax Calculation|
|   - Moving Average Cost Engine     - Stock Invariants            - Payload Hasher |
+------------------------------------+----------------------------------------------+
                                     |
               +---------------------+---------------------+
               |                                           |
+--------------v--------------------------+  +-------------v------------------------+
|   LOCAL INFRASTRUCTURE ADAPTER (Client) |  |   REMOTE INFRASTRUCTURE (Cloud)      |
|  - StorageAbstractionPort               |  |  - Firebase Auth & App Check         |
|  - SQLiteAdapter (@capacitor-sqlite)    |  |  - Cloud Functions v2 (Node 22 / TS) |
|  - IndexedDbAdapter (Dexie.js)          |  |  - Cloud Firestore (NoSQL Document)  |
|  - Persistent Outbox Queue (sync_queue) |  |  - Firebase Cloud Storage            |
+-----------------------------------------+  +--------------------------------------+
```

### Key Architectural Invariants
1. **Decoupled Domain Core with BigInt Safety**: Business rules (Moving Average Cost calculation, fixed-point math, unit conversions, line discounts) are pure TypeScript classes with zero framework or platform dependencies. All intermediate multiplication operations utilize `BigInt` to eliminate 64-bit float precision drift and 53-bit integer overflow. BigInts are converted to safe 64-bit integers before Firestore serialization.
2. **Unified Storage Abstraction**: Application services interact exclusively with the asynchronous `IStorageAdapter` port. Real SQLite is used on Android/iOS; real IndexedDB is used on Web.
3. **Exact Decimal & Numerical Strategy**: IEEE 754 floating-point numbers are strictly forbidden for domain logic. Currency is stored in Integer Minor Units (scale 2); quantities and conversion factors are stored as Fixed-Point Scaled Integers (scale 4); MAC is stored in micro-units (scale 6).
4. **Provisional Local State vs. Server-Authoritative Execution**:
   - Offline sales are committed locally as provisional transactions with status `LOCAL_PENDING`.
   - The UI displays `"Provisional (Local - Unconfirmed)"`. An offline transaction is **never claimed as server-confirmed** until server validation succeeds.
   - The server validates authoritative stock in a **single atomic Firestore transaction**. If stock is insufficient, the transaction is **rejected with `STOCK_INSUFFICIENT_CONFLICT`**.
   - **Negative stock is never silently created**.
5. **Operational Subledger (No Full Double-Entry in V1)**:
   - Full double-entry General Ledger, journals, and formal P&L are **deferred to V2**.
   - V1 maintains authoritative records for Purchases, Sales, Returns, Payments, and Allocations.
   - Customer and supplier balances are derived projections, 100% rebuildable from underlying records.
6. **Single Atomic Idempotency Commit with Payload Hashing**:
   - Every client outbox record holds a stable UUID v4 (`clientOperationId`) reused on all retries.
   - The server validates the payload hash against existing idempotency records and commits all effects in **one atomic Firestore transaction** (no separate `IN_PROGRESS` write).

---

## 2. Canonical V1 Scope vs. Deferred Features

| Feature Area | Canonical V1 Scope | Deferred to Future Releases (V2.0+) |
|---|---|---|
| **POS Input Method** | Touch-optimized indexed text search (Name, SKU, Category) | Camera barcode scanning, physical USB/Bluetooth HID barcode guns |
| **Barcode Management** | Text entry of SKU/barcode string | Automated barcode generation, label printing, thermal barcode rendering |
| **Product Structure** | Single products with custom attributes and multiple units | Matrix variants (Color × Size × Material variant grids) |
| **Printing & Invoices** | Printable PDF generation & standard Web/OS system printing | ESC/POS USB and Bluetooth thermal printer drivers |
| **Customer Credit Limit** | Due visibility & visual warning banners during checkout | Hard blocking cashier sales checkout |
| **Purchase Freight** | Excluded from MAC; recorded as separate operational expense | Proportional landed cost freight allocation across product MAC |
| **Invoice Numbering** | Server-issued sequential final numbers (`INV-YYYY-000000`) with immutable void records | Distributed offline sequence allocation; legally guaranteed gapless sequence |
| **Reporting Exports** | Basic CSV and printable PDF exports | Advanced scheduled automated reports and external BI integrations |
| **Financial Accounting** | Subledger transaction tracking: Purchases, Sales, Returns, Payments, Allocations | Full double-entry General Ledger, Journal entries, Chart of Accounts, Trial Balance |
| **Financial Reporting** | Operational reports & explicitly labeled Estimated Gross Margin | Formal statutory Profit & Loss (P&L) statements, Balance Sheet |
| **Inventory Validation**| Strict server-enforced non-negative stock (rejection on conflict) | Permissive negative stock with post-hoc physical audit workflow |
| **Inventory Valuation** | Moving Average Cost (MAC) | FIFO (First-In, First-Out), LIFO, Specific Identification |
| **Tenancy & Branches** | Single User Account, Single Business, Single Branch, Single Warehouse | Multiple businesses per user, multi-branch UI, multi-warehouse transfers |
| **User Access Control** | Owner account only (full administrative control) | Granular Role-Based Access Control (Cashier, Manager, Accountant) |
| **Localization** | English and Bengali (বাংলা) | Hindi, Arabic, Spanish, French |

---

## 3. High-Level Subsystems

### 3.1 Authentication, Membership & Tenant Context
- **Onboarding Sequence**:
  1. User signs up via Firebase Authentication.
  2. Client calls authenticated Cloud Function `createBusiness`.
  3. Server validates uniqueness, creates `businesses/{businessId}` document and `businesses/{businessId}/members/{uid}` document with `role: 'owner'`.
  4. Server sets custom claims `{ businessId, role: 'owner' }`.
  5. Client refreshes token and gains authorized access.
- **Server-Side Security Enforcement**: Cloud Functions independently verify caller membership against `businesses/{businessId}/members/{uid}` inside database transactions, never relying exclusively on client parameters or potentially stale token claims.

### 3.2 Unified Storage Port & Testing Matrix
Application services interact exclusively with the `IStorageAdapter` port:
```typescript
export interface IStorageAdapter {
  initialize(businessId: string): Promise<void>;
  executeTransaction<T>(work: (tx: ITransactionContext) => Promise<T>): Promise<T>;
  get<T>(collection: string, id: string): Promise<T | null>;
  query<T>(collection: string, criteria: QueryCriteria): Promise<T[]>;
  put<T extends { id: string }>(collection: string, item: T): Promise<void>;
  putBatch<T extends { id: string }>(collection: string, items: T[]): Promise<void>;
  delete(collection: string, id: string): Promise<void>;
  clearDatabase(): Promise<void>;
}
```

#### Multi-Environment Testing Strategy:
- **Node / Test Runner**: SQLite WASM integration (`@capacitor-community/sqlite` + `jeep-sqlite`).
- **Real Browser**: Native browser IndexedDB runner.
- **Android Device / Emulator**: Capacitor native SQLite with SQLCipher.
- **iOS Simulator / Device**: Capacitor native SQLite with Keychain key management.
- **Supplementary CI**: `fake-indexeddb` used strictly for supplementary pipeline checks, explicitly noted as **not proof of native browser IndexedDB behavior**.

### 3.3 Returns, Refunds & Reversals Subsystem
- **Sales Returns**: Requires reference to `originalInvoiceId` and `originalInvoiceLineId`. Cumulative return limit enforced ($\sum Q_{\text{returned}} \le Q_{\text{invoiced}}$). Line items support disposition (`GOOD`, `DAMAGED`, `EXPIRED`, `INSPECTION_REQUIRED`).
  - **COGS Reversal Invariant**: Reverses cost using the original sale line's snapshotted `unitCostAtSaleMicros`, never the current MAC.
- **Purchase Returns**: Mandatory reference to `originalPurchaseId` and `originalPurchaseLineId`. Deducts stock at current MAC. Credits supplier at original purchase price ($Q \times C_{\text{purchase}}$). Variance is recorded separately in `valuation_adjustments` as `valuationDifferenceMinor`.
- **Refunds & Credits**: Integrates with customer/supplier balance projections or issues cash refunds.

### 3.4 Two-Tier Invoicing Architecture
- **Provisional Reference**: Generated locally for offline receipts: `PROV-{deviceId}-{timestamp}-{seq}`.
- **Server-Confirmed Final Invoice Number**: Allocated exclusively by Cloud Function upon successful atomic commit: `INV-{YYYY}-{000000}`.
- **Void Records**: Issued invoices that are cancelled create an immutable void record. Sequence numbers are never reused or rolled back. Rejected provisional sales without an issued invoice number do NOT generate void records. **The system does not claim legally guaranteed gapless numbering** across offline distributed nodes.

### 3.5 Outbox Engine & Categorized Retry
- Every local mutation generates a stable `clientOperationId` (UUID v4) and persists to `sync_queue`.
- **Error Classification across 8 States**:
  - *Transient Network/Server Errors*: State = `TRANSIENT_BACKOFF`. Retried with exponential backoff up to 5 minutes. Never permanently discarded.
  - *Authentication Failures*: State = `AUTH_REQUIRED`. Pauses sync; prompts user re-auth.
  - *Permanent Conflicts*: State = `REJECTED_CONFLICT`. Preserves record; creates reconciliation task; does not block independent outbox items.
  - *Lifecycle Triggers*: Best-effort background sync + guaranteed sync attempts on App Resume and App Launch.
  - *Deletion Safety*: Pending local data is **never deleted before explicit server acknowledgement**.

### 3.6 Inbound Delta Synchronization
- Ordered composite query: `orderBy('updatedAt', 'asc').orderBy('__name__', 'asc')`.
- Paginated with cursors (`startAfter(lastUpdatedAt, lastDocId).limit(PAGE_SIZE)`).
- Soft-delete tombstones (`isDeleted: true`, `deletedAt`) retained for 90 days.
- Cursors persisted locally only after the fetched page is committed to local storage.
- If offline $> 90$ days, client executes a **Full Baseline Snapshot Sync**.
- 5-second safe overlap window handles commit latencies.

### 3.7 Proved Firestore Transaction Capacity (CR-10)
A transaction budget analysis was conducted for a maximum-sized 50-line sales checkout:
- **Max Reads**:
  - 50 stock balances reads = 50 reads
  - 50 product batch reads (if batch tracking enabled) = 50 reads
  - 1 customer party record read = 1 read
  - 1 idempotency record lookup = 1 read
  - 1 tenant metadata read (invoice sequence counter) = 1 read
  - **Total Reads**: **103 reads**
- **Max Writes**:
  - 1 invoice document = 1 write
  - 50 stock ledger append entries = 50 writes
  - 50 stock balances projection updates = 50 writes
  - 50 product batch projection updates = 50 writes
  - 1 customer party balance update = 1 write
  - 1 idempotency key document = 1 write
  - 1 tenant metadata sequence update = 1 write
  - 1 daily summary projection update = 1 write
  - **Total Writes**: **155 writes**
- **Transaction Totals**: **258 total operations $\ll 500$ Firestore limit**. Total payload size $\approx 75$ KB $\ll 10$ MB Firestore payload limit. Operations requiring atomic validation are never silently split.
