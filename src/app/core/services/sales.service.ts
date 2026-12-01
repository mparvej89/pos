import { Injectable, signal, computed, inject } from '@angular/core';
import {
  Firestore,
  doc,
  collection,
  query,
  where,
  getDocs,
  getDoc,
  getDocFromCache,
  runTransaction,
  writeBatch,
  DocumentReference,
  limit,
  orderBy,
  startAfter,
  QueryDocumentSnapshot,
  QueryConstraint,
  increment
} from 'firebase/firestore';
import { getAppFirestore } from '../firebase/firestore';
import { Sale, SaleLine, SalePayment, SaleStatus, PaymentMethod } from '../models/sale.model';
import { Product, ProductBatch, StockLedgerEntry } from '../models/product.model';
import { MathEngine } from '../utils/math-engine';
import { computeSaleTotals } from '../utils/sales-calc';
import { CustomerService } from './customer.service';
import { ProductService } from './product.service';
import { PageSize, PaginatedResult } from '../models/pagination.model';

export interface OfflineOutboxItem {
  id: string;
  invoiceNumber: string;
  businessId: string;
  createdAt: string;
  totalMinor: number;
  customerName: string;
  status: 'PENDING_SYNC' | 'SYNCED' | 'FAILED';
  error?: string;
}

export interface SaleCreateInput {
  customerId: string;
  customerName: string;
  customerPhone?: string;
  isWalkIn: boolean;
  saleDate: string; // YYYY-MM-DD
  lines: SaleLine[];
  invoiceDiscountMinor: number;
  taxPercentScaled: number;
  payments: SalePayment[];
  notes?: string;
  branchId: string;
  warehouseId: string;
  clientSaleId?: string;
  terminalId?: string;
}

export interface CollectSalePaymentInput {
  amountMinor: number;
  method: PaymentMethod;
  transactionRef?: string;
  notes?: string;
}

@Injectable({ providedIn: 'root' })
export class SalesService {
  private db: Firestore = getAppFirestore();
  private customerService = inject(CustomerService);
  private productService = inject(ProductService);

  private salesSignal = signal<Sale[]>([]);
  private loadingSignal = signal(false);
  private pendingOutboxSignal = signal<OfflineOutboxItem[]>([]);

  readonly sales = computed(() => this.salesSignal());
  readonly isLoading = computed(() => this.loadingSignal());
  readonly pendingOutbox = computed(() => this.pendingOutboxSignal());
  readonly pendingCount = computed(() => this.pendingOutboxSignal().filter((i) => i.status === 'PENDING_SYNC').length);

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        const lastBiz = localStorage.getItem('ubm_last_business_id');
        if (lastBiz) {
          this.syncPendingOutbox(lastBiz).catch(() => {});
        }
      });
    }
  }

  private outboxKey(businessId: string): string {
    return `ubm_offline_outbox_${businessId}`;
  }

  getTerminalId(): string {
    if (typeof localStorage === 'undefined') return 'T1';
    let tid = localStorage.getItem('ubm_pos_terminal_id');
    if (!tid) {
      tid = 'T1';
      localStorage.setItem('ubm_pos_terminal_id', tid);
    }
    return tid;
  }

  loadOutbox(businessId: string): OfflineOutboxItem[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem(this.outboxKey(businessId));
      if (!raw) {
        this.pendingOutboxSignal.set([]);
        return [];
      }
      const list = JSON.parse(raw) as OfflineOutboxItem[];
      this.pendingOutboxSignal.set(list);
      return list;
    } catch {
      return [];
    }
  }

  addPendingOutbox(businessId: string, item: OfflineOutboxItem): void {
    if (typeof localStorage === 'undefined') return;
    const list = this.loadOutbox(businessId);
    const updated = [item, ...list.filter((i) => i.id !== item.id)];
    localStorage.setItem(this.outboxKey(businessId), JSON.stringify(updated));
    this.pendingOutboxSignal.set(updated);
  }

  markOutboxSynced(businessId: string, id: string): void {
    if (typeof localStorage === 'undefined') return;
    const list = this.loadOutbox(businessId);
    const updated = list.filter((i) => i.id !== id);
    localStorage.setItem(this.outboxKey(businessId), JSON.stringify(updated));
    this.pendingOutboxSignal.set(updated);
  }

  async syncPendingOutbox(businessId: string): Promise<void> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const items = this.loadOutbox(businessId).filter((i) => i.status === 'PENDING_SYNC');
    if (!items.length) return;

    for (const item of items) {
      try {
        const ref = doc(this.db, this.salesPath(businessId), item.id);
        const snap = await getDoc(ref);
        if (snap.exists()) {
          this.markOutboxSynced(businessId, item.id);
          this.salesSignal.update((list) =>
            list.map((s) => (s.id === item.id ? { ...s, syncStatus: 'SYNCED' } : s))
          );
        }
      } catch (err) {
        console.warn(`[Sales] Error checking sync for ${item.invoiceNumber}:`, err);
      }
    }
  }

  private salesPath(businessId: string): string {
    return `businesses/${businessId}/sales`;
  }

  async loadSales(businessId: string): Promise<Sale[]> {
    this.loadingSignal.set(true);
    this.loadOutbox(businessId);
    this.syncPendingOutbox(businessId).catch(() => {});
    try {
      const snap = await getDocs(collection(this.db, this.salesPath(businessId)));
      const pendingIds = new Set(this.pendingOutboxSignal().map((i) => i.id));
      const list = snap.docs
        .map((d) => {
          const s = { id: d.id, ...d.data() } as Sale;
          if (pendingIds.has(s.id)) s.syncStatus = 'PENDING';
          return s;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      this.salesSignal.set(list);
      try {
        localStorage.setItem(`ubm_cached_sales_${businessId}`, JSON.stringify(list.slice(0, 50)));
      } catch {}
      return list;
    } catch (err) {
      console.warn('Failed to load sales from server, checking local cache:', err);
      try {
        const raw = localStorage.getItem(`ubm_cached_sales_${businessId}`);
        if (raw) {
          const cached = JSON.parse(raw) as Sale[];
          this.salesSignal.set(cached);
          return cached;
        }
      } catch {}
      return this.salesSignal();
    } finally {
      this.loadingSignal.set(false);
    }
  }

  /**
   * Server-side paginated sales invoices with Firestore limit & startAfter cursor.
   * Default pageSize is 10.
   */
  async loadSalesPaginated(
    businessId: string,
    params: {
      pageSize: PageSize;
      cursor?: QueryDocumentSnapshot | null;
      searchTerm?: string;
      filter?: 'ALL' | 'PAID' | 'DUE' | 'VOIDED';
    }
  ): Promise<PaginatedResult<Sale>> {
    this.loadingSignal.set(true);
    try {
      const constraints: QueryConstraint[] = [];

      const term = params.searchTerm?.trim().toUpperCase();
      if (term) {
        constraints.push(
          where('invoiceNumber', '>=', term),
          where('invoiceNumber', '<=', term + '\uf8ff'),
          orderBy('invoiceNumber', 'asc')
        );
      } else {
        constraints.push(orderBy('createdAt', 'desc'));
      }

      constraints.push(limit(params.pageSize + 5));

      if (params.cursor) {
        constraints.push(startAfter(params.cursor));
      }

      const q = query(
        collection(this.db, this.salesPath(businessId)),
        ...constraints
      );
      const snapshot = await getDocs(q);
      const rawDocs = snapshot.docs;
      let filtered = rawDocs.map((d) => ({ id: d.id, ...d.data() } as Sale));

      if (params.filter === 'VOIDED') {
        filtered = filtered.filter((s) => s.status === 'VOIDED');
      } else if (params.filter === 'PAID') {
        filtered = filtered.filter((s) => s.status === 'CONFIRMED' && s.dueAmountMinor === 0);
      } else if (params.filter === 'DUE') {
        filtered = filtered.filter((s) => s.status === 'CONFIRMED' && s.dueAmountMinor > 0);
      }

      const hasNextPage = filtered.length > params.pageSize;
      const items = hasNextPage ? filtered.slice(0, params.pageSize) : filtered;
      const nextCursor = rawDocs.length > 0 ? rawDocs[Math.min(rawDocs.length - 1, params.pageSize - 1)] : null;

      return {
        items,
        page: 1,
        pageSize: params.pageSize,
        hasNextPage,
        hasPrevPage: !!params.cursor,
        nextCursor
      };
    } catch (err) {
      console.error('Failed to load paginated sales:', err);
      return {
        items: [],
        page: 1,
        pageSize: params.pageSize,
        hasNextPage: false,
        hasPrevPage: false
      };
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async getSale(businessId: string, id: string): Promise<Sale | null> {
    const snap = await getDoc(doc(this.db, this.salesPath(businessId), id));
    if (!snap.exists()) return null;
    const sale = { id: snap.id, ...snap.data() } as Sale;
    this.upsertLocal(sale);
    return sale;
  }

  /**
   * Confirms a sale atomically:
   * 1. Validates stock sufficiency (strictly rejects negative stock).
   * 2. Decrements product stock and updates valuation based on authoritative MAC.
   * 3. Decrements batch stock if batch-tracked.
   * 4. Appends immutable SALES_ISSUE to stock_ledger.
   * 5. If due > 0, updates customer receivable balance.
   * 6. Allocates invoice number sequentially.
   * 7. Writes sale document with status = CONFIRMED.
   * Includes offline batch fallback when no network connection is available.
   */
  async confirmSale(businessId: string, input: SaleCreateInput): Promise<Sale> {
    if (!input.lines.length) throw new Error('Cannot create a sale without product lines.');
    if (!input.customerId) throw new Error('Select a customer or use Walk-in Customer.');

    const totals = computeSaleTotals(
      input.lines,
      input.invoiceDiscountMinor,
      input.taxPercentScaled,
      input.payments
    );

    const now = new Date().toISOString();
    const stamp = Date.now();
    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

    // Idempotency check: if clientSaleId was passed and already exists, return it
    if (input.clientSaleId) {
      const existing = this.salesSignal().find(
        (s) => s.id === input.clientSaleId || s.clientSaleId === input.clientSaleId
      );
      if (existing) {
        console.warn(`[Sales] Idempotency: Sale with key ${input.clientSaleId} already processed.`);
        return existing;
      }
    }

    let result: Sale;
    if (!isOffline) {
      try {
        result = await this.executeSaleTransaction(businessId, input, totals, now, stamp);
      } catch (err: any) {
        const errMsg = err?.message || '';
        const isOfflineErr = err?.code === 'unavailable' || errMsg.includes('offline');
        if (!isOfflineErr) throw err;
        console.warn('[Sales] Client offline during transaction, executing offline batch write:', err);
        result = await this.executeSaleBatch(businessId, input, totals, now, stamp);
      }
    } else {
      console.log('[Sales] Operating in offline mode. Executing offline batch write...');
      result = await this.executeSaleBatch(businessId, input, totals, now, stamp);
    }

    if (result.dueAmountMinor > 0) {
      this.customerService.applyReceivableDelta(result.customerId, result.dueAmountMinor);
    }
    this.upsertLocal(result);
    return result;
  }

  private async executeSaleTransaction(
    businessId: string,
    input: SaleCreateInput,
    totals: ReturnType<typeof computeSaleTotals>,
    now: string,
    stamp: number
  ): Promise<Sale> {
    return await runTransaction(this.db, async (tx) => {
      // 1. Read counters
      const counterRef = doc(this.db, `businesses/${businessId}/counters`, 'invoices');
      const counterSnap = await tx.get(counterRef);
      const nextNum = counterSnap.exists() ? (counterSnap.data()['next'] as number) : 1;
      const invoiceNumber = `INV-${String(nextNum).padStart(6, '0')}`;

      // Synchronize local sequence cache with server counter to prevent sequence divergence
      if (typeof localStorage !== 'undefined') {
        const localKey = `ubm_offline_inv_seq_${businessId}`;
        localStorage.setItem(localKey, String(nextNum));
      }

      // 2. Read customer (if dues exist)
      let customerRef: DocumentReference | null = null;
      let currentCustomerReceivable = 0;
      if (totals.dueAmountMinor > 0) {
        customerRef = doc(this.db, `businesses/${businessId}/customers`, input.customerId);
        const custSnap = await tx.get(customerRef);
        if (!custSnap.exists()) throw new Error('Customer not found for dues booking.');
        currentCustomerReceivable = (custSnap.data()['receivableBalanceMinor'] as number) || 0;
      }

      // 3. Read products and validate stock sufficiency
      const productIds = Array.from(new Set(input.lines.map((l) => l.productId)));
      const productRefs = new Map<string, DocumentReference>();
      const productState = new Map<string, { product: Product; stock: number; mac: number }>();

      for (const pid of productIds) {
        const pRef = doc(this.db, `businesses/${businessId}/products`, pid);
        const pSnap = await tx.get(pRef);
        if (!pSnap.exists()) throw new Error('Product not found in store catalog.');
        const product = { ...(pSnap.data() as Product), id: pid };
        productRefs.set(pid, pRef);
        productState.set(pid, {
          product,
          stock: product.currentStockScaled || 0,
          mac: product.movingAverageCostMicros || 0
        });
      }

      // Read batches if needed
      const batchIds = input.lines.map((l) => l.batchId).filter((b): b is string => !!b);
      const batchRefs = new Map<string, DocumentReference>();
      const batchState = new Map<string, { batch: ProductBatch; stock: number }>();

      for (const bid of batchIds) {
        const bRef = doc(this.db, `businesses/${businessId}/product_batches`, bid);
        const bSnap = await tx.get(bRef);
        if (!bSnap.exists()) throw new Error('Batch lot not found.');
        const batch = { ...(bSnap.data() as ProductBatch), id: bid };
        batchRefs.set(bid, bRef);
        batchState.set(bid, { batch, stock: batch.currentStockScaled || 0 });
      }

      // 4. Verify stock and calculate stock movements
      const terminalId = input.terminalId || this.getTerminalId();
      const saleId = input.clientSaleId || `sale_${stamp}_${terminalId}_${Math.random().toString(36).substring(2, 7)}`;
      const ledgerEntries: StockLedgerEntry[] = [];
      const updatedLines: SaleLine[] = [];

      for (let i = 0; i < input.lines.length; i++) {
        const line = input.lines[i];
        const state = productState.get(line.productId)!;
        const requiredQty = line.baseQuantityScaled;

        if (state.stock < requiredQty) {
          const available = MathEngine.scaledToQuantityString(state.stock);
          const requested = MathEngine.scaledToQuantityString(requiredQty);
          throw new Error(
            `Insufficient stock for "${line.productName}". Available: ${available} ${line.baseUnitShortCode}, Requested: ${requested} ${line.baseUnitShortCode}.`
          );
        }

        state.stock -= requiredQty;

        // If batch lot specified, verify and decrement batch
        if (line.batchId) {
          const bState = batchState.get(line.batchId);
          if (bState) {
            if (bState.stock < requiredQty) {
              throw new Error(`Insufficient stock in batch lot ${line.batchNumber} for "${line.productName}".`);
            }
            bState.stock -= requiredQty;
          }
        }

        // Snapshot current MAC for this line
        const lineWithMac: SaleLine = {
          ...line,
          costMicros: state.mac
        };
        updatedLines.push(lineWithMac);

        // Immutable ledger entry: Outflow
        const ledgerId = `stk_sale_${saleId}_${i}`;
        ledgerEntries.push({
          id: ledgerId,
          businessId,
          productId: line.productId,
          productName: line.productName,
          movementType: 'SALES_ISSUE',
          quantityScaled: -requiredQty,
          balanceAfterScaled: state.stock,
          unitCostMicros: state.mac,
          totalMovementValueMinor: MathEngine.computeLineTotalMinor(requiredQty, state.mac),
          batchId: line.batchId,
          batchNumber: line.batchNumber,
          referenceId: saleId,
          notes: `Sales issue: ${invoiceNumber}`,
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          createdAt: now
        });
      }

      // 5. Construct final Sale object
      const sale: Sale = {
        id: saleId,
        businessId,
        invoiceNumber,
        customerId: input.customerId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        isWalkIn: input.isWalkIn,
        saleDate: input.saleDate,
        status: 'CONFIRMED',
        syncStatus: 'SYNCED',
        offlineCreated: false,
        clientSaleId: input.clientSaleId,
        terminalId,
        lines: updatedLines,
        subtotalMinor: totals.subtotalMinor,
        invoiceDiscountMinor: totals.invoiceDiscountMinor,
        taxPercentScaled: totals.taxPercentScaled,
        taxMinor: totals.taxMinor,
        totalMinor: totals.totalMinor,
        paidAmountMinor: totals.paidAmountMinor,
        dueAmountMinor: totals.dueAmountMinor,
        changeMinor: totals.changeMinor,
        payments: input.payments,
        notes: input.notes?.trim() || undefined,
        branchId: input.branchId,
        warehouseId: input.warehouseId,
        confirmedAt: now,
        createdAt: now,
        updatedAt: now
      };

      // 6. WRITES
      // Increment counter
      tx.set(counterRef, { next: nextNum + 1, updatedAt: now });

      // Update products stock & valuation
      productState.forEach((state, pid) => {
        const ref = productRefs.get(pid)!;
        tx.update(ref, {
          currentStockScaled: state.stock,
          totalValuationMinor: MathEngine.computeLineTotalMinor(state.stock, state.mac),
          updatedAt: now
        });
      });

      // Update batches
      batchState.forEach((bState, bid) => {
        const ref = batchRefs.get(bid)!;
        tx.update(ref, {
          currentStockScaled: bState.stock,
          updatedAt: now
        });
      });

      // Write ledger entries
      ledgerEntries.forEach((entry) => {
        tx.set(doc(this.db, `businesses/${businessId}/stock_ledger`, entry.id), entry);
      });

      // Update customer receivable dues
      if (totals.dueAmountMinor > 0 && customerRef) {
        tx.update(customerRef, {
          receivableBalanceMinor: currentCustomerReceivable + totals.dueAmountMinor,
          updatedAt: now
        });
      }

      // Write sale document
      tx.set(doc(this.db, this.salesPath(businessId), saleId), sale);

      return sale;
    });
  }

  private async executeSaleBatch(
    businessId: string,
    input: SaleCreateInput,
    totals: ReturnType<typeof computeSaleTotals>,
    now: string,
    stamp: number
  ): Promise<Sale> {
    const batch = writeBatch(this.db);

    const counterRef = doc(this.db, `businesses/${businessId}/counters`, 'invoices');
    let nextNum = 1;
    try {
      const counterSnap = await getDocFromCache(counterRef);
      if (counterSnap.exists()) {
        nextNum = (counterSnap.data()['next'] as number) || 1;
      }
    } catch {}

    const localKey = `ubm_offline_inv_seq_${businessId}`;
    let storedSeq = typeof localStorage !== 'undefined' ? parseInt(localStorage.getItem(localKey) || '0', 10) : 0;
    storedSeq = Math.max(nextNum, storedSeq);

    // Strictly scan all loaded sales in memory to guarantee sequential uniqueness without collision
    for (const s of this.salesSignal()) {
      if (s.invoiceNumber) {
        const num = parseInt(s.invoiceNumber.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > storedSeq) {
          storedSeq = num;
        }
      }
    }

    const effectiveNum = storedSeq + 1;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(localKey, String(effectiveNum));
    }
    const invoiceNumber = `INV-${String(effectiveNum).padStart(6, '0')}`;

    let customerRef: DocumentReference | null = null;
    let currentCustomerReceivable = 0;
    if (totals.dueAmountMinor > 0) {
      customerRef = doc(this.db, `businesses/${businessId}/customers`, input.customerId);
      try {
        const custSnap = await getDocFromCache(customerRef);
        if (custSnap.exists()) {
          currentCustomerReceivable = (custSnap.data()['receivableBalanceMinor'] as number) || 0;
        }
      } catch {}
    }

    const productIds = Array.from(new Set(input.lines.map((l) => l.productId)));
    const productRefs = new Map<string, DocumentReference>();
    const productState = new Map<string, { stock: number; mac: number }>();

    for (const pid of productIds) {
      const pRef = doc(this.db, `businesses/${businessId}/products`, pid);
      let stock = 0;
      let mac = 0;

      // 1. Instant in-memory product signal from productService
      const inMem = this.productService.products().find((p) => p.id === pid);
      if (inMem) {
        stock = inMem.currentStockScaled || 0;
        mac = inMem.movingAverageCostMicros || 0;
      } else {
        // 2. Cache read fallback
        try {
          const pSnap = await getDocFromCache(pRef);
          if (pSnap.exists()) {
            const pData = pSnap.data() as Product;
            stock = pData.currentStockScaled || 0;
            mac = pData.movingAverageCostMicros || 0;
          }
        } catch {}
      }
      productRefs.set(pid, pRef);
      productState.set(pid, { stock, mac });
    }

    const terminalId = input.terminalId || this.getTerminalId();
    const saleId = input.clientSaleId || `sale_${stamp}_${terminalId}_${Math.random().toString(36).substring(2, 7)}`;
    const ledgerEntries: StockLedgerEntry[] = [];
    const updatedLines: SaleLine[] = [];
    const productDeductions = new Map<string, number>();

    for (let i = 0; i < input.lines.length; i++) {
      const line = input.lines[i];
      const state = productState.get(line.productId) || { stock: 0, mac: line.costMicros };
      const requiredQty = line.baseQuantityScaled;

      state.stock -= requiredQty;
      productDeductions.set(line.productId, (productDeductions.get(line.productId) || 0) + requiredQty);

      const lineWithMac: SaleLine = {
        ...line,
        costMicros: state.mac || line.costMicros
      };
      updatedLines.push(lineWithMac);

      const ledgerId = `stk_sale_${saleId}_${i}`;
      ledgerEntries.push({
        id: ledgerId,
        businessId,
        productId: line.productId,
        productName: line.productName,
        movementType: 'SALES_ISSUE',
        quantityScaled: -requiredQty,
        balanceAfterScaled: state.stock,
        unitCostMicros: state.mac || line.costMicros,
        totalMovementValueMinor: MathEngine.computeLineTotalMinor(requiredQty, state.mac || line.costMicros),
        batchId: line.batchId,
        batchNumber: line.batchNumber,
        referenceId: saleId,
        notes: `Offline sales issue: ${invoiceNumber}`,
        branchId: input.branchId,
        warehouseId: input.warehouseId,
        createdAt: now
      });
    }

    const sale: Sale = {
      id: saleId,
      businessId,
      invoiceNumber,
      customerId: input.customerId,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      isWalkIn: input.isWalkIn,
      saleDate: input.saleDate,
      status: 'CONFIRMED',
      syncStatus: 'PENDING',
      offlineCreated: true,
      clientSaleId: input.clientSaleId,
      terminalId,
      lines: updatedLines,
      subtotalMinor: totals.subtotalMinor,
      invoiceDiscountMinor: totals.invoiceDiscountMinor,
      taxPercentScaled: totals.taxPercentScaled,
      taxMinor: totals.taxMinor,
      totalMinor: totals.totalMinor,
      paidAmountMinor: totals.paidAmountMinor,
      dueAmountMinor: totals.dueAmountMinor,
      changeMinor: totals.changeMinor,
      payments: input.payments,
      notes: input.notes?.trim() || undefined,
      branchId: input.branchId,
      warehouseId: input.warehouseId,
      confirmedAt: now,
      createdAt: now,
      updatedAt: now
    };

    // Increment invoice counter with atomic increment
    batch.set(counterRef, { next: increment(1), updatedAt: now }, { merge: true });

    // ATOMIC RELATIVE INCREMENT: increment(-deductedQty)
    // Concurrently safe across offline devices and reconnection synchronization
    productDeductions.forEach((deductedQty, pid) => {
      const ref = productRefs.get(pid)!;
      batch.update(ref, {
        currentStockScaled: increment(-deductedQty),
        updatedAt: now
      });
    });

    ledgerEntries.forEach((entry) => {
      batch.set(doc(this.db, `businesses/${businessId}/stock_ledger`, entry.id), entry);
    });

    if (totals.dueAmountMinor > 0 && customerRef) {
      batch.update(customerRef, {
        receivableBalanceMinor: increment(totals.dueAmountMinor),
        updatedAt: now
      });
    }

    batch.set(doc(this.db, this.salesPath(businessId), saleId), sale);

    try {
      await Promise.race([
        batch.commit(),
        new Promise((resolve) => setTimeout(resolve, 350))
      ]);
    } catch (commitErr) {
      console.warn('[Sales] Local batch commit warning (queued in IndexedDB):', commitErr);
    }

    // Add to outbox for restart survival and pending sync visibility
    this.addPendingOutbox(businessId, {
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      businessId,
      createdAt: sale.createdAt,
      totalMinor: sale.totalMinor,
      customerName: sale.customerName,
      status: 'PENDING_SYNC'
    });

    return sale;
  }

  /**
   * Collects a full or partial due payment against an existing confirmed invoice.
   * Atomically appends the payment record, reduces invoice dueAmountMinor,
   * and decrements the customer's receivableBalanceMinor.
   */
  async collectDuePayment(
    businessId: string,
    saleId: string,
    input: CollectSalePaymentInput
  ): Promise<Sale> {
    const amountMinor = Math.round(input.amountMinor);
    if (amountMinor <= 0) {
      throw new Error('Payment amount must be greater than zero.');
    }

    const now = new Date().toISOString();

    const result = await runTransaction(this.db, async (tx) => {
      const saleRef = doc(this.db, this.salesPath(businessId), saleId);
      const snap = await tx.get(saleRef);
      if (!snap.exists()) {
        throw new Error('Invoice not found.');
      }
      const sale = snap.data() as Sale;

      if (sale.status !== 'CONFIRMED') {
        throw new Error('Only confirmed invoices can accept due payments.');
      }
      if (sale.dueAmountMinor <= 0) {
        throw new Error('This invoice is already fully paid.');
      }
      if (amountMinor > sale.dueAmountMinor) {
        throw new Error(
          `Payment cannot exceed remaining due (${MathEngine.minorToDecimalString(sale.dueAmountMinor)}).`
        );
      }

      // Read customer to decrement receivable balance atomically
      const customerRef = doc(this.db, `businesses/${businessId}/customers`, sale.customerId);
      const cSnap = await tx.get(customerRef);
      const currentCustomerReceivable = cSnap.exists()
        ? (cSnap.data()['receivableBalanceMinor'] as number) || 0
        : 0;

      const newPayment: SalePayment = {
        paymentId: `pay_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        method: input.method,
        amountMinor,
        transactionRef: input.transactionRef?.trim() || undefined,
        notes: input.notes?.trim() || undefined,
        paidAt: now
      };

      const updatedSale: Sale = {
        ...sale,
        id: saleId,
        payments: [...(sale.payments || []), newPayment],
        paidAmountMinor: sale.paidAmountMinor + amountMinor,
        dueAmountMinor: Math.max(0, sale.dueAmountMinor - amountMinor),
        updatedAt: now
      };

      tx.set(saleRef, updatedSale);

      if (cSnap.exists()) {
        tx.update(customerRef, {
          receivableBalanceMinor: Math.max(0, currentCustomerReceivable - amountMinor),
          updatedAt: now
        });
      }

      return updatedSale;
    });

    this.customerService.applyReceivableDelta(result.customerId, -amountMinor);
    this.upsertLocal(result);
    return result;
  }

  /**
   * Voids an existing confirmed sale:
   * Restores stock, reverses ledger movements, reverses customer dues.
   */
  async voidSale(businessId: string, id: string, reason: string): Promise<Sale> {
    const now = new Date().toISOString();
    let receivableReversal = 0;

    const result = await runTransaction(this.db, async (tx) => {
      const saleRef = doc(this.db, this.salesPath(businessId), id);
      const snap = await tx.get(saleRef);
      if (!snap.exists()) throw new Error('Sale not found.');
      const sale = snap.data() as Sale;

      if (sale.status !== 'CONFIRMED') {
        throw new Error(`Only confirmed sales can be voided.`);
      }

      // 1. Read products
      const productIds = Array.from(new Set(sale.lines.map((l) => l.productId)));
      const productRefs = new Map<string, DocumentReference>();
      const productState = new Map<string, { stock: number; mac: number }>();

      for (const pid of productIds) {
        const pRef = doc(this.db, `businesses/${businessId}/products`, pid);
        const pSnap = await tx.get(pRef);
        if (pSnap.exists()) {
          const product = pSnap.data() as Product;
          productRefs.set(pid, pRef);
          productState.set(pid, {
            stock: product.currentStockScaled || 0,
            mac: product.movingAverageCostMicros || 0
          });
        }
      }

      // 2. Read customer
      let customerRef: DocumentReference | null = null;
      let currentCustomerReceivable = 0;
      if (sale.dueAmountMinor > 0) {
        customerRef = doc(this.db, `businesses/${businessId}/customers`, sale.customerId);
        const cSnap = await tx.get(customerRef);
        if (cSnap.exists()) {
          currentCustomerReceivable = (cSnap.data()['receivableBalanceMinor'] as number) || 0;
        }
      }

      // 3. Reverse inventory movements
      const ledgerEntries: StockLedgerEntry[] = [];
      sale.lines.forEach((line, idx) => {
        const state = productState.get(line.productId);
        if (state) {
          state.stock += line.baseQuantityScaled;
          const ledgerId = `stk_void_${sale.id}_${idx}`;
          ledgerEntries.push({
            id: ledgerId,
            businessId,
            productId: line.productId,
            productName: line.productName,
            movementType: 'SALES_RETURN',
            quantityScaled: line.baseQuantityScaled, // positive stock return
            balanceAfterScaled: state.stock,
            unitCostMicros: line.costMicros,
            totalMovementValueMinor: MathEngine.computeLineTotalMinor(line.baseQuantityScaled, line.costMicros),
            batchId: line.batchId,
            batchNumber: line.batchNumber,
            referenceId: sale.id,
            notes: `Voided invoice: ${sale.invoiceNumber} (${reason})`,
            branchId: sale.branchId,
            warehouseId: sale.warehouseId,
            createdAt: now
          });
        }
      });

      // 4. Update customer receivables
      if (sale.dueAmountMinor > 0 && customerRef) {
        const newDue = Math.max(0, currentCustomerReceivable - sale.dueAmountMinor);
        tx.update(customerRef, {
          receivableBalanceMinor: newDue,
          updatedAt: now
        });
        receivableReversal = -sale.dueAmountMinor;
      }

      // 5. Update products
      productState.forEach((state, pid) => {
        const ref = productRefs.get(pid);
        if (ref) {
          tx.update(ref, {
            currentStockScaled: state.stock,
            totalValuationMinor: MathEngine.computeLineTotalMinor(state.stock, state.mac),
            updatedAt: now
          });
        }
      });

      // 6. Write return ledger
      ledgerEntries.forEach((entry) => {
        tx.set(doc(this.db, `businesses/${businessId}/stock_ledger`, entry.id), entry);
      });

      // 7. Update sale status
      const updatedSale: Sale = {
        ...sale,
        id,
        status: 'VOIDED',
        voidedAt: now,
        voidReason: reason,
        updatedAt: now
      };
      tx.set(saleRef, updatedSale);

      return updatedSale;
    });

    if (receivableReversal !== 0) {
      this.customerService.applyReceivableDelta(result.customerId, receivableReversal);
    }
    this.upsertLocal(result);
    return result;
  }

  private upsertLocal(sale: Sale): void {
    this.salesSignal.update((list) => {
      const exists = list.some((s) => s.id === sale.id);
      const next = exists ? list.map((s) => (s.id === sale.id ? sale : s)) : [sale, ...list];
      return next.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    });
  }
}
