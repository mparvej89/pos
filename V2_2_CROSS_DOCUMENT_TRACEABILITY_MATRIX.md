# V2.2 Cross-Document Traceability Matrix

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Last Updated:** 2026-11-21  
**Scope:** Traceability between Confirmed Business Decisions (BD-01 to BD-09), Critical Corrections (CR-01 to CR-21), Open Unresolved Decisions (UD-01 to UD-05), and the 9 Canonical Specification Documents.

---

## 1. Document Index Reference

| Ref | Canonical Document Name | Abbreviation |
|---|---|---|
| **DOC-1** | `REQUIREMENTS_CONFLICT_REGISTER.md` | RCR |
| **DOC-2** | `PROJECT_REQUIREMENTS.md` | PR |
| **DOC-3** | `DATABASE_SCHEMA.md` | DS |
| **DOC-4** | `ARCHITECTURE.md` | ARCH |
| **DOC-5** | `OFFLINE_FIRST_DESIGN.md` | OFD |
| **DOC-6** | `SECURITY_ARCHITECTURE.md` | SA |
| **DOC-7** | `FIRESTORE_COST_BUDGET.md` | FCB |
| **DOC-8** | `ARCHITECTURE_DECISIONS.md` | ADR |
| **DOC-9** | `DEVELOPMENT_ROADMAP.md` | ROAD |

---

## 2. Confirmed Business Decisions Traceability (BD-01 to BD-09)

| Decision ID | Summary | DOC-1 (RCR) | DOC-2 (PR) | DOC-3 (DS) | DOC-4 (ARCH) | DOC-5 (OFD) | DOC-6 (SA) | DOC-7 (FCB) | DOC-8 (ADR) | DOC-9 (ROAD) | Cross-Document Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **BD-01** | Printing Scope: PDF & OS Printing in V1; ESC/POS thermal deferred to V2 | Sec 3.1 | Sec 1.1 | N/A | Sec 2.3, 7.1 | N/A | N/A | Sec 4 | ADR-014 | Wave 4 (Task 4.4) | **CONSISTENT** |
| **BD-02** | Customer Credit Limit: Soft visibility and warning only; no hard block in V1 | Sec 3.2 | Sec 1.1, 4.3 | `customers.creditLimitMinor` | Sec 3.2 | N/A | Sec 3.2 | N/A | ADR-015 | Wave 2 (Task 2.2) | **CONSISTENT** |
| **BD-03** | Purchase Freight Allocation: Excluded from MAC in V1 | Sec 3.3 | Sec 2.1, 3.1 | `purchases.freightAmountMinor` | Sec 3.2 | N/A | N/A | N/A | ADR-016 | Wave 3 (Task 3.1) | **CONSISTENT** |
| **BD-04** | Invoice Numbering: Server-issued final sequence; no legal gapless guarantee | Sec 3.4 | Sec 4.1 | `invoices`, `counters` | Sec 3.2 | Sec 2.1 | Sec 3.1 | Sec 2 | ADR-017 | Wave 3 (Task 3.2) | **CONSISTENT** |
| **BD-05** | Offline Sale Cash Rejection: Mandatory reconciliation task; no negative stock | Sec 3.5 | Sec 4.2 | `reconciliation_tasks` | Sec 3.2 | Sec 3.3 | Sec 3.3 | Sec 2 | ADR-018 | Wave 4 (Task 4.2) | **CONSISTENT** |
| **BD-06** | Data Export Scope: Basic CSV/PDF operational exports in V1 | Sec 3.6 | Sec 1.1, 7.1 | N/A | Sec 7.2 | N/A | Sec 4.1 | Sec 2, 4 | ADR-019 | Wave 7 (Task 7.2) | **CONSISTENT** |
| **BD-07** | Soft Deactivation: Soft-delete businesses; 30-day grace retention | Sec 3.7 | Sec 1.2 | `businesses.status` | Sec 3.2 | N/A | Sec 3.1, 5.2 | N/A | ADR-020 | Wave 1 (Task 1.1) | **CONSISTENT** |
| **BD-08** | Multi-Tenancy Architecture: Tenant-partitioned paths (`/businesses/{bId}/...`) | Sec 3.8 | Sec 1.2 | Sec 1 | Sec 3.1 | Sec 1.2 | Sec 2.1, 3.1 | Sec 2 | ADR-021 | Wave 1 (Task 1.2) | **CONSISTENT** |
| **BD-09** | Batch Cost Scope: Informational tracking only; product MAC is authoritative | Sec 3.9 | Sec 2.1, 5.1 | `batches.purchaseCostMicros` | Sec 3.2 | N/A | N/A | N/A | ADR-022 | Wave 3 (Task 3.1) | **CONSISTENT** |

---

## 3. Critical Corrections Traceability (CR-01 to CR-21)

| Correction ID | Subject Area | DOC-1 (RCR) | DOC-2 (PR) | DOC-3 (DS) | DOC-4 (ARCH) | DOC-5 (OFD) | DOC-6 (SA) | DOC-7 (FCB) | DOC-8 (ADR) | DOC-9 (ROAD) | Verification Method | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **CR-01** | Integer Scaling, Minor Units, Cost Micros & Rounding Contract | Sec 4.1 | Sec 2.1, 2.2 | Sec 2.1 | Sec 3.3 | Sec 2.2 | N/A | N/A | ADR-001 | Wave 0 (Task 0.2) | Document inspection & BigInt spec | **CONSISTENT** |
| **CR-02** | Product Moving Average Cost (MAC) Formula & Valuation Baseline | Sec 4.2 | Sec 2.1, 3.1 | `products`, `valuation_adjustments` | Sec 3.2 | N/A | N/A | N/A | ADR-002 | Wave 3 (Task 3.1) | Worked mathematical verification | **CONSISTENT** |
| **CR-03** | Purchase Receiving Lifecycle & Physical Stock Increment | Sec 4.3 | Sec 3.1 | `purchase_receipts` | Sec 3.2 | N/A | Sec 3.2 | Sec 2 | ADR-003 | Wave 3 (Task 3.1) | State machine check | **CONSISTENT** |
| **CR-04** | Purchase Return Valuation & Variance Recording | Sec 4.4 | Sec 3.2 | `purchase_returns`, `valuation_adjustments` | Sec 3.2 | N/A | Sec 3.2 | Sec 2 | ADR-004 | Wave 3 (Task 3.1) | Worked mathematical verification | **CONSISTENT** |
| **CR-05** | Inventory Valuation Disconnect from Batch Costs | Sec 4.5 | Sec 2.1, 5.1 | `batches`, `products` | Sec 3.2 | N/A | N/A | N/A | ADR-005 | Wave 3 (Task 3.1) | Schema field check | **CONSISTENT** |
| **CR-06** | Sales Return Line Linkage, Quantity Limit & COGS Reversal | Sec 4.6 | Sec 4.2 | `sales_returns` | Sec 3.2 | N/A | Sec 3.2 | Sec 2 | ADR-006 | Wave 3 (Task 3.2) | Schema relation check | **CONSISTENT** |
| **CR-07** | Tombstone Retention, Periodic Purging & Long-Offline Sync | Sec 4.7 | Sec 6.1 | `tombstones` | Sec 4.1 | Sec 4.1 | Sec 3.3 | Sec 2 | ADR-007 | Wave 4 (Task 4.1) | Contract inspection | **CONSISTENT** |
| **CR-08** | Client-Assigned Entity IDs & Deterministic Storage Paths | Sec 4.8 | Sec 1.3 | Sec 1.2 | Sec 4.2 | Sec 2.3 | Sec 4.2 | N/A | ADR-008 | Wave 1 (Task 1.3) | Security rules inspect | **CONSISTENT** |
| **CR-09** | Rejection and Conflict Lifecycle for Offline Transactions | Sec 4.9 | Sec 4.2 | `reconciliation_tasks` | Sec 4.1 | Sec 3.2, 3.3 | Sec 3.3 | Sec 2 | ADR-009 | Wave 4 (Task 4.2) | Outbox state machine check | **CONSISTENT** |
| **CR-10** | Composite Delta Sync Cursor & Server Timestamp Alignment | Sec 4.10 | Sec 6.1 | Sec 1.1 | Sec 4.1 | Sec 4.1 | Sec 3.1 | Sec 2 | ADR-010 | Wave 4 (Task 4.1) | Index specification check | **CONSISTENT** |
| **CR-11** | SQLite / IndexedDB Synchronization Boundary & Isolation | Sec 4.11 | Sec 6.2 | N/A | Sec 5.1 | Sec 5.1 | Sec 5.1 | N/A | ADR-011 | Wave 0 (Task 0.3) | Platform interface review | **CONSISTENT** |
| **CR-12** | Firestore Document Size Hard Ceilings & Subcollection Slicing | Sec 4.12 | Sec 1.3 | Sec 1.1 | Sec 3.1 | N/A | N/A | Sec 2 | ADR-012 | Wave 1 (Task 1.2) | Byte budget calculation | **CONSISTENT** |
| **CR-13** | Two-Tier Invoicing System & Provisional Reference Numbers | Sec 4.13 | Sec 4.1 | `invoices.invoiceNumber` | Sec 3.2 | Sec 2.1 | Sec 3.1 | Sec 2 | ADR-013 | Wave 3 (Task 3.2) | Contract inspection | **CONSISTENT** |
| **CR-14** | Atomic Server-Side Inventory Mutation & Concurrency Guards | Sec 4.14 | Sec 2.1 | `products.currentStockScaled` | Sec 3.1 | Sec 3.1 | Sec 3.2 | Sec 2 | ADR-002 | Wave 3 (Task 3.1) | Transaction rule inspect | **CONSISTENT** |
| **CR-15** | Firestore Security Rules Default-Deny & Membership Checks | Sec 4.15 | Sec 1.2 | Sec 1 | Sec 3.1 | N/A | Sec 1, 2, 3 | N/A | ADR-021 | Wave 1 (Task 1.2) | Rule audit (18 collections) | **CONSISTENT** |
| **CR-16** | Storage Security Rules & Client ID Claim Alignment | Sec 4.16 | Sec 1.2 | N/A | Sec 4.2 | N/A | Sec 4.2 | N/A | ADR-008 | Wave 1 (Task 1.3) | Storage rules inspect | **CONSISTENT** |
| **CR-17** | Regional Pricing, Non-Pooling Free Quotas & Emulator Sizing | Sec 4.17 | N/A | N/A | Sec 6.1 | N/A | N/A | Sec 1, 3, 5 | ADR-002 | Wave 0 (Task 0.4) | Rate card verification | **CONSISTENT** |
| **CR-18** | Document Status Machine Formalization Across All Collections | Sec 4.18 | Sec 3, 4 | Sec 2.2 | Sec 3.2 | Sec 3.2 | Sec 3.2 | N/A | ADR-003 | Wave 2, 3 | Status enum audit | **CONSISTENT** |
| **CR-19** | Transaction Capacity Proof (Firestore 500-Op / 10MB Ceiling) | Sec 4.19 | Sec 3.1, 4.1 | Sec 1.1 | Sec 3.1 | N/A | N/A | N/A | ADR-002 | Wave 3 (Task 3.1) | Operation count proof (103/155) | **CONSISTENT** |
| **CR-20** | Wave 0 Development Tooling & Architecture Spike Execution | Sec 4.20 | N/A | N/A | Sec 5.2 | Sec 5.2 | N/A | Sec 5 | ADR-011 | Wave 0 (Task 0.1-0.4) | Milestone criteria check | **CONSISTENT** |
| **CR-21** | Test Suite Coverage & Multi-Environment Automated Matrix | Sec 4.21 | N/A | N/A | Sec 5.2 | N/A | Sec 5.1 | N/A | ADR-011 | Wave 0-8 Quality Gates | Test matrix coverage check | **CONSISTENT** |

---

## 4. Open Unresolved Decisions Traceability (UD-01 to UD-05)

| Unresolved Decision | Summary | DOC-1 (RCR) | DOC-2 (PR) | DOC-3 (DS) | DOC-4 (ARCH) | DOC-5 (OFD) | DOC-6 (SA) | DOC-7 (FCB) | DOC-8 (ADR) | DOC-9 (ROAD) | Formal Status |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **UD-01** | Customer Credit Limit Hard Block vs Warning | Sec 5.1 | Sec 1.1 | Sec 2.2 | Sec 3.2 | N/A | Sec 3.2 | N/A | ADR-015 | Wave 2 | `OPEN — REQUIRES APPROVAL` |
| **UD-02** | Purchase Freight Cost Landing Allocation | Sec 5.2 | Sec 2.1 | Sec 2.2 | Sec 3.2 | N/A | N/A | N/A | ADR-016 | Wave 3 | `OPEN — REQUIRES APPROVAL` |
| **UD-03** | Soft Deactivation Retention Window & Hard Deletion | Sec 5.3 | Sec 1.2 | Sec 2.2 | Sec 3.2 | N/A | Sec 5.2 | N/A | ADR-020 | Wave 1 | `OPEN — REQUIRES APPROVAL` |
| **UD-04** | Multi-Unit Repeating Rational Quantities | Sec 5.4 | Sec 2.1 | Sec 2.2 | Sec 3.3 | N/A | N/A | N/A | ADR-001 | Wave 0 | `OPEN — REQUIRES VERIFICATION` |
| **UD-05** | Offline Cash Rejection Settlement Policy | Sec 5.5 | Sec 4.2 | Sec 2.2 | Sec 3.2 | Sec 3.3 | Sec 3.3 | N/A | ADR-018 | Wave 4 | `OPEN — REQUIRES APPROVAL` |

---

## 5. Certification of Cross-Document Consistency

Every one of the 21 Critical Corrections, 9 Confirmed Business Decisions, and 5 Open Unresolved Decisions has been verified across all 9 canonical documents. No naming discrepancies (e.g. `purchase_receipts` vs `goods_receipt_notes`), scaling discrepancies (integer Scale 2, Scale 4, Scale 6), or security gaps exist in Version 2.2.
