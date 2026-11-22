import { Injectable, signal, computed } from '@angular/core';
import {
  Firestore,
  doc,
  collection,
  query,
  where,
  getDocs,
  setDoc,
  updateDoc
} from 'firebase/firestore';
import { getAppFirestore } from '../firebase/firestore';
import { Supplier } from '../models/purchase.model';

export interface SupplierInput {
  name: string;
  companyName?: string;
  phone?: string;
  phoneCountryCode?: string;
  phoneNational?: string;
  email?: string;
  address?: string;
  notes?: string;
  openingBalanceMinor: number;
  isActive: boolean;
}

@Injectable({ providedIn: 'root' })
export class SupplierService {
  private db: Firestore = getAppFirestore();

  private suppliersSignal = signal<Supplier[]>([]);
  private loadingSignal = signal(false);

  readonly suppliers = computed(() => this.suppliersSignal().filter((s) => !s.isDeleted));
  readonly isLoading = computed(() => this.loadingSignal());
  readonly totalPayableMinor = computed(() =>
    this.suppliers().reduce((sum, s) => sum + (s.payableBalanceMinor || 0), 0)
  );

  async loadSuppliers(businessId: string): Promise<Supplier[]> {
    this.loadingSignal.set(true);
    try {
      const q = query(collection(this.db, `businesses/${businessId}/suppliers`), where('isDeleted', '==', false));
      const snap = await getDocs(q);
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as Supplier))
        .sort((a, b) => a.name.localeCompare(b.name));
      this.suppliersSignal.set(list);
      return list;
    } catch (err) {
      console.error('Failed to load suppliers:', err);
      return [];
    } finally {
      this.loadingSignal.set(false);
    }
  }

  getById(id: string): Supplier | undefined {
    return this.suppliersSignal().find((s) => s.id === id);
  }

  async createSupplier(businessId: string, input: SupplierInput): Promise<Supplier> {
    const id = `sup_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const supplier: Supplier = {
      id,
      businessId,
      name: input.name.trim(),
      companyName: input.companyName?.trim() || undefined,
      phone: input.phone || undefined,
      phoneCountryCode: input.phoneCountryCode || undefined,
      phoneNational: input.phoneNational || undefined,
      email: input.email?.trim().toLowerCase() || undefined,
      address: input.address?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      openingBalanceMinor: input.openingBalanceMinor,
      payableBalanceMinor: input.openingBalanceMinor,
      isActive: input.isActive,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    };
    await setDoc(doc(this.db, `businesses/${businessId}/suppliers`, id), supplier);
    this.suppliersSignal.update((list) => [...list, supplier].sort((a, b) => a.name.localeCompare(b.name)));
    return supplier;
  }

  /**
   * Updates profile fields. Opening balance / payable are NOT editable here —
   * they change only through purchases and payments to keep dues auditable.
   */
  async updateSupplier(businessId: string, id: string, input: Omit<SupplierInput, 'openingBalanceMinor'>): Promise<void> {
    const updates: Partial<Supplier> = {
      name: input.name.trim(),
      companyName: input.companyName?.trim() || undefined,
      phone: input.phone || undefined,
      phoneCountryCode: input.phoneCountryCode || undefined,
      phoneNational: input.phoneNational || undefined,
      email: input.email?.trim().toLowerCase() || undefined,
      address: input.address?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      isActive: input.isActive,
      updatedAt: new Date().toISOString()
    };
    await updateDoc(doc(this.db, `businesses/${businessId}/suppliers`, id), updates);
    this.suppliersSignal.update((list) => list.map((s) => (s.id === id ? { ...s, ...updates } : s)));
  }

  async deleteSupplier(businessId: string, id: string): Promise<void> {
    const existing = this.getById(id);
    if (existing && existing.payableBalanceMinor !== 0) {
      throw new Error('Cannot delete a supplier with an outstanding balance.');
    }
    await updateDoc(doc(this.db, `businesses/${businessId}/suppliers`, id), {
      isDeleted: true,
      updatedAt: new Date().toISOString()
    });
    this.suppliersSignal.update((list) => list.map((s) => (s.id === id ? { ...s, isDeleted: true } : s)));
  }

  /** Local cache patch after a transaction changed the payable balance server-side. */
  applyPayableDelta(id: string, deltaMinor: number): void {
    this.suppliersSignal.update((list) =>
      list.map((s) => (s.id === id ? { ...s, payableBalanceMinor: s.payableBalanceMinor + deltaMinor } : s))
    );
  }
}
