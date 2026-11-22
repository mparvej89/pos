# Universal Business Management SaaS — Security Architecture (Canonical V1)

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Defense Principle:** Multi-Layered Perimeter & Server-Authoritative Integrity.

---

## 1. Multi-Tenant Security & Isolation Model

Tenant isolation is enforced across three defensive layers:
1. **Network & Identity Perimeter**: Firebase Authentication with cryptographically signed JSON Web Tokens (JWT) containing custom claims (`businessId`, `role: 'owner'`).
2. **Database Authorization Perimeter**: Cloud Firestore Security Rules validating that every request's `request.auth.token.businessId` strictly matches the path `{businessId}` and prohibiting any direct client writes to sensitive financial or inventory collections.
3. **Application & Ledger Integrity Perimeter**: Sensitive transactions (Sales, Purchases, Returns, Payments, Adjustments) execute exclusively via Cloud Functions under the Firebase Admin SDK, with server-side validation against `businesses/{businessId}/members/{uid}`.

```
       [Client Request with Auth JWT & App Check Token]
                              │
                              ▼
       ┌───────────────────────────────────────────────┐
       │ Firebase Auth & App Check Verification        │
       │ Token Claims: { businessId: X, role: 'owner'} │
       └──────────────────────┬────────────────────────┘
                              │
               ┌──────────────┴──────────────┐
               │                             │
               ▼                             ▼
        [Direct Reads]             [Transactional Writes]
               │                             │
               ▼                             ▼
     ┌──────────────────┐          ┌──────────────────────────────────┐
     │ Firestore Rules  │          │ Cloud Functions v2 (Admin SDK)   │
     │ - Default-deny   │          │ - Verify member doc in DB        │
     │ - Auth & Tenant  │          │ - Zod Schema Validation          │
     │ - Block balances │          │ - Idempotency & Payload Hash     │
     │ - Block ledgers  │          │ - Single Atomic Firestore Tx     │
     └──────────────────┘          └──────────────────────────────────┘
```

---

## 2. Authentication, Onboarding & Revocation Lifecycle

### 2.1 Complete Business Onboarding Sequence
1. **User Signup**: User creates account via Firebase Authentication (Email/Password or Phone OTP).
2. **Business Creation Request**: Client calls authenticated Cloud Function `createBusiness({ name, industryType, currency, ... })`.
3. **Server-Side Validation**:
   - Verifies caller UID is authenticated and does not already own an active business in V1.
4. **Atomic Resource Creation**:
   - Creates root document `businesses/{businessId}`.
   - Creates membership document `businesses/{businessId}/members/{uid}` with `role: 'owner'`, `isActive: true`.
5. **Claims Minting**: Cloud Function sets custom claims:
   ```json
   {
     "businessId": "biz_01HQ7ABC",
     "role": "owner"
   }
   ```
6. **Client Token Refresh**: Client invokes `getIdToken(true)` to receive refreshed claims.
7. **Authorized Access**: Client accesses tenant resources with verified claims and active membership.

### 2.2 Server-Side Membership Revocation
- Custom claims act as an efficient routing hint for Firestore Security Rules.
- **Sensitive Operations Invariant**: Cloud Functions **never rely solely on client-supplied IDs or potentially stale token claims**. Inside the atomic transaction, the Cloud Function directly reads `businesses/{businessId}/members/{callerUid}`. If the member is deactivated or deleted, the transaction is rejected immediately with `permission-denied`.

---

## 3. Comprehensive Cloud Firestore Security Rules (`firestore.rules`)

The security rules guarantee default-deny isolation, protect server-managed inventory balances, and completely block direct client writes to financial transaction collections:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Helper functions
    function isAuthenticated() {
      return request.auth != null;
    }

    function isTenant(businessId) {
      return isAuthenticated() && request.auth.token.businessId == businessId;
    }

    function isOwner(businessId) {
      return isTenant(businessId) && request.auth.token.role == 'owner';
    }

    // Default deny all root access
    match /{document=**} {
      allow read, write: if false;
    }

    // Top-level business document
    match /businesses/{businessId} {
      allow read: if isTenant(businessId);
      allow create: if false; // Must be created via createBusiness Cloud Function
      allow update: if isOwner(businessId)
                    // Protect server-managed sequence and ownership fields
                    && !request.resource.data.diff(resource.data).affectedKeys()
                        .hasAny(['nextInvoiceSequence', 'ownerUid', 'createdAt']);
      allow delete: if false; // Soft-archive only via isArchived: true

      // Members subcollection (Read-only to tenant members; managed by Cloud Functions)
      match /members/{userId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      // Master Data Subcollections (Categories, Units)
      match /categories/{categoryId} {
        allow read: if isTenant(businessId);
        allow create, update: if isOwner(businessId);
        allow delete: if false; // Soft-delete only
      }

      match /units/{unitId} {
        allow read: if isTenant(businessId);
        allow create, update: if isOwner(businessId);
        allow delete: if false;
      }

      // Products Subcollection: Protect inventory balances and MAC
      match /products/{productId} {
        allow read: if isTenant(businessId);
        allow create: if isOwner(businessId)
                      && request.resource.data.currentStockScaled == 0
                      && request.resource.data.movingAverageCostMicros == 0;
        allow update: if isOwner(businessId)
                      // Strictly block direct client writes to stock balances or MAC!
                      && !request.resource.data.diff(resource.data).affectedKeys()
                          .hasAny(['currentStockScaled', 'movingAverageCostMicros', 'totalValuationMinor', 'createdAt']);
        allow delete: if false; // Soft-archive only via isActive: false
      }

      // Product Batches (Managed exclusively via Cloud Functions upon purchase/return)
      match /product_batches/{batchId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      // Parties (Customers & Suppliers)
      match /parties/{partyId} {
        allow read: if isTenant(businessId);
        allow create: if isOwner(businessId)
                      && request.resource.data.currentBalanceMinor == 0
                      && request.resource.data.unallocatedCreditMinor == 0;
        allow update: if isOwner(businessId)
                      // Protect party balance projections from direct client tampering!
                      && !request.resource.data.diff(resource.data).affectedKeys()
                          .hasAny(['currentBalanceMinor', 'unallocatedCreditMinor', 'createdAt']);
        allow delete: if false;
      }

      // Stock Ledger (APPEND-ONLY, NO CLIENT WRITES)
      match /stock_ledger/{entryId} {
        allow read: if isTenant(businessId);
        allow write: if false; // Written exclusively by Cloud Functions
      }

      // Stock Balances (PROJECTION, NO CLIENT DIRECT WRITES)
      match /stock_balances/{balanceId} {
        allow read: if isTenant(businessId);
        allow write: if false; // Updated exclusively by Cloud Functions
      }

      // Invoices, Purchases, Receipts, Returns & Financial Collections (READ-ONLY TO CLIENT)
      match /invoices/{invoiceId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /purchases/{purchaseId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /purchase_receipts/{receiptId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /sales_returns/{returnId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /purchase_returns/{returnId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /payments/{paymentId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /payment_allocations/{allocationId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /unallocated_advances/{advanceId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /refunds/{refundId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /payment_reversals/{reversalId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /opening_balances/{balanceId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /valuation_adjustments/{adjId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /stock_adjustments/{adjId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /reconciliation_tasks/{taskId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      match /tombstones/{tombstoneId} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      // Daily Summaries (AGGREGATIONS, READ-ONLY TO CLIENT)
      match /daily_summaries/{dateStr} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }

      // Idempotency Keys (MANAGED EXCLUSIVELY BY SERVER)
      match /idempotency_keys/{key} {
        allow read: if isTenant(businessId);
        allow write: if false;
      }
    }
  }
}
```

---

## 4. Firebase Cloud Storage Security Rules (`storage.rules`)

Cloud Storage stores business logos and receipts:

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /businesses/{businessId}/{allPaths=**} {
      allow read: if request.auth != null && request.auth.token.businessId == businessId;
      allow write: if request.auth != null 
                  && request.auth.token.businessId == businessId
                  && request.auth.token.role == 'owner'
                  && request.resource.size < 5 * 1024 * 1024 // 5MB max
                  && request.resource.contentType.matches('image/(jpeg|png|webp)');
    }
  }
}
```

---

## 5. Firebase App Check & Cloud Functions Middleware

1. **Firebase App Check Enforcement**:
   - All Cloud Functions callables (`submitSale`, `submitPurchase`, `adjustStock`, `submitReturn`, `submitPayment`) verify valid Firebase App Check tokens (Play Integrity on Android, DeviceCheck/App Attest on iOS, reCAPTCHA Enterprise on Web).
   - App Check is enforced as a perimeter bot filter, but **never replaces server-side database authorization**.
2. **Payload Sanitization & Strict Typing (Zod)**:
   - All callable inputs are validated using Zod schemas enforcing integer bounds, positive quantities, non-empty strings, and rejecting unrecognized fields.
3. **Rate Limiting**:
   - In-memory rate limiting throttles requests to a maximum of 60 submissions per minute per user.
