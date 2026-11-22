# Universal Business Management SaaS — Database Schema (Canonical V1)

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Precision Standard:** Fixed-Point Scaled Integers & Integer Minor Units (Zero Floating-Point)

---

## 1. Precision & Numerical Storage Standard

To eliminate floating-point rounding errors and cross-platform discrepancies, all numeric values adhere to strict integer scaling:

| Domain | Storage Format | Scaling Multiplier | Example Storage | Human Representation |
|---|---|---|---|---|
| **Currency & Money** | Integer Minor Units | $\times 100$ (Scale 2) | `15050` | 150.50 BDT / INR |
| **Stock Quantities** | Scaled Integer | $\times 10,000$ (Scale 4) | `25000` | 2.5000 Units / Kg |
| **Unit Conversion Factors** | Scaled Integer / Rational | $\times 10,000$ (Scale 4) | `240000` | 24.0000 (1 ctn = 24 pcs) |
| **Moving Average Cost (MAC)** | Cost Micros | $\times 1,000,000$ (Scale 6) | `1250000` | 1.2500 BDT unit cost |

### Intermediate Math & BigInt Safety Rule
Intermediate multiplications ($(Q_{\text{scaled}} \times C_{\text{micros}})$) exceed safe 53-bit JavaScript integer limits (`Number.MAX_SAFE_INTEGER` = $9,007,199,254,740,991$) when evaluating high-volume transactions. All multiplication, division, and rounding operations in the domain core **must execute using `BigInt`** before scaling down to standard integer minor units. BigInts are converted to safe 64-bit integer numbers before Firestore serialization.

---

## 2. Cloud Firestore Document Model

All tenant data lives under the hierarchical path `businesses/{businessId}/...` ensuring strict tenant isolation.

### 2.1 Tenant & Master Data Collections

#### `businesses/{businessId}`
```json
{
  "businessId": "biz_01HQ7ABC",
  "name": "Al-Madina General Store",
  "ownerUid": "usr_99XKZL",
  "industryType": "grocery",
  "contactPhone": "+8801700000000",
  "email": "owner@almadina.com",
  "address": "Holding 12, Road 4, Sector 7, Uttara, Dhaka",
  "currency": "BDT",
  "currencySymbol": "৳",
  "taxMode": "exclusive", // "inclusive" | "exclusive"
  "enableBatchTracking": true,
  "enableExpiryAlerts": true,
  "expiryAlertDays": 30,
  "nextInvoiceSequence": 1042, // Server-managed atomic counter
  "isArchived": false,
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-11-21T07:30:00.000Z"
}
```

#### `businesses/{businessId}/members/{uid}` *(Server-Side Security Enforcement)*
```json
{
  "uid": "usr_99XKZL",
  "businessId": "biz_01HQ7ABC",
  "role": "owner",
  "isActive": true,
  "createdAt": "2026-01-01T00:00:00.000Z"
}
```

#### `businesses/{businessId}/categories/{categoryId}`
```json
{
  "categoryId": "cat_beverages",
  "name": "Beverages",
  "nameBn": "পানীয়",
  "parentId": null,
  "isActive": true,
  "isDeleted": false,
  "updatedAt": "2026-11-21T07:30:00.000Z"
}
```

#### `businesses/{businessId}/units/{unitId}`
```json
{
  "unitId": "unit_pcs",
  "name": "Piece",
  "nameBn": "পিস",
  "shortCode": "pcs",
  "isBaseUnit": true,
  "baseUnitId": null,
  "conversionFactorScaled": 10000, // 1.0000 (Scale 4)
  "rationalNumerator": 1,
  "rationalDenominator": 1,
  "isDeleted": false,
  "updatedAt": "2026-11-21T07:30:00.000Z"
}
```

#### `businesses/{businessId}/products/{productId}`
```json
{
  "productId": "prod_napa_500",
  "name": "Napa 500mg Tablet",
  "nameBn": "নাপা ৫০০ মিগ্রা",
  "sku": "MED-NAP-500",
  "barcode": "8941100123456", // Reference text string
  "categoryId": "cat_medicine",
  "baseUnitId": "unit_pcs",
  "purchasePriceMinor": 120, // 1.20 BDT
  "retailPriceMinor": 150,   // 1.50 BDT
  "wholesalePriceMinor": 135, // 1.35 BDT
  "minStockAlertScaled": 500000, // 50.0000 pcs
  "locationRack": "Shelf B-2",
  "hasBatchExpiry": true,
  "customFields": {
    "generic_name": "Paracetamol",
    "dosage_form": "Tablet"
  },
  "branchId": "main",     // Architectural readiness
  "warehouseId": "main",  // Architectural readiness
  "isActive": true,
  "isArchived": false,
  "isDeleted": false,
  "currentStockScaled": 4500000, // Protected server projection: 450.0000 pcs
  "movingAverageCostMicros": 1200000, // Protected server projection: 1.2000 BDT (Scale 6)
  "totalValuationMinor": 54000, // Protected server projection: 540.00 BDT
  "createdAt": "2026-02-10T08:00:00.000Z",
  "updatedAt": "2026-11-21T07:30:00.000Z"
}
```

#### `businesses/{businessId}/product_batches/{batchId}`
```json
{
  "batchId": "batch_nap_2026_09",
  "productId": "prod_napa_500",
  "batchNumber": "B202609A",
  "mfgDate": "2026-01-15T00:00:00.000Z",
  "expiryDate": "2028-01-14T00:00:00.000Z",
  "purchaseCostMicros": 1200000, // 1.2000 BDT (Informational historical lot cost)
  "currentStockScaled": 4500000, // 450.0000 pcs
  "status": "ACTIVE", // "ACTIVE" | "EXPIRED" | "DAMAGED" | "QUARANTINED"
  "updatedAt": "2026-11-21T07:30:00.000Z"
}
```

---

### 2.2 Authoritative Inventory & Costing Layer

#### `businesses/{businessId}/stock_ledger/{ledgerEntryId}` *(Append-Only Authoritative)*
```json
{
  "ledgerEntryId": "stk_led_901234",
  "productId": "prod_napa_500",
  "batchId": "batch_nap_2026_09",
  "branchId": "main",
  "warehouseId": "main",
  "movementType": "SALE", // "PURCHASE_RECEIVE" | "SALE" | "SALE_RETURN" | "PURCHASE_RETURN" | "ADJUSTMENT"
  "referenceDocType": "SALES_INVOICE",
  "referenceDocId": "inv_2026_00101",
  "referenceLineId": "inv_line_01",
  "quantityScaledDelta": -500000, // -50.0000 pcs (Signed scaled integer)
  "unitCostMicros": 1200000, // 1.2000 BDT (Cost snapshot at moment of movement)
  "balanceAfterScaled": 4500000, // 450.0000 pcs
  "macBeforeMicros": 1200000,
  "macAfterMicros": 1200000,
  "stockDisposition": "GOOD", // "GOOD" | "DAMAGED" | "EXPIRED" | "INSPECTION_REQUIRED"
  "notes": "Invoice #INV-2026-00101 line 01",
  "createdById": "usr_99XKZL",
  "createdAt": "2026-11-21T09:00:00.000Z"
}
```

#### `businesses/{businessId}/stock_balances/{productId_branchId_warehouseId}` *(Derived Projection)*
```json
{
  "id": "prod_napa_500_main_main",
  "productId": "prod_napa_500",
  "branchId": "main",
  "warehouseId": "main",
  "currentStockScaled": 4500000, // 450.0000 pcs
  "movingAverageCostMicros": 1200000, // 1.2000 BDT
  "totalValuationMinor": 54000, // 540.00 BDT
  "lastUpdatedLedgerEntryId": "stk_led_901234",
  "updatedAt": "2026-11-21T09:00:00.000Z"
}
```

---

### 2.3 Parties & Derived Balance Projections

#### `businesses/{businessId}/parties/{partyId}`
```json
{
  "partyId": "pty_cust_001",
  "partyType": "CUSTOMER", // "CUSTOMER" | "SUPPLIER"
  "name": "Karim Traders",
  "phone": "+8801811111111",
  "email": "karim@traders.com",
  "address": "Chawkbazar, Dhaka",
  "creditLimitMinor": 5000000, // 50,000.00 BDT (Warning threshold)
  "openingBalanceMinor": 0,
  "currentBalanceMinor": 1250000, // Derived projection: 12,500.00 BDT
  "unallocatedCreditMinor": 0,    // Excess payments advance
  "isActive": true,
  "isDeleted": false,
  "updatedAt": "2026-11-21T08:15:00.000Z"
}
```

---

### 2.4 Authoritative Sales, Invoices & Returns

#### `businesses/{businessId}/invoices/{invoiceId}`
```json
{
  "invoiceId": "inv_2026_00101",
  "provisionalRef": "PROV-DEV1-1732179600-001",
  "finalInvoiceNumber": "INV-2026-00101", // Null until server commit
  "isVoided": false,
  "customerId": "pty_cust_001",
  "customerName": "Karim Traders",
  "subtotalMinor": 1550000,
  "discountMinor": 50000,
  "taxMinor": 0,
  "grandTotalMinor": 1500000, // 15,000.00 BDT
  "totalCogsMinor": 1200000,  // 12,000.00 BDT
  "estimatedGrossMarginMinor": 300000, // 3,000.00 BDT
  "paidAmountMinor": 250000,  // Derived projection: 2,500.00 BDT
  "dueAmountMinor": 1250000,   // Derived projection: 12,500.00 BDT
  "paymentStatus": "PARTIAL", // "PAID" | "PARTIAL" | "UNPAID"
  "clientOperationId": "c4b8e21a-6d34-4b5c-a812-3291882d90ef",
  "serverConfirmedAt": "2026-11-21T09:00:02.105Z",
  "items": [
    {
      "lineId": "inv_line_01",
      "productId": "prod_napa_500",
      "productName": "Napa 500mg Tablet",
      "batchId": "batch_nap_2026_09",
      "batchNumber": "B202609A",
      "unitId": "unit_pcs",
      "conversionFactorScaled": 10000, // Snapshot: 1.0000
      "quantityScaled": 500000, // 50.0000 pcs
      "baseQuantityScaled": 500000,
      "returnedQuantityScaled": 100000, // Cumulative return tracking: 10.0000 pcs
      "unitPriceMinor": 150, // 1.50 BDT
      "unitCostAtSaleMicros": 1200000, // 1.2000 BDT (Cost snapshot for return COGS)
      "cogsMinor": 6000, // 60.00 BDT
      "lineTotalMinor": 7500 // 75.00 BDT
    }
  ]
}
```

#### `businesses/{businessId}/sales_returns/{returnId}`
```json
{
  "returnId": "ret_2026_0005",
  "originalInvoiceId": "inv_2026_00101",
  "customerId": "pty_cust_001",
  "returnTotalMinor": 1500, // 15.00 BDT
  "totalCogsReversedMinor": 1200, // 12.00 BDT (Calculated from unitCostAtSaleMicros snapshot)
  "refundType": "CUSTOMER_CREDIT", // "CUSTOMER_CREDIT" | "CASH_REFUND"
  "clientOperationId": "e1f9a03b-12d8-4f51-b892-749281a8c3d1",
  "serverConfirmedAt": "2026-11-21T10:00:00.000Z",
  "items": [
    {
      "originalInvoiceLineId": "inv_line_01",
      "productId": "prod_napa_500",
      "batchId": "batch_nap_2026_09",
      "quantityScaled": 100000, // 10.0000 pcs returned
      "unitCostAtSaleMicros": 1200000, // Snapshot from original sale line
      "stockDisposition": "GOOD", // "GOOD" (sellable) | "DAMAGED" | "EXPIRED" | "INSPECTION_REQUIRED"
      "lineReturnTotalMinor": 1500
    }
  ]
}
```

---

### 2.5 Purchases, Receiving Lifecycle & Purchase Returns

#### `businesses/{businessId}/purchases/{purchaseId}`
```json
{
  "purchaseId": "pur_2026_0042",
  "purchaseNumber": "PUR-2026-0042",
  "status": "RECEIVED", // "DRAFT" | "ORDERED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED"
  "supplierId": "pty_sup_002",
  "supplierInvoiceNo": "SQ-998811",
  "subtotalMinor": 2400000,
  "grandTotalMinor": 2400000, // 24,000.00 BDT
  "paidAmountMinor": 1000000, // Derived projection: 10,000.00 BDT
  "payableDueMinor": 1400000, // Derived projection: 14,000.00 BDT
  "paymentStatus": "PARTIAL",
  "clientOperationId": "a92b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d",
  "serverConfirmedAt": "2026-11-21T08:00:00.000Z",
  "items": [
    {
      "lineId": "pur_line_01",
      "productId": "prod_seclo_20",
      "batchNumber": "SC2026",
      "expiryDate": "2027-12-31T00:00:00.000Z",
      "unitId": "unit_box_100",
      "conversionFactorScaled": 1000000, // Snapshot: 100.0000
      "orderedQuantityScaled": 100000, // 10.0000 boxes
      "receivedQuantityScaled": 100000, // 10.0000 boxes physically received
      "returnedQuantityScaled": 20000, // 2.0000 boxes returned
      "baseQuantityScaled": 10000000, // 1000.0000 capsules
      "unitPurchasePriceMinor": 24000, // 240.00 BDT per box
      "unitCostMicros": 2400000, // 2.4000 BDT per capsule
      "lineTotalMinor": 2400000
    }
  ]
}
```

#### `businesses/{businessId}/purchase_receipts/{receiptId}`
```json
{
  "receiptId": "prc_2026_0019",
  "purchaseId": "pur_2026_0042",
  "receiptNumber": "REC-2026-0019",
  "receivedAt": "2026-11-21T08:00:00.000Z",
  "receivedById": "usr_99XKZL",
  "items": [
    {
      "purchaseLineId": "pur_line_01",
      "productId": "prod_seclo_20",
      "receivedQuantityScaled": 100000, // 10.0000 boxes received
      "batchNumber": "SC2026",
      "expiryDate": "2027-12-31T00:00:00.000Z"
    }
  ]
}
```

#### `businesses/{businessId}/purchase_returns/{returnId}`
```json
{
  "returnId": "pret_2026_0003",
  "originalPurchaseId": "pur_2026_0042",
  "supplierId": "pty_sup_002",
  "returnTotalMinor": 480000, // 4,800.00 BDT (Credited to supplier at purchase price)
  "inventoryCarryingDeductionMinor": 460000, // Deducted from inventory asset at MAC
  "valuationDifferenceMinor": 20000, // 200.00 BDT variance recorded separately
  "supplierAdjustmentType": "SUPPLIER_DEBIT", // "SUPPLIER_DEBIT" | "CASH_REFUND"
  "clientOperationId": "b1c2d3e4-f5a6-7b8c-9d0e-1f2a3b4c5d6e",
  "serverConfirmedAt": "2026-11-21T11:00:00.000Z",
  "items": [
    {
      "originalPurchaseLineId": "pur_line_01",
      "productId": "prod_seclo_20",
      "quantityScaled": 20000, // 2.0000 boxes returned
      "baseQuantityScaled": 2000000, // 200.0000 capsules
      "purchaseUnitCostMicros": 2400000, // Invoiced purchase price (Scale 6)
      "carryingUnitCostMicros": 2300000, // Current carrying MAC at return (Scale 6)
      "lineReturnTotalMinor": 480000
    }
  ]
}
```

---

### 2.6 Authoritative Payments, Allocations & Financial Adjustments

#### `businesses/{businessId}/payments/{paymentId}`
```json
{
  "paymentId": "pay_2026_0088",
  "partyId": "pty_cust_001",
  "partyType": "CUSTOMER",
  "paymentType": "INCOMING", // "INCOMING" (from customer) | "OUTGOING" (to supplier)
  "amountMinor": 500000, // 5,000.00 BDT
  "unallocatedAmountMinor": 0, // Decrements as allocations occur
  "paymentMethod": "CASH", // "CASH" | "BANK" | "MFS_BKASH" | "CHEQUE"
  "referenceNotes": "Cash payment at counter",
  "clientOperationId": "f9e8d7c6-b5a4-3210-9876-543210fedcba",
  "serverConfirmedAt": "2026-11-21T10:30:00.000Z"
}
```

#### `businesses/{businessId}/payment_allocations/{allocationId}`
```json
{
  "allocationId": "alc_2026_0142",
  "paymentId": "pay_2026_0088",
  "documentType": "SALES_INVOICE", // "SALES_INVOICE" | "PURCHASE"
  "documentId": "inv_2026_00101",
  "allocatedAmountMinor": 500000, // 5,000.00 BDT
  "createdAt": "2026-11-21T10:30:00.000Z"
}
```

#### `businesses/{businessId}/unallocated_advances/{advanceId}`
```json
{
  "advanceId": "adv_2026_0012",
  "partyId": "pty_cust_001",
  "paymentId": "pay_2026_0088",
  "amountMinor": 100000, // 1,000.00 BDT excess payment
  "remainingBalanceMinor": 100000,
  "createdAt": "2026-11-21T10:30:00.000Z"
}
```

#### `businesses/{businessId}/refunds/{refundId}`
```json
{
  "refundId": "ref_2026_0007",
  "partyId": "pty_cust_001",
  "referenceDocType": "SALES_RETURN", // "SALES_RETURN" | "RECONCILIATION_ANNULMENT"
  "referenceDocId": "ret_2026_0005",
  "amountMinor": 1500, // 15.00 BDT
  "paymentMethod": "CASH",
  "createdAt": "2026-11-21T10:35:00.000Z"
}
```

#### `businesses/{businessId}/payment_reversals/{reversalId}`
```json
{
  "reversalId": "rev_2026_0003",
  "originalPaymentId": "pay_2026_0088",
  "reason": "Bounced cheque / Bank reversal",
  "reversedAmountMinor": 500000,
  "createdAt": "2026-11-21T11:00:00.000Z"
}
```

#### `businesses/{businessId}/opening_balances/{openingBalanceId}`
```json
{
  "openingBalanceId": "op_bal_001",
  "partyId": "pty_cust_001",
  "amountMinor": 500000, // Positive: Customer owes business. Negative: Business owes party.
  "asOfDate": "2026-01-01T00:00:00.000Z",
  "createdAt": "2026-01-01T00:00:00.000Z"
}
```

#### `businesses/{businessId}/valuation_adjustments/{adjustmentId}`
```json
{
  "adjustmentId": "val_adj_2026_0009",
  "productId": "prod_seclo_20",
  "sourceDocType": "PURCHASE_RETURN", // "PURCHASE_RETURN" | "STOCK_AUDIT"
  "sourceDocId": "pret_2026_0003",
  "valuationDifferenceMinor": 20000, // 200.00 BDT variance recorded separately
  "reason": "Purchase return unit cost vs carrying MAC variance",
  "createdAt": "2026-11-21T11:00:00.000Z"
}
```

#### `businesses/{businessId}/stock_adjustments/{adjustmentId}`
```json
{
  "adjustmentId": "adj_2026_0014",
  "productId": "prod_napa_500",
  "batchId": "batch_nap_2026_09",
  "reason": "PHYSICAL_COUNT_DISCREPANCY", // "DAMAGED" | "THEFT" | "FOUND_STOCK_RECONCILIATION"
  "quantityScaledDelta": -100000, // -10.0000 pcs
  "unitCostMicros": 1200000,
  "notes": "Annual physical count reconciliation",
  "createdById": "usr_99XKZL",
  "createdAt": "2026-11-21T12:00:00.000Z"
}
```

#### `businesses/{businessId}/reconciliation_tasks/{taskId}`
```json
{
  "taskId": "rec_task_0042",
  "clientOperationId": "c4b8e21a-6d34-4b5c-a812-3291882d90ef",
  "provisionalRef": "PROV-DEV1-1732179600-001",
  "status": "OPEN", // "OPEN" | "RESOLVED_STOCK_ADJUSTED" | "RESOLVED_CASH_REFUNDED"
  "cashCollectedMinor": 150000, // 1,500.00 BDT collected offline
  "customerName": "Walk-in Cash Customer",
  "items": [
    {
      "productId": "prod_napa_500",
      "requestedQuantityScaled": 500000,
      "availableQuantityScaled": 200000
    }
  ],
  "createdAt": "2026-11-21T09:05:00.000Z"
}
```

---

### 2.7 Idempotency, Tombstones & Dashboard Summaries

#### `businesses/{businessId}/idempotency_keys/{clientOperationId}`
```json
{
  "clientOperationId": "c4b8e21a-6d34-4b5c-a812-3291882d90ef",
  "payloadHash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "operationType": "SALE",
  "receipt": {
    "invoiceId": "inv_2026_00101",
    "finalInvoiceNumber": "INV-2026-00101",
    "serverConfirmedAt": "2026-11-21T09:00:02.105Z"
  },
  "committedAt": "2026-11-21T09:00:02.105Z"
}
```

#### `businesses/{businessId}/tombstones/{tombstoneId}`
```json
{
  "tombstoneId": "tmb_prod_discontinued",
  "entityType": "PRODUCT", // "PRODUCT" | "PARTY" | "CATEGORY" | "UNIT"
  "entityId": "prod_old_item",
  "deletedAt": "2026-11-21T07:00:00.000Z",
  "expiresAt": "2027-02-19T07:00:00.000Z" // 90 days retention
}
```

#### `businesses/{businessId}/daily_summaries/{YYYY-MM-DD}` *(Derived Rebuildable Projection)*
```json
{
  "date": "2026-11-21",
  "totalSalesMinor": 12845000, // 128,450.00 BDT
  "salesCount": 85,
  "totalCogsMinor": 9820000,
  "estimatedGrossMarginMinor": 3025000, // 30,250.00 BDT
  "totalCashCollectedMinor": 9500000,
  "totalPurchasesMinor": 8000000,
  "updatedAt": "2026-11-21T09:00:02.105Z"
}
```

---

## 3. SQLite DDL Schema (Android / iOS Local Storage)

```sql
-- 1. Sync Cursors & Metadata
CREATE TABLE sync_metadata (
    entity_name TEXT PRIMARY KEY,
    last_updated_at TEXT NOT NULL DEFAULT '1970-01-01T00:00:00.000Z',
    last_doc_id TEXT NOT NULL DEFAULT '',
    last_change_seq INTEGER NOT NULL DEFAULT 0
);

-- 2. Master Products (No cascade delete)
CREATE TABLE products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_bn TEXT,
    sku TEXT UNIQUE,
    barcode TEXT,
    category_id TEXT,
    base_unit_id TEXT NOT NULL,
    purchase_price_minor INTEGER NOT NULL DEFAULT 0,
    retail_price_minor INTEGER NOT NULL DEFAULT 0,
    wholesale_price_minor INTEGER NOT NULL DEFAULT 0,
    min_stock_alert_scaled INTEGER NOT NULL DEFAULT 0,
    location_rack TEXT,
    has_batch_expiry INTEGER NOT NULL DEFAULT 0,
    custom_fields TEXT, -- JSON payload
    branch_id TEXT NOT NULL DEFAULT 'main',
    warehouse_id TEXT NOT NULL DEFAULT 'main',
    is_active INTEGER NOT NULL DEFAULT 1,
    is_archived INTEGER NOT NULL DEFAULT 0,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    current_stock_scaled INTEGER NOT NULL DEFAULT 0,
    moving_average_cost_micros INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);
CREATE INDEX idx_products_sku ON products(sku);
CREATE INDEX idx_products_name ON products(name);
CREATE INDEX idx_products_updated ON products(updated_at, id);

-- 3. Product Batches
CREATE TABLE product_batches (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    batch_number TEXT NOT NULL,
    mfg_date TEXT,
    expiry_date TEXT,
    purchase_cost_micros INTEGER NOT NULL,
    current_stock_scaled INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    updated_at TEXT NOT NULL,
    FOREIGN KEY(product_id) REFERENCES products(id)
);
CREATE INDEX idx_batches_product ON product_batches(product_id);

-- 4. Parties
CREATE TABLE parties (
    id TEXT PRIMARY KEY,
    party_type TEXT NOT NULL, -- 'CUSTOMER' | 'SUPPLIER'
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    address TEXT,
    credit_limit_minor INTEGER NOT NULL DEFAULT 0,
    current_balance_minor INTEGER NOT NULL DEFAULT 0,
    unallocated_credit_minor INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);
CREATE INDEX idx_parties_phone ON parties(phone);
CREATE INDEX idx_parties_name ON parties(name);

-- 5. Units
CREATE TABLE units (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_bn TEXT,
    short_code TEXT NOT NULL,
    is_base_unit INTEGER NOT NULL DEFAULT 1,
    base_unit_id TEXT,
    conversion_factor_scaled INTEGER NOT NULL DEFAULT 10000,
    rational_numerator INTEGER NOT NULL DEFAULT 1,
    rational_denominator INTEGER NOT NULL DEFAULT 1,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

-- 6. Categories
CREATE TABLE categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_bn TEXT,
    parent_id TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);

-- 7. Local Stock Ledger (Authoritative Local Append-Only)
CREATE TABLE local_stock_ledger (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    batch_id TEXT,
    movement_type TEXT NOT NULL,
    reference_doc_id TEXT NOT NULL,
    reference_line_id TEXT,
    quantity_scaled_delta INTEGER NOT NULL,
    unit_cost_micros INTEGER NOT NULL,
    balance_after_scaled INTEGER NOT NULL,
    stock_disposition TEXT NOT NULL DEFAULT 'GOOD',
    created_at TEXT NOT NULL
);

-- 8. Persistent Outbox Queue
CREATE TABLE sync_queue (
    queue_id TEXT PRIMARY KEY,
    client_operation_id TEXT UNIQUE NOT NULL,
    payload_hash TEXT NOT NULL,
    operation_type TEXT NOT NULL, -- 'SALE', 'PURCHASE', 'SALE_RETURN', 'PURCHASE_RETURN', 'PAYMENT', 'ADJUSTMENT'
    payload TEXT NOT NULL,        -- Canonical JSON
    status TEXT NOT NULL DEFAULT 'LOCAL_PENDING',
    retry_count INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    next_retry_at INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX idx_sync_queue_status ON sync_queue(status, next_retry_at);
```

---

## 4. IndexedDB Schema (Web Local Storage via Dexie.js)

```typescript
import Dexie, { Table } from 'dexie';

export class PosDatabase extends Dexie {
  products!: Table<ProductEntity, string>;
  product_batches!: Table<BatchEntity, string>;
  parties!: Table<PartyEntity, string>;
  categories!: Table<CategoryEntity, string>;
  units!: Table<UnitEntity, string>;
  local_stock_ledger!: Table<StockLedgerEntity, string>;
  sync_queue!: Table<SyncQueueEntity, string>;
  sync_metadata!: Table<SyncMetadataEntity, string>;

  constructor(businessId: string) {
    super(`pos_store_${businessId}`);
    this.version(4).stores({
      products: 'id, sku, name, categoryId, [updatedAt+id]',
      product_batches: 'id, productId, expiryDate, updatedAt',
      parties: 'id, partyType, phone, name, [updatedAt+id]',
      categories: 'id, parentId, updatedAt',
      units: 'id, isBaseUnit, baseUnitId',
      local_stock_ledger: 'id, productId, referenceDocId, createdAt',
      sync_queue: 'queueId, &clientOperationId, operationType, status, nextRetryAt',
      sync_metadata: 'entityName'
    });
  }
}
```
