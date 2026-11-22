# Universal Business Management SaaS — Project Requirements (Canonical V1)

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Product Philosophy:** Simple Outside, Powerful Inside.  
**Target Market:** Product-Based Small and Medium Enterprises (SMEs).

---

## 1. Product Objective & Target Verticals

The Universal Business Management SaaS is designed for non-technical retail, wholesale, and distribution shop owners. The system provides an intuitive, high-speed mobile and desktop interface backed by an enterprise-grade double-entry stock ledger, Moving Average Costing (MAC) engine, and a durable offline synchronization architecture.

### Target Product-Based Verticals:
- **Retail Shops & Boutiques** (apparel, footwear, gift shops)
- **Wholesale Businesses & Distributors** (carton/bulk quantity pricing, customer credit accounts)
- **Grocery Stores & Minimarts** (touch-based fast item entry, loose weight sales, rapid checkout)
- **Electronics & Appliances** (specification attributes, serial/warranty tracking fields)
- **Pharmacies & Healthcare Retail** (batch tracking, expiry date alerts, shelf locations)
- **Cosmetics & Personal Care** (batch tracking, brand/shade attributes)
- **Hardware & Building Materials** (multiple units: pieces, bundles, kg, tons, bags)
- **Stationery & Office Supplies** (packs, reams, dozens, singles)
- **Furniture & Home Furnishing** (dimensions, delivery tracking)

*Scope Exclusion*: Service-only businesses, vehicle servicing, and automobile repair garage workflows are **strictly excluded**.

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

## 3. Canonical Financial Precision Contract (CR-01)

### 3.1 Numerical Storage Standard
To eliminate floating-point rounding errors across platforms, all numbers use fixed integer scaling:
- **Currency Minor Units (`amount_minor`)**: Scale 2 ($\text{Currency} \times 100$). 150.50 BDT = `15050`. 1.20 BDT = `120`.
- **Stock Quantities (`quantity_scaled`)**: Scale 4 ($\text{Quantity} \times 10,000$). 2.5000 units = `25000`. 1.0000 unit = `10000`.
- **Unit Conversion Factor (`conversion_factor_scaled`)**: Scale 4 ($K \times 10,000$). Non-terminating rational fractions stored as numerator/denominator ($K_{\text{num}} / K_{\text{den}}$).
- **Cost Micros (`unit_cost_micros`)**: Scale 6 ($\text{Currency} \times 1,000,000$, or $\text{amount\_minor} \times 10,000$). 1.20 BDT = `1200000` micros. 1.0933 BDT = `1093333` micros.

### 3.2 Calculation Rules & BigInt Safety
- All intermediate multiplication operations ($(Q_{\text{scaled}} \times C_{\text{micros}})$) execute in `BigInt` to prevent 64-bit float precision drift and 53-bit integer overflow.
- Deterministic line-item Half-Up rounding:
  $$\text{roundHalfUp}(N, D) = \frac{N + (D / 2n)}{D}$$
- Line Total Minor: $\text{roundHalfUp}(Q_{\text{scaled}} \times \text{UnitPriceMinor}, 10,000n)$.
- Line COGS Minor: $\text{roundHalfUp}(Q_{\text{scaled}} \times \text{UnitCostMicros}, 100,000,000n)$.
- BigInts are converted to safe 64-bit integer numbers before Firestore serialization.

### 3.3 Independently Reconciled Financial Examples
1. **Purchase in Secondary Unit**: Purchase 10 Boxes of Paracetamol (Base unit: Piece; Conversion factor: 100 Pieces/Box) at 120.00 BDT per Box (`unitPriceMinor: 12000`). Total = 120,000 minor units (1,200.00 BDT).
2. **Unit Conversion to Base Qty**: Secondary Qty = 10.0000 boxes (`quantityScaled: 100000`). Base Qty = $10 \times 100 = 1,000.0000$ pieces (`10000000` scaled). Inward Base Unit Cost = $120,000 / 1,000 = 1.2000$ BDT (`1200000` micros).
3. **Purchase Discount**: 5% discount (6,000 minor) on 120,000 subtotal $\rightarrow$ Net amount = 114,000 minor (1,140.00 BDT). Net Inward Base Unit Cost = $114,000 \times 10,000 / 1,000 = 1,140,000$ micros (1.1400 BDT/piece).
4. **Purchase Tax**: Tax Exclusive 5% VAT (5,700 minor) $\rightarrow$ Total payable = 119,700 minor. Standard VAT is recorded separately in tax accounts; product inventory base unit cost remains 1,140,000 micros.
5. **MAC Recalculation**: Current stock = 500.0000 pieces (`5000000` scaled) at MAC 1.0000 BDT (`1000000` micros). Asset value = 50,000 minor. Inward = 1,000.0000 pieces at 1.1400 BDT (114,000 minor). Total stock = 1,500.0000 pieces (`15000000` scaled). Total asset value = 164,000 minor.
   $$\text{New MAC} = \text{roundHalfUp}(164,000 \times 100,000,000n, 15,000,000n) = 1,093,333\text{ micros (1.0933 BDT)}$$
6. **Sale COGS**: Sell 200.0000 pieces (`2000000` scaled) at retail price 1.50 BDT (`150` minor). Gross Revenue = 30,000 minor (300.00 BDT). Sale COGS = $\text{roundHalfUp}(2,000,000n \times 1,093,333n, 100,000,000n) = 21,867$ minor (218.67 BDT). Snapshotted `unitCostAtSaleMicros: 1093333`. Estimated Gross Margin = $30,000 - 21,867 = 8,133$ minor (81.33 BDT). Remaining stock = 1,300.0000 pieces. Asset value = $164,000 - 21,867 = 142,133$ minor.
7. **Sales Return (Good Condition)**: Customer returns 50.0000 pieces (`500000` scaled). Restores sellable stock to 1,350.0000 pieces. COGS reversal strictly uses snapshotted `unitCostAtSaleMicros` (`1093333`): $\text{COGS Reversal} = \text{roundHalfUp}(500,000n \times 1,093,333n, 100,000,000n) = 5,467$ minor. Restored Asset Value = $142,133 + 5,467 = 147,600$ minor. MAC remains 1,093,333 micros.
8. **Purchase Return**: Return 100.0000 pieces (`1000000` scaled) from purchase lot #3 (purchased at 1.1400 BDT = `1140000` micros). Supplier Credit = $100 \times 114 = 11,400$ minor (114.00 BDT). Inventory Asset Deduction at carrying MAC (`1093333` micros) = $\text{roundHalfUp}(1,000,000n \times 1,093,333n, 100,000,000n) = 10,933$ minor (109.33 BDT). Remaining stock = 1,250.0000 pieces. Remaining asset value = $147,600 - 10,933 = 136,667$ minor. New MAC = 1,093,336 micros.
9. **Valuation Adjustment**: Variance between supplier credit (11,400 minor) and inventory asset deduction (10,933 minor) = $11,400 - 10,933 = 467$ minor (4.67 BDT). Recorded explicitly in `valuation_adjustments` as `valuationDifferenceMinor: 467`.

---

## 4. Inventory Valuation & Stock Movement Architecture (CR-02, CR-03)

### 4.1 Product-Level MAC vs. Batch Lot Records
- **Product-Level MAC**: The **single authoritative valuation authority** for inventory asset value on the balance sheet.
- **Batch Lot Records**: Track physical lot parameters (batch number, manufacturing date, expiry date, initial lot purchase price as informational history, quantity, status).
- **Reconciliation Rule**: The sum of all active, quarantined, damaged, and expired batch quantities must equal the total product stock quantity across those dispositions. Authoritative sellable stock includes only `GOOD`/`ACTIVE` stock.
- **FEFO Principle**: First Expired, First Out is purely a stock selection recommendation for cashiers; it is completely decoupled from MAC cost calculations.

### 4.2 Complete MAC Lifecycle Rules
1. **Initial Purchase**: Inward unit cost becomes initial MAC.
2. **Subsequent Purchases**: Weighted average recalculation upon confirmed physical receiving.
3. **Sales**: MAC remains unchanged; COGS = $Q_{\text{sold}} \times \text{MAC}_{\text{current}}$.
4. **Good Sales Return**: Restores sellable stock; asset value restored at snapshotted `unitCostAtSaleMicros`.
5. **Damaged / Expired Sales Return**: Does NOT increase sellable stock; written off to quarantine/loss.
6. **Stock Write-Off (Loss/Theft/Disposal)**: Reduces stock; MAC remains unchanged; total valuation reduces by $Q \times \text{MAC}$.
7. **Positive Stock Adjustment (Found Stock)**: Increases stock at current MAC; total valuation increases by $Q \times \text{MAC}$.
8. **Negative Stock Adjustment (Discrepancy)**: Reduces stock at current MAC; total valuation decreases by $Q \times \text{MAC}$.
9. **Purchase Return**: Supplier credited at purchase price; inventory asset reduced at carrying MAC; variance recorded in `valuation_adjustments`.
10. **Zero Remaining Stock**: Stock = 0, asset value = 0. MAC resets; next purchase inward establishes new initial MAC.
11. **Purchase Receiving Corrections**: Reversing a purchase receipt reverses the ledger entry and recalculates MAC.

### 4.3 Purchase Receiving Lifecycle
- Purchases transition through formal states: `DRAFT` $\rightarrow$ `ORDERED` $\rightarrow$ `PARTIALLY_RECEIVED` $\rightarrow$ `RECEIVED` (or `CANCELLED`).
- Stock ledger entries and MAC recalculation occur **exclusively upon physical receiving** (`purchase_receipts`) for the exact received quantities (`receivedQuantityScaled`).
- Auto-fill and suggestion: Selecting an existing product during purchase auto-fills product metadata and suggests last purchase unit cost (editable per transaction).
- Duplicate line merging: Duplicate purchase lines merge only if unit price, unit of measure, conversion factor, batch number, expiry date, discount, and tax match identically.

---

## 5. Sales Billing, Invoicing & Returns Architecture (CR-04, CR-05, CR-06)

### 5.1 High-Speed Touch POS & Customer Dues
- POS register optimized for indexed text search (Name, SKU, Category) with sub-100ms response time.
- Customer due balance and credit limit are clearly displayed during checkout. If credit limit is exceeded, an amber warning banner is displayed, but cashier is **not hard-blocked** in V1.
- Payment allocation invariant: Payments cannot allocate more than invoice due balance. Excess payment becomes unallocated customer advance.

### 5.2 Two-Tier Invoicing Architecture
- **Provisional Reference ID**: Generated locally for offline receipts: `PROV-{deviceId}-{timestamp}-{sequence}`.
- **Server-Confirmed Final Invoice Number**: Allocated exclusively by Cloud Function upon successful atomic commit: `INV-{YYYY}-{000000}`.
- **Void Records**: Issued invoices that are cancelled create an immutable void record. Sequence numbers are never reused or rolled back. Rejected provisional transactions without an issued invoice number do NOT generate void records.
- **System Disclaimer**: The system does NOT claim legally guaranteed gapless numbering across offline distributed nodes.

### 5.3 Sales Returns Architecture
- Mandatory references: `originalInvoiceId` and `originalInvoiceLineId`.
- Cumulative return limit enforced server-side: $\sum Q_{\text{returned}} \le Q_{\text{invoiced}}$.
- Line disposition handling:
  - `GOOD`: Restores stock to sellable inventory.
  - `DAMAGED`: Quarantined as damaged stock; does not increase sellable inventory.
  - `EXPIRED`: Quarantined as expired stock; not sellable.
  - `INSPECTION_REQUIRED`: Quarantined pending manager inspection.
- Cost reversal invariant: COGS reversal strictly uses snapshotted `unitCostAtSaleMicros`, never the current MAC.

### 5.4 Offline Cash Collection Reconciliation Protocol (CR-09)
- When an offline sale where cash was collected is rejected upon sync due to insufficient stock, the outbox record transitions to `REJECTED_CONFLICT` and is **never deleted**.
- Authoritative stock balance is **never driven negative**.
- A high-priority **Reconciliation Task** is generated on the manager dashboard preserving local operation ID, payload, cash collected, timestamp, rejection reason, and customer reference.
- Authorized resolution paths:
  1. Manager physical count adjustment (`FOUND_STOCK_RECONCILIATION`), bringing stock up to cover the sale, followed by re-sync.
  2. Manager sale annulment with operational cash refund to customer.

---

## 6. Unit Conversion & Master Data Migration Policy (CR-16, CR-17)

- **Base Unit Immutability**: The base unit of measure (UOM) for a product is permanent and immutable once created.
- **Historical Snapshot Invariant**: All transactions snapshot the exact unit conversion factor ($K_{\text{num}} / K_{\text{den}}$) at the moment of creation.
- **Future Conversion Updates**: Updating a secondary unit conversion factor applies strictly to future transactions. It **never triggers retroactive recalculation of historical transactions or stock ledger records**.
- **Product Soft Archival**: Deleting a product performs soft archival (`isActive: false`, `isArchived: true`). Hard-deletes and cascading deletions are strictly forbidden to preserve historical audit integrity.

---

## 7. Operational Dashboard & Reporting Suite (CR-14, CR-15)

- **Derived Dashboard Projections**: KPI cards read from single `daily_summaries/YYYY-MM-DD` documents. Incorporates sales, purchases, returns, and payments. Features local cache data freshness indicator.
- **Operational Reports Suite (with CSV & PDF Exports)**:
  - Sales Register (Date range, customer, payment status, discount, net amount, gross margin).
  - Purchase Register (Purchases by supplier, invoice number, amount paid, balance due).
  - Inventory Valuation Report (Current stock, base unit, MAC, total asset value).
  - Stock Movement Ledger (Item audit trail showing chronological openings, purchases, sales, returns, and adjustments).
  - Customer Due Aging & Supplier Payable Summary.
  - **Estimated Gross Margin Report**:
    $$\text{Estimated Gross Margin} = \text{Net Revenue} - \text{COGS (from snapshotted MAC)}$$
    Where $\text{Net Revenue} = \text{Gross Sales} - \text{Line Discounts}$. Discounts are never subtracted twice. Excludes sales tax. Explicitly labeled as an operational estimate, not statutory accounting P&L.
- **Bilingual Support**: Full English and Bengali (বাংলা) support across all screens, messages, notifications, and generated PDF invoices with embedded Unicode fonts (`Noto Sans Bengali` / `Kalpurush`).
