import { Injectable, signal, computed, inject } from '@angular/core';
import {
  Firestore,
  doc,
  collection,
  getDocs,
  getDoc,
  runTransaction,
  DocumentReference
} from 'firebase/firestore';
import { getAppFirestore } from '../firebase/firestore';
import {
  Purchase,
  PurchaseLine,
  GoodsReceipt,
  GoodsReceiptLine,
  ReceiveLineInput
} from '../models/purchase.model';
import { Product, ProductBatch, StockLedgerEntry } from '../models/product.model';
import { MathEngine } from '../utils/math-engine';
import { computePurchaseTotals, remainingBaseQuantity } from '../utils/purchase-calc';
import { SupplierService } from './supplier.service';

export interface PurchaseDraftInput {
  supplierId: string;
  supplierName: string;
  purchaseDate: string;
  supplierReference?: string;
  notes?: string;
  lines: PurchaseLine[];
  branchId: string;
  warehouseId: string;
}

@Injectable({ providedIn: 'root' })
export class PurchaseService {
  private db: Firestore = getAppFirestore();
  private supplierService = inject(SupplierService);

  private purchasesSignal = signal<Purchase[]>([]);
  private loadingSignal = signal(false);

  readonly purchases = computed(() => this.purchasesSignal());
  readonly isLoading = computed(() => this.loadingSignal());

  private purchasesPath(businessId: string): string {
    return `businesses/${businessId}/purchases`;
  }

  async loadGoodsReceiptsForPurchase(businessId: string, purchaseId: string): Promise<GoodsReceipt[]> {
    try {
      const snap = await getDocs(collection(this.db, `businesses/${businessId}/goods_receipts`));
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as GoodsReceipt))
        .filter((r) => r.purchaseId === purchaseId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } catch (err) {
      console.error('Failed to load receipts for purchase:', err);
      return [];
    }
  }

  async loadPurchases(businessId: string): Promise<Purchase[]> {
    this.loadingSignal.set(true);
    try {
      const snap = await getDocs(collection(this.db, this.purchasesPath(businessId)));
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as Purchase))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      this.purchasesSignal.set(list);
      return list;
    } catch (err) {
      console.error('Failed to load purchases:', err);
      return [];
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async getPurchase(businessId: string, id: string): Promise<Purchase | null> {
    const snap = await getDoc(doc(this.db, this.purchasesPath(businessId), id));
    if (!snap.exists()) return null;
    const purchase = { id: snap.id, ...snap.data() } as Purchase;
    this.upsertLocal(purchase);
    return purchase;
  }

  // --------------------------------------------------------------------------
  // Draft create / update — never touches stock or payables
  // --------------------------------------------------------------------------
  async saveDraft(businessId: string, input: PurchaseDraftInput, existingId?: string): Promise<Purchase> {
    if (!input.supplierId) throw new Error('Select a supplier.');
    if (input.lines.length === 0) throw new Error('Add at least one product line.');

    const totals = computePurchaseTotals(input.lines);
    const now = new Date().toISOString();

    const result = await runTransaction(this.db, async (tx) => {
      if (existingId) {
        const ref = doc(this.db, this.purchasesPath(businessId), existingId);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('Purchase not found.');
        const current = snap.data() as Purchase;
        if (current.status !== 'DRAFT') throw new Error('Only draft purchases can be edited.');
        const updated: Purchase = {
          ...current,
          id: existingId,
          supplierId: input.supplierId,
          supplierName: input.supplierName,
          purchaseDate: input.purchaseDate,
          supplierReference: input.supplierReference?.trim() || undefined,
          notes: input.notes?.trim() || undefined,
          lines: input.lines,
          subtotalMinor: totals.subtotalMinor,
          totalMinor: totals.totalMinor,
          updatedAt: now
        };
        tx.set(ref, updated);
        return updated;
      }

      // New draft: allocate sequential purchase number atomically
      const counterRef = doc(this.db, `businesses/${businessId}/counters`, 'purchases');
      const counterSnap = await tx.get(counterRef);
      const next = counterSnap.exists() ? (counterSnap.data()['next'] as number) : 1;
      tx.set(counterRef, { next: next + 1, updatedAt: now });

      const id = `pur_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const purchase: Purchase = {
        id,
        businessId,
        purchaseNumber: `PUR-${String(next).padStart(6, '0')}`,
        supplierId: input.supplierId,
        supplierName: input.supplierName,
        purchaseDate: input.purchaseDate,
        supplierReference: input.supplierReference?.trim() || undefined,
        status: 'DRAFT',
        lines: input.lines,
        subtotalMinor: totals.subtotalMinor,
        totalMinor: totals.totalMinor,
        notes: input.notes?.trim() || undefined,
        branchId: input.branchId,
        warehouseId: input.warehouseId,
        createdAt: now,
        updatedAt: now
      };
      tx.set(doc(this.db, this.purchasesPath(businessId), id), purchase);
      return purchase;
    });

    this.upsertLocal(result);
    return result;
  }

  // --------------------------------------------------------------------------
  // Confirm — creates supplier payable; does NOT change stock
  // --------------------------------------------------------------------------
  async confirmPurchase(businessId: string, id: string): Promise<Purchase> {
    const now = new Date().toISOString();
    const result = await runTransaction(this.db, async (tx) => {
      const ref = doc(this.db, this.purchasesPath(businessId), id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Purchase not found.');
      const purchase = snap.data() as Purchase;
      if (purchase.status !== 'DRAFT') throw new Error('Only draft purchases can be confirmed.');
      if (!purchase.lines?.length) throw new Error('Purchase has no lines.');

      const supplierRef = doc(this.db, `businesses/${businessId}/suppliers`, purchase.supplierId);
      const supplierSnap = await tx.get(supplierRef);
      if (!supplierSnap.exists()) throw new Error('Supplier not found.');
      const payable = (supplierSnap.data()['payableBalanceMinor'] as number) || 0;

      tx.update(supplierRef, { payableBalanceMinor: payable + purchase.totalMinor, updatedAt: now });
      const updated: Purchase = { ...purchase, id, status: 'CONFIRMED', confirmedAt: now, updatedAt: now };
      tx.set(ref, updated);
      return updated;
    });

    this.supplierService.applyPayableDelta(result.supplierId, result.totalMinor);
    this.upsertLocal(result);
    return result;
  }

  // --------------------------------------------------------------------------
  // Cancel — allowed for drafts, or confirmed purchases with nothing received
  // --------------------------------------------------------------------------
  async cancelPurchase(businessId: string, id: string): Promise<Purchase> {
    const now = new Date().toISOString();
    let payableReversal = 0;
    const result = await runTransaction(this.db, async (tx) => {
      const ref = doc(this.db, this.purchasesPath(businessId), id);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Purchase not found.');
      const purchase = snap.data() as Purchase;

      if (purchase.status === 'CONFIRMED') {
        const anyReceived = purchase.lines.some((l) => l.receivedBaseQuantityScaled > 0);
        if (anyReceived) throw new Error('Goods already received — use a purchase return instead.');
        const supplierRef = doc(this.db, `businesses/${businessId}/suppliers`, purchase.supplierId);
        const supplierSnap = await tx.get(supplierRef);
        if (supplierSnap.exists()) {
          const payable = (supplierSnap.data()['payableBalanceMinor'] as number) || 0;
          tx.update(supplierRef, { payableBalanceMinor: payable - purchase.totalMinor, updatedAt: now });
          payableReversal = -purchase.totalMinor;
        }
      } else if (purchase.status !== 'DRAFT') {
        throw new Error(`A ${purchase.status.toLowerCase().replace('_', ' ')} purchase cannot be cancelled.`);
      }

      const updated: Purchase = { ...purchase, id, status: 'CANCELLED', cancelledAt: now, updatedAt: now };
      tx.set(ref, updated);
      return updated;
    });

    if (payableReversal !== 0) this.supplierService.applyPayableDelta(result.supplierId, payableReversal);
    this.upsertLocal(result);
    return result;
  }

  // --------------------------------------------------------------------------
  // Goods receiving — the ONLY purchase step that increases stock.
  // Atomic: product stock + MAC, immutable ledger rows, batches, receipt, purchase.
  // --------------------------------------------------------------------------
  async receiveGoods(
    businessId: string,
    purchaseId: string,
    inputs: ReceiveLineInput[],
    notes?: string
  ): Promise<{ purchase: Purchase; receipt: GoodsReceipt }> {
    const toReceive = inputs.filter((i) => i.receiveBaseQuantityScaled > 0);
    if (toReceive.length === 0) throw new Error('Enter a quantity to receive for at least one line.');

    const now = new Date().toISOString();
    const stamp = Date.now();

    const result = await runTransaction(this.db, async (tx) => {
      // ---------- READS (must all happen before writes) ----------
      const purchaseRef = doc(this.db, this.purchasesPath(businessId), purchaseId);
      const purchaseSnap = await tx.get(purchaseRef);
      if (!purchaseSnap.exists()) throw new Error('Purchase not found.');
      const purchase = { ...(purchaseSnap.data() as Purchase), id: purchaseId };

      if (purchase.status !== 'CONFIRMED' && purchase.status !== 'PARTIALLY_RECEIVED') {
        throw new Error('Only confirmed purchases can be received.');
      }

      const lines: PurchaseLine[] = purchase.lines.map((l) => ({ ...l }));
      const productIds = Array.from(
        new Set(toReceive.map((i) => lines.find((l) => l.lineId === i.lineId)?.productId).filter((x): x is string => !!x))
      );

      const productRefs = new Map<string, DocumentReference>();
      const productState = new Map<string, { product: Product; stock: number; mac: number }>();
      for (const pid of productIds) {
        const ref = doc(this.db, `businesses/${businessId}/products`, pid);
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error('A product on this purchase no longer exists.');
        const product = { ...(snap.data() as Product), id: pid };
        productRefs.set(pid, ref);
        productState.set(pid, {
          product,
          stock: product.currentStockScaled || 0,
          mac: product.movingAverageCostMicros || 0
        });
      }

      // ---------- COMPUTE ----------
      const receiptId = `grn_${stamp}_${Math.random().toString(36).substring(2, 6)}`;
      const receiptLines: GoodsReceiptLine[] = [];
      const ledgerEntries: StockLedgerEntry[] = [];
      const batchDocs: ProductBatch[] = [];

      toReceive.forEach((input, idx) => {
        const line = lines.find((l) => l.lineId === input.lineId);
        if (!line) throw new Error('Invalid purchase line.');

        const qty = Math.round(input.receiveBaseQuantityScaled);
        const remaining = remainingBaseQuantity(line);
        if (qty > remaining) {
          throw new Error(`Cannot receive more than remaining quantity for "${line.productName}".`);
        }
        const batchNumber = input.batchNumber?.trim().toUpperCase();
        if (line.hasBatchExpiry && !batchNumber) {
          throw new Error(`Batch number is required for "${line.productName}".`);
        }

        const state = productState.get(line.productId)!;
        const cost = line.baseUnitCostMicros;
        state.mac = MathEngine.computeNewMacMicros(state.stock, state.mac, qty, cost);
        state.stock += qty;

        const valueMinor = MathEngine.computeLineTotalMinor(qty, cost);
        line.receivedBaseQuantityScaled += qty;

        let batchId: string | undefined;
        if (line.hasBatchExpiry && batchNumber) {
          batchId = `bat_${stamp}_${idx}_${Math.random().toString(36).substring(2, 6)}`;
          batchDocs.push({
            id: batchId,
            batchId,
            businessId,
            productId: line.productId,
            productName: line.productName,
            batchNumber,
            expiryDate: line.isExpiryTracked ? input.expiryDate || null : null,
            currentStockScaled: qty,
            purchaseCostMicros: cost,
            branchId: purchase.branchId,
            warehouseId: purchase.warehouseId,
            createdAt: now,
            updatedAt: now
          });
        }

        const ledgerId = `stk_pur_${receiptId}_${idx}`;
        ledgerEntries.push({
          id: ledgerId,
          businessId,
          productId: line.productId,
          productName: line.productName,
          movementType: 'PURCHASE_RECEIPT',
          quantityScaled: qty,
          balanceAfterScaled: state.stock,
          unitCostMicros: cost,
          totalMovementValueMinor: valueMinor,
          batchId,
          batchNumber,
          referenceId: purchaseId,
          notes: `Received against ${purchase.purchaseNumber}`,
          branchId: purchase.branchId,
          warehouseId: purchase.warehouseId,
          createdAt: now
        });

        receiptLines.push({
          lineId: line.lineId,
          productId: line.productId,
          productName: line.productName,
          receivedBaseQuantityScaled: qty,
          unitCostMicros: cost,
          valueMinor,
          batchNumber,
          expiryDate: line.isExpiryTracked ? input.expiryDate : undefined
        });
      });

      const fullyReceived = lines.every((l) => remainingBaseQuantity(l) === 0);
      const updatedPurchase: Purchase = {
        ...purchase,
        lines,
        status: fullyReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED',
        fullyReceivedAt: fullyReceived ? now : purchase.fullyReceivedAt,
        updatedAt: now
      };

      const receipt: GoodsReceipt = {
        id: receiptId,
        businessId,
        purchaseId,
        purchaseNumber: purchase.purchaseNumber,
        supplierId: purchase.supplierId,
        lines: receiptLines,
        totalValueMinor: receiptLines.reduce((s, l) => s + l.valueMinor, 0),
        notes: notes?.trim() || undefined,
        branchId: purchase.branchId,
        warehouseId: purchase.warehouseId,
        createdAt: now
      };

      // ---------- WRITES ----------
      productState.forEach((state, pid) => {
        tx.update(productRefs.get(pid)!, {
          currentStockScaled: state.stock,
          movingAverageCostMicros: state.mac,
          totalValuationMinor: MathEngine.computeLineTotalMinor(state.stock, state.mac),
          updatedAt: now
        });
      });
      ledgerEntries.forEach((e) => tx.set(doc(this.db, `businesses/${businessId}/stock_ledger`, e.id), e));
      batchDocs.forEach((b) => tx.set(doc(this.db, `businesses/${businessId}/product_batches`, b.id), b));
      tx.set(doc(this.db, `businesses/${businessId}/goods_receipts`, receiptId), receipt);
      tx.set(purchaseRef, updatedPurchase);

      return { purchase: updatedPurchase, receipt };
    });

    this.upsertLocal(result.purchase);
    return result;
  }

  private upsertLocal(purchase: Purchase): void {
    this.purchasesSignal.update((list) => {
      const exists = list.some((p) => p.id === purchase.id);
      const next = exists ? list.map((p) => (p.id === purchase.id ? purchase : p)) : [purchase, ...list];
      return next.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    });
  }
}
