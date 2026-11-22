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
import { Customer } from '../models/customer.model';

export interface CustomerInput {
  name: string;
  companyName?: string;
  phone?: string;
  phoneCountryCode?: string;
  phoneNational?: string;
  email?: string;
  address?: string;
  notes?: string;
  openingReceivableMinor: number;
  isActive: boolean;
}

@Injectable({ providedIn: 'root' })
export class CustomerService {
  private db: Firestore = getAppFirestore();

  private customersSignal = signal<Customer[]>([]);
  private loadingSignal = signal(false);

  readonly customers = computed(() => this.customersSignal().filter((c) => !c.isDeleted));
  readonly isLoading = computed(() => this.loadingSignal());
  readonly totalReceivableMinor = computed(() =>
    this.customers().reduce((sum, c) => sum + (c.receivableBalanceMinor || 0), 0)
  );

  async loadCustomers(businessId: string): Promise<Customer[]> {
    this.loadingSignal.set(true);
    try {
      const q = query(
        collection(this.db, `businesses/${businessId}/customers`),
        where('isDeleted', '==', false)
      );
      const snap = await getDocs(q);
      let list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Customer));

      // If no walk-in customer exists, seed default walk-in customer
      const hasWalkIn = list.some((c) => c.isWalkIn);
      if (!hasWalkIn) {
        const walkIn = await this.seedWalkInCustomer(businessId);
        list = [walkIn, ...list];
      }

      list.sort((a, b) => {
        if (a.isWalkIn) return -1;
        if (b.isWalkIn) return 1;
        return a.name.localeCompare(b.name);
      });

      this.customersSignal.set(list);
      return list;
    } catch (err) {
      console.error('Failed to load customers:', err);
      return [];
    } finally {
      this.loadingSignal.set(false);
    }
  }

  getById(id: string): Customer | undefined {
    return this.customersSignal().find((c) => c.id === id);
  }

  getWalkInCustomer(): Customer | undefined {
    return this.customersSignal().find((c) => c.isWalkIn);
  }

  private async seedWalkInCustomer(businessId: string): Promise<Customer> {
    const id = `cust_walkin_${businessId}`;
    const now = new Date().toISOString();
    const walkIn: Customer = {
      id,
      businessId,
      name: 'Walk-in Customer',
      companyName: undefined,
      phone: undefined,
      isWalkIn: true,
      openingReceivableMinor: 0,
      receivableBalanceMinor: 0,
      isActive: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    };
    await setDoc(doc(this.db, `businesses/${businessId}/customers`, id), walkIn);
    return walkIn;
  }

  async createCustomer(businessId: string, input: CustomerInput): Promise<Customer> {
    const id = `cust_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const customer: Customer = {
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
      isWalkIn: false,
      openingReceivableMinor: input.openingReceivableMinor,
      receivableBalanceMinor: input.openingReceivableMinor,
      isActive: input.isActive,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    };
    await setDoc(doc(this.db, `businesses/${businessId}/customers`, id), customer);
    this.customersSignal.update((list) =>
      [...list, customer].sort((a, b) => {
        if (a.isWalkIn) return -1;
        if (b.isWalkIn) return 1;
        return a.name.localeCompare(b.name);
      })
    );
    return customer;
  }

  async updateCustomer(
    businessId: string,
    id: string,
    input: Omit<CustomerInput, 'openingReceivableMinor'>
  ): Promise<void> {
    const updates: Partial<Customer> = {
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
    await updateDoc(doc(this.db, `businesses/${businessId}/customers`, id), updates);
    this.customersSignal.update((list) =>
      list.map((c) => (c.id === id ? { ...c, ...updates } : c))
    );
  }

  async deleteCustomer(businessId: string, id: string): Promise<void> {
    const existing = this.getById(id);
    if (existing?.isWalkIn) {
      throw new Error('Cannot delete default walk-in customer.');
    }
    if (existing && existing.receivableBalanceMinor !== 0) {
      throw new Error('Cannot delete customer with an outstanding receivable balance.');
    }
    await updateDoc(doc(this.db, `businesses/${businessId}/customers`, id), {
      isDeleted: true,
      updatedAt: new Date().toISOString()
    });
    this.customersSignal.update((list) =>
      list.map((c) => (c.id === id ? { ...c, isDeleted: true } : c))
    );
  }

  applyReceivableDelta(id: string, deltaMinor: number): void {
    this.customersSignal.update((list) =>
      list.map((c) =>
        c.id === id
          ? { ...c, receivableBalanceMinor: c.receivableBalanceMinor + deltaMinor }
          : c
      )
    );
  }
}
