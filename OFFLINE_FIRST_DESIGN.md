# Universal Business Management SaaS — Offline-First Design (Canonical V1)

**Specification Version:** 2.2  
**Status:** REVISED — PENDING ONE-TIME INDEPENDENT AUDIT AND FINAL APPROVAL  
**Data Safety Invariant:** Zero Data Loss & Absolute Inventory Integrity.

---

## 1. Core Principles & Operational Guarantees

In retail and wholesale environments across emerging markets, network drops and intermittent internet connectivity are common daily occurrences. The application is designed to be **Fully Functional Offline**:

1. **Durable Local Queuing Before UI Success**: Transactions executed offline are committed to local storage (SQLite on mobile, IndexedDB on web) inside an ACID transaction before the receipt is displayed or printed.
2. **Provisional Local State**: An offline sale is saved locally as a provisional transaction with status `LOCAL_PENDING`.
3. **No False Claims**: The UI strictly displays `"Provisional (Local - Unconfirmed)"`. An offline transaction is **never claimed or displayed as server-confirmed** until it has passed server validation.
4. **Authoritative Stock Validation on Sync**:
   - V1 strictly **blocks negative stock**.
   - When an offline sale syncs, the server validates available stock.
   - If stock is insufficient, the server **rejects the transaction with `STOCK_INSUFFICIENT_CONFLICT`**.
   - **Negative stock is never silently created**.
5. **Rejected Offline Sale with Cash Collected Protocol**:
   - When an offline sale where cash was collected is rejected due to a stock conflict, **the outbox entry transitions to `REJECTED_CONFLICT` and is NEVER deleted**.
   - A high-priority **Reconciliation Task** is generated for the manager to either execute an emergency physical stock adjustment or process an operational cash refund.
6. **No Data Loss on Transient Failures**: Pending transactions remain securely stored in the local outbox until explicit server confirmation is received.

---

## 2. Explicit Outbox Transaction State Machine

The sync engine tracks local transactions across 8 formal states:

| State | Definition | Trigger / Next Action |
|---|---|---|
| `LOCAL_PENDING` | Transaction safely committed to local database. Awaiting network sync. | Picked by sync worker on network reconnect or app resume. |
| `SYNCING` | Payload dispatched to Cloud Function; awaiting HTTP response. | Transitions to `SERVER_CONFIRMED` on 200 OK, or error state on failure. |
| `SERVER_CONFIRMED` | Server validated stock, assigned final invoice sequence, committed atomically. | Stored locally; transaction safely marked confirmed. |
| `TRANSIENT_BACKOFF` | Network failure, timeout, or HTTP 503. | Retries with exponential backoff + jitter up to 5 minutes. Never discarded. |
| `AUTH_REQUIRED` | Firebase Auth token expired (HTTP 401). | Sync pauses immediately; prompts user login/refresh; resumes without loss. |
| `PERMISSION_BLOCKED` | Tenant mismatch or account deactivated (HTTP 403). | Sync paused for entity; alerts user to contact administrator. |
| `REJECTED_CONFLICT` | Permanent business conflict (e.g. `STOCK_INSUFFICIENT_CONFLICT`). | Preserves evidence; prompts cashier with Conflict Dialog. Never blocks other items. |
| `MANUAL_REVIEW` | Malformed payload or idempotency payload mismatch. | Flagged for diagnostic inspection. |

---

## 3. Idempotency Architecture (Single Atomic Transaction with Payload Hash)

To prevent duplicate charges or double stock deductions across network timeouts or retry loops:

### 3.1 Stable Client Operation ID & Canonical Hash
- When an operation is created locally, a UUID v4 (`clientOperationId`) is generated and persisted in `sync_queue`.
- A canonical SHA-256 hash of the transaction payload is computed: $\text{payloadHash} = \text{SHA-256}(\text{canonicalJson(payload)})$.
- **The exact same `clientOperationId` is reused across all retry attempts**.

### 3.2 Single Atomic Firestore Transaction Protocol
The Cloud Function (`submitSale`, `submitPurchase`, `adjustStock`) executes within **one atomic Firestore transaction**:

```typescript
await firestore.runTransaction(async (transaction) => {
  // 1. Verify caller membership in business
  const memberRef = firestore.doc(`businesses/${businessId}/members/${callerUid}`);
  const memberDoc = await transaction.get(memberRef);
  if (!memberDoc.exists || !memberDoc.data().isActive) {
    throw new HttpsError('permission-denied', 'NOT_AN_ACTIVE_BUSINESS_MEMBER');
  }

  // 2. Check Idempotency Record
  const idempotencyRef = firestore.doc(`businesses/${businessId}/idempotency_keys/${clientOperationId}`);
  const idempotencyDoc = await transaction.get(idempotencyRef);

  if (idempotencyDoc.exists) {
    const existing = idempotencyDoc.data();
    // Validate payload hash to detect illicit payload reuse
    if (existing.payloadHash !== computedPayloadHash) {
      throw new HttpsError('invalid-argument', 'IDEMPOTENCY_PAYLOAD_MISMATCH');
    }
    // Return original cached receipt with zero duplicate side effects
    return existing.receipt;
  }

  // 3. Authoritative Stock Validation (Strict Non-Negative Check)
  for (const item of payload.items) {
    const stockRef = firestore.doc(`businesses/${businessId}/stock_balances/${item.productId}_main_main`);
    const stockDoc = await transaction.get(stockRef);
    const availableStockScaled = stockDoc.exists ? stockDoc.data().currentStockScaled : 0;
    
    if (availableStockScaled < item.baseQuantityScaled) {
      throw new HttpsError('failed-precondition', 'STOCK_INSUFFICIENT_CONFLICT', {
        productId: item.productId,
        requestedScaled: item.baseQuantityScaled,
        availableScaled: availableStockScaled
      });
    }
  }

  // 4. Allocate Server-Confirmed Final Invoice Sequence
  const bizRef = firestore.doc(`businesses/${businessId}`);
  const bizDoc = await transaction.get(bizRef);
  const nextSeq = (bizDoc.data().nextInvoiceSequence || 1000) + 1;
  const finalInvoiceNumber = `INV-${new Date().getFullYear()}-${String(nextSeq).padStart(6, '0')}`;
  transaction.update(bizRef, { nextInvoiceSequence: nextSeq });

  // 5. Execute Atomic Writes: Stock Ledger, Balances, Invoices, Idempotency Record
  // ... writes committed atomically ...
  transaction.set(idempotencyRef, {
    clientOperationId,
    payloadHash: computedPayloadHash,
    receipt: { invoiceId, finalInvoiceNumber, serverConfirmedAt: FieldValue.serverTimestamp() },
    committedAt: FieldValue.serverTimestamp()
  });

  return receipt;
});
```

---

## 4. Inbound Delta Synchronization Protocol

Delta synchronization avoids full collection scans and respects the Firestore read budget while preventing missed updates.

### 4.1 Stable Composite Ordering
Queries enforce a stable composite order using server timestamps and unique document IDs:
```typescript
const syncQuery = firestore
  .collection(`businesses/${businessId}/${collectionName}`)
  .where('updatedAt', '>=', safeTimestamp)
  .orderBy('updatedAt', 'asc')
  .orderBy('__name__', 'asc')
  .startAfter(lastUpdatedAt, lastDocId)
  .limit(PAGE_SIZE); // Default: 200 documents
```

### 4.2 Handling Concurrent Writes & Clock Skew
- Distributed server writes may commit with slight commit ordering latency. The client queries with `safeTimestamp = lastPersistedTimestamp - 5 seconds`.
- **Correctness Guarantee**: The 5-second overlap window is an optimization. Correctness is guaranteed by **stable composite cursor ordering** and **idempotent local upserts** (`INSERT OR REPLACE` in SQLite, `put()` in Dexie). Re-processing a document causes zero duplicates.
- **Periodic Reconciliation**: Once every 24 hours, the client performs a background count check against server collections to catch any anomalous skipped records.

### 4.3 Soft-Delete Tombstones & Long-Offline Recovery
- When a product, party, or category is deleted, the server writes a tombstone record: `{ isDeleted: true, deletedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() }` with a **90-day retention policy**.
- **Long-Offline Recovery Rule**: If a client device has been offline continuously for $> 90$ days, delta sync is aborted and the client executes a **Full Baseline Snapshot Sync** to ensure no expired tombstones cause orphaned local records.

### 4.4 Interrupted Pagination Recovery
- The client persists the cursor (`lastUpdatedAt`, `lastDocId`) **only after** each page of documents is safely committed into local storage.
- If pagination is interrupted mid-sync, the sync worker resumes directly from the last persisted cursor on the next cycle without starting over.

---

## 5. Resilient Retry Strategy & Error Classification

| Error Classification | Examples | Outbox State | Action & Retry Policy |
|---|---|---|---|
| **Transient Network / HTTP** | Network offline, timeout, HTTP 503, DNS error | `TRANSIENT_BACKOFF` | Exponential backoff with jitter up to 5 minutes: $T = \min(300, 2^{\text{attempt}} + \text{rand}(0, 3))$. **Never permanently stopped**. Retries indefinitely on app resume, network reconnect, or periodic pulse. |
| **Authentication / Session** | Firebase token expired (HTTP 401) | `AUTH_REQUIRED` | Sync worker halts immediately. UI prompts token refresh or user login. Outbox data remains intact and resumes upon re-auth. |
| **Authorization / Security** | Tenant mismatch, disabled account (HTTP 403) | `PERMISSION_BLOCKED` | Halts sync for that entity; alerts user to contact administrator. |
| **Permanent Business Conflict** | `STOCK_INSUFFICIENT_CONFLICT`, credit limit rejection | `REJECTED_CONFLICT` | Outbox item marked rejected. Preserves evidence; alerts cashier with Conflict Dialog. **Does not block other independent queue items**. |

### 5.1 Mobile Application Lifecycle Reality (CR-12)
- Mobile operating systems (Android Doze, iOS BackgroundTasks) heavily throttle background network operations. The system **does not make unsupported background execution claims**.
- **Best-Effort Lifecycle Sync Attempts**:
  1. **Launch Sync Attempt**: Immediately upon app bootstrap.
  2. **Resume Sync Attempt**: Whenever user returns to app (`visibilitychange` / Capacitor `appStateChange: active`).
  3. **Network-Restored Retry**: Upon native network state transition to connected.
  4. **Manual Pull-to-Refresh**: Available on all list screens.

### 5.2 Local Data Deletion Safety Rule
- **A pending local transaction is NEVER deleted from the local database or outbox until an authoritative HTTP 200 server confirmation with cryptographic receipt is received and committed locally**.

---

## 6. Secure Local Storage & Safe Account Switching

1. **Platform-Specific Local Storage Security**:
   - **Android / iOS Native**: SQLite databases encrypted via SQLCipher with 256-bit keys stored in Android Keystore / iOS Keychain.
   - **Web / PWA**: IndexedDB storage is sandbox-isolated per origin by browser, but **does not provide hardware-backed encryption**.
2. **Safe Account & Tenant Switching Protocol**:
   - Every local database file and IndexedDB instance is isolated by `businessId`: `pos_store_${businessId}.db`.
   - When a user logs out or switches accounts:
     - The active database connection is locked and cleanly closed.
     - **Pending unsynced outbox records are preserved** in their respective business database.
     - Ordinary account switching **NEVER deletes or wipes pending outbox records**.
     - The new business database partition is opened independently. Zero cross-tenant data contamination.
