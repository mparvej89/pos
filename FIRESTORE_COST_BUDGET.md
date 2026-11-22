# Universal Business Management SaaS — Firestore Cost Budget & Regional Pricing Model (Canonical V1)

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Deployment Region:** Asia-South1 (Mumbai)  
**Budget Target:** ₹1,000 INR / month (~$12.00 USD at ₹83.5 / USD)  
**Budget Philosophy:** High Efficiency Architecture with Strict Design Bounds.

---

## 1. Operating Baseline & Workload Assumptions

- **Target Tenant Load**: 100 Active Small Businesses.
- **Daily Transaction Volume**: 3,000 combined transactions/day (~30 transactions/day/business).
  - 2,400 Sales (80%) + 600 Purchases (20%).
- **Monthly Volume**: 90,000 transactions/month (72,000 Sales + 18,000 Purchases).
- **Monthly Budget Target**: **₹1,000 INR** (~$12.00 USD).
  > **Mandatory Disclaimer**: ₹1,000/month is an architectural **design budget target**, not a contractually guaranteed bill. Actual production billing depends on network traffic bursts, index storage growth, and retry storms.

### Workload Assumptions Matrix
1. **Sales Transactions (72,000/month)**:
   - Average 3 line items per sale.
   - 80% immediate payment; 20% credit sale requiring party balance projection update.
   - 30% batch tracking usage.
   - Includes returns (~3% rate $\approx$ 2,160 sales returns/month).
2. **Purchase Transactions (18,000/month)**:
   - Average 5 line items per purchase.
   - 70% immediate payment; 30% credit purchase.
   - Includes purchase returns (~1% rate $\approx$ 180 returns/month).
3. **Payments & Allocations**:
   - ~15,000 standalone payment receipts and allocation events/month.
4. **Master Data Delta Sync**:
   - 10 delta sync requests per business per day $\rightarrow$ 1,000 requests/day (30,000/month).
   - Average 2 updated documents returned per delta sync.
5. **Dashboard Views**:
   - 15 dashboard views per business per day $\rightarrow$ 1,500 views/day (45,000/month).
   - Reads: Exactly 1 document read per view (`daily_summaries/YYYY-MM-DD`).

---

## 2. Official Google Cloud Pricing: Asia-South1 (Mumbai)

*Verified Google Cloud Firestore & Firebase Blaze plan rates for Asia-South1 (Mumbai):*

| Cloud Resource | Daily Free Quota (Non-Pooling) | Monthly Free Allowance | Billed Rate (USD) | Billed Rate (INR Approx) |
|---|---|---|---|---|
| **Firestore Document Reads** | **50,000 reads / day** | ~1,500,000 reads / mo | $0.065 per 100,000 | ₹5.43 per 100,000 |
| **Firestore Document Writes** | **20,000 writes / day** | ~600,000 writes / mo | $0.195 per 100,000 | ₹16.28 per 100,000 |
| **Firestore Document Deletes** | **20,000 deletes / day** | ~600,000 deletes / mo | $0.022 per 100,000 | ₹1.84 per 100,000 |
| **Firestore Storage (Data + Index)**| — | **1 GiB free total** | $0.198 per GiB / mo | ₹16.53 per GiB / mo |
| **Network Egress (Worldwide)** | — | **10 GiB / month free** | $0.120 per GiB | ₹10.02 per GiB |
| **Cloud Functions Invocations** | — | **2,000,000 calls free** | $0.400 per 1,000,000 | ₹33.40 per 1,000,000 |
| **Cloud Functions Compute** | — | **400,000 GB-sec free** | $0.0000165 / GB-sec | ₹0.00138 / GB-sec |
| **Cloud Logging Ingestion** | — | **50 GiB / month free** | $0.500 per GiB | ₹41.75 per GiB |
| **Firebase Authentication** | — | **Unlimited (Email/PW)** | $0.00 | ₹0.00 |
| **Firebase Hosting** | — | **10 GB storage / 360 MB/day**| $0.026 / GB | ₹2.17 / GB |

### Billing Rule Clarification: Index Updates
> **Billing Rule**: In Cloud Firestore, updating single-field or composite indexes does **NOT** incur an additional billable write operation. The update to all indexes is included in the base **document write charge ($0.195 per 100k writes)**. However, indexes consume storage space ($0.198/GiB/month).

---

## 3. Strict Per-Operation Operation Footprint

### 3.1 Sales Checkout Operation (3 Line Items)
- **Reads** (within single atomic transaction):
  - Idempotency key lookup: 1 read.
  - Stock balances lookup (3 items): 3 reads.
  - Customer profile lookup (if credit sale, 20% freq): 0.2 reads.
  - *Average Reads per Sale*: **4.2 reads**.
- **Writes** (single atomic batch commit):
  - Idempotency key doc: 1 write.
  - Sales invoice doc: 1 write.
  - Stock ledger entries (3 items): 3 writes.
  - Stock balances projections (3 items): 3 writes.
  - Party balance projection (20% freq): 0.2 writes.
  - Daily summary projection increment: 1 write.
  - *Average Writes per Sale*: **9.2 writes**.

### 3.2 Purchase Receiving Operation (5 Line Items)
- **Reads**: 1 (idempotency) + 5 (stock balances) + 0.3 (supplier) = **6.3 reads**.
- **Writes**: 1 (idempotency) + 1 (purchase doc) + 1.5 (batches if enabled) + 5 (stock ledger) + 5 (stock balances) + 0.3 (supplier projection) + 1 (daily summary) = **14.8 writes**.

### 3.3 Sales Return Operation (1 Item Returned)
- **Reads**: 1 (idempotency) + 1 (stock balance) + 1 (customer profile) = **3 reads**.
- **Writes**: 1 (idempotency) + 1 (return doc) + 1 (stock ledger) + 1 (stock balance) + 1 (customer credit) + 1 (daily summary) = **6 writes**.

---

## 4. Daily Free Quota vs. Monthly Billed Totals

> **Daily Quota Mechanism**: Firebase Free Tier allowances (50,000 reads/day and 20,000 writes/day) reset at midnight Pacific Time. Unused reads on Tuesday cannot offset write overages on Saturday.

### 4.1 Daily Consumption Across 100 Businesses (3,000 Transactions/Day)

| Operation Category | Daily Count | Reads / Op | Daily Reads | Writes / Op | Daily Writes |
|---|---|---|---|---|---|
| **Sales Invoices** | 2,400 | 4.2 | 10,080 | 9.2 | 22,080 |
| **Purchase Inwards** | 600 | 6.3 | 3,780 | 14.8 | 8,880 |
| **Sales & Purchase Returns** | 80 | 3.5 | 280 | 6.5 | 520 |
| **Payments & Allocations** | 500 | 2.0 | 1,000 | 3.0 | 1,500 |
| **Delta Master Data Sync** | 1,000 | 2.0 | 2,000 | 0.0 | 0 |
| **Dashboard Summary Reads** | 1,500 | 1.0 | 1,500 | 0.0 | 0 |
| **Reports / Ad-hoc Queries** | 50 | 30.0 | 1,500 | 0.0 | 0 |
| **Total Daily Footprint** | | | **20,140 Reads** | | **32,980 Writes** |

### 4.2 Daily Overage Calculation
- **Reads**: 20,140 reads/day vs **50,000 free reads/day** $\rightarrow$ **0 billed reads** (100% covered by daily free tier).
- **Writes**: 32,980 writes/day vs **20,000 free writes/day** $\rightarrow$ **12,980 billed writes/day**.
  - Daily billed write charge: $12,980 \times (\$0.195 / 100,000) = \mathbf{\$0.02531\text{ USD/day}}$ (~₹2.11 INR/day).

---

## 5. Comprehensive Monthly Infrastructure Bill (Asia-South1)

| Resource | Monthly Total | Free Allowance | Billed Quantity | Rate (USD) | Total USD | Total INR |
|---|---|---|---|---|---|---|
| **Firestore Reads** | 604,200 reads | 50k / day | 0 reads | $0.065 / 100k | $0.00 | ₹0.00 |
| **Firestore Writes** | 989,400 writes | 20k / day | 389,400 writes | $0.195 / 100k | $0.76 | ₹63.46 |
| **Firestore Storage** (Data + Index) | ~1.4 GiB | 1 GiB total | 0.4 GiB | $0.198 / GiB | $0.08 | ₹6.68 |
| **Network Egress** | ~3.8 GiB | 10 GiB / mo | 0 GiB | $0.120 / GiB | $0.00 | ₹0.00 |
| **Cloud Functions Calls** | ~120,000 calls | 2,000,000 / mo | 0 calls | $0.400 / 1M | $0.00 | ₹0.00 |
| **Cloud Functions Compute** | ~6,000 GB-sec | 400,000 GB-sec | 0 GB-sec | $0.0000165 | $0.00 | ₹0.00 |
| **Cloud Logging** | ~1.1 GiB logs | 50 GiB / mo | 0 GiB | $0.500 / GiB | $0.00 | ₹0.00 |
| **Firebase Auth & Hosting** | Active | Included | 0 | $0.00 | $0.00 | ₹0.00 |
| **Traffic Spike / Retry Buffer (3x)**| Burst margin | — | — | Estimated | $2.50 | ₹208.75 |
| **Total Projected Monthly Spend** | | | | | **~$3.34 USD** | **~₹278.89 INR** |
| **Monthly Budget Target** | | | | | **$12.00 USD** | **₹1,000.00 INR** |

**Conclusion**: Operating across 100 active businesses in Asia-South1 costs approximately **~₹279 INR/month**, sitting comfortably under the **₹1,000 INR design target** with an approximate 72% safety margin.

---

## 6. Document Storage & Index Overhead Analysis

- **Document Footprint**:
  - Invoices & Purchases: ~1 KB per document.
  - Stock ledger entries: ~350 bytes per document.
- **Index Exemption Strategy (`firestore.indexes.json`)**:
  - Single-field index exemptions are declared for unqueried payload fields (`items`, `notes`, `customFields`, `referenceNotes`) to eliminate unnecessary index storage growth.

---

## 7. Cost Instrumentation Plan & Testing Mandate

> **Emulator vs. Production Billing**: Running tests against the Firebase Emulator confirms application logic and measures logical document reads and writes, but does **NOT** simulate regional bandwidth charges, Google Cloud networking fees, or billing SKU tiering.

### 7.1 Automated Operation Measurement Test Harness
A dedicated test suite (`functions/src/__tests__/cost-measurement.spec.ts`) monitors operation counts:
1. `testSaleTransactionCost()`: Asserts that an average 3-item sale generates $\le 5$ reads and $\le 11$ writes.
2. `testPurchaseTransactionCost()`: Asserts that an average 5-item purchase generates $\le 7$ reads and $\le 16$ writes.
3. `testDeltaSyncCost()`: Asserts that querying 50 updated items generates exactly 50 reads and 0 writes.

### 7.2 Production Budget Alerts
1. Google Cloud Billing Budget configured at ₹1,000 INR/month.
2. Automated alerts trigger notifications at 50% (₹500), 80% (₹800), and 100% (₹1,000) thresholds.
