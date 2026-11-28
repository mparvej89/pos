import { Injectable, signal, computed, inject } from '@angular/core';
import { FirebaseApp } from 'firebase/app';
import {
  Firestore,
  doc,
  setDoc,
  getDoc,
  collection,
  query,
  where,
  getDocs,
  writeBatch
} from 'firebase/firestore';
import { getFirebaseApp, getAppFirestore } from '../firebase/firestore';
import { Business, BusinessMember, SUPPORTED_CURRENCIES } from '../models/business.model';
import { AuthService } from './auth.service';

const ACTIVE_BUSINESS_KEY = 'ubm_active_business_id';
const FULL_BUSINESS_CACHE_KEY = 'ubm_cached_business_full';

@Injectable({
  providedIn: 'root'
})
export class BusinessService {
  private authService = inject(AuthService);
  private app: FirebaseApp;
  private db: Firestore;

  private currentBusinessSignal = signal<Business | null>(null);
  private loadingSignal = signal<boolean>(false);

  readonly currentBusiness = computed(() => this.currentBusinessSignal());
  readonly isLoading = computed(() => this.loadingSignal());
  readonly hasBusiness = computed(() => !!this.currentBusinessSignal());

  constructor() {
    this.app = getFirebaseApp();
    this.db = getAppFirestore();
  }

  async getOrLoadCurrentBusiness(): Promise<Business | null> {
    const existing = this.currentBusinessSignal();
    if (existing) return existing;

    await this.authService.waitForAuthReady();
    const user = this.authService.user();
    if (user) {
      const fullCached = localStorage.getItem(`${FULL_BUSINESS_CACHE_KEY}_${user.uid}`);
      if (fullCached) {
        try {
          const biz = JSON.parse(fullCached) as Business;
          this.currentBusinessSignal.set(biz);
        } catch {}
      }
      return await this.loadUserBusiness(user.uid);
    }
    return null;
  }

  async loadUserBusiness(uid: string): Promise<Business | null> {
    this.loadingSignal.set(true);
    try {
      // 1. Try saved active business ID from local storage
      const cachedBusinessId = localStorage.getItem(`${ACTIVE_BUSINESS_KEY}_${uid}`);
      if (cachedBusinessId) {
        const businessDoc = await getDoc(doc(this.db, 'businesses', cachedBusinessId));
        if (businessDoc.exists()) {
          const data = businessDoc.data();
          if (data['status'] !== 'DEACTIVATED') {
            const business = data as Business;
            localStorage.setItem(`${FULL_BUSINESS_CACHE_KEY}_${uid}`, JSON.stringify(business));
            this.currentBusinessSignal.set(business);
            this.loadingSignal.set(false);
            return business;
          }
        }
      }

      // 2. Query businesses where ownerUid == uid
      const q = query(
        collection(this.db, 'businesses'),
        where('ownerUid', '==', uid)
      );
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const activeDoc =
          querySnapshot.docs.find((d) => d.data()['status'] !== 'DEACTIVATED') ||
          querySnapshot.docs[0];
        const business = activeDoc.data() as Business;
        localStorage.setItem(`${ACTIVE_BUSINESS_KEY}_${uid}`, business.id);
        localStorage.setItem(`${FULL_BUSINESS_CACHE_KEY}_${uid}`, JSON.stringify(business));
        this.currentBusinessSignal.set(business);
        this.loadingSignal.set(false);
        return business;
      }

      this.currentBusinessSignal.set(null);
      this.loadingSignal.set(false);
      return null;
    } catch (err) {
      console.warn('Network offline or query failed while loading business, checking local cache backup:', err);
      const fullCached = localStorage.getItem(`${FULL_BUSINESS_CACHE_KEY}_${uid}`);
      if (fullCached) {
        try {
          const biz = JSON.parse(fullCached) as Business;
          this.currentBusinessSignal.set(biz);
          this.loadingSignal.set(false);
          return biz;
        } catch {}
      }
      this.loadingSignal.set(false);
      return null;
    }
  }

  async createBusiness(params: {
    name: string;
    businessType: Business['businessType'];
    phone: string;
    phoneCountryCode?: string;
    phoneNational?: string;
    email: string;
    currencyCode: string;
    taxRatePercent: number; // e.g. 5 for 5%
    taxRegistrationNumber?: string;
    invoicePrefix?: string;
    street?: string;
    city?: string;
    country?: string;
    branchName?: string;
    warehouseName?: string;
  }): Promise<Business> {
    const user = this.authService.user();
    if (!user) {
      throw new Error('Authentication required to create a business');
    }

    this.loadingSignal.set(true);
    try {
      // Deterministic or UUID business ID
      const businessId = `biz_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const now = new Date().toISOString();

      const matchedCurrency =
        SUPPORTED_CURRENCIES.find((c) => c.code === params.currencyCode) || SUPPORTED_CURRENCIES[0];

      // Scale 4 for tax rate (e.g. 5% -> 50000)
      const taxRatePercentScaled = Math.round((params.taxRatePercent || 0) * 10000);

      const newBusiness: Business = {
        id: businessId,
        name: params.name.trim(),
        businessType: params.businessType,
        ownerUid: user.uid,
        phone: params.phone.trim(),
        phoneCountryCode: params.phoneCountryCode?.trim(),
        phoneNational: params.phoneNational?.trim(),
        email: params.email.trim() || user.email || '',
        address: {
          street: params.street?.trim() || '',
          city: params.city?.trim() || '',
          country: params.country?.trim() || ''
        },
        currencyCode: matchedCurrency.code,
        currencySymbol: matchedCurrency.symbol,
        currencyDecimals: 2,
        taxRatePercentScaled,
        taxRegistrationNumber: params.taxRegistrationNumber?.trim() || '',
        invoicePrefix: (params.invoicePrefix || 'INV').trim().toUpperCase(),
        invoiceNextNumber: 1,
        defaultBranchId: 'branch_main',
        defaultBranchName: params.branchName?.trim() || 'Main Branch',
        defaultWarehouseId: 'warehouse_main',
        defaultWarehouseName: params.warehouseName?.trim() || 'Main Warehouse',
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now
      };

      // 1. Atomic write using Firestore writeBatch
      const batch = writeBatch(this.db);

      const businessRef = doc(this.db, 'businesses', businessId);
      batch.set(businessRef, newBusiness);

      const memberRef = doc(this.db, `businesses/${businessId}/members`, user.uid);
      const memberDoc: BusinessMember = {
        userId: user.uid,
        businessId,
        role: 'OWNER',
        status: 'ACTIVE',
        email: user.email || '',
        displayName: user.displayName || null,
        joinedAt: now
      };
      batch.set(memberRef, memberDoc);

      await batch.commit();

      // 3. Cache locally and update signal
      localStorage.setItem(`${ACTIVE_BUSINESS_KEY}_${user.uid}`, businessId);
      this.currentBusinessSignal.set(newBusiness);
      this.loadingSignal.set(false);

      return newBusiness;
    } catch (err) {
      this.loadingSignal.set(false);
      console.error('Error creating business:', err);
      throw err;
    }
  }

  async updateBusiness(
    businessId: string,
    params: {
      name: string;
      businessType: Business['businessType'];
      phone: string;
      phoneCountryCode?: string;
      phoneNational?: string;
      email?: string;
      currencyCode: string;
      taxRatePercent: number;
      taxRegistrationNumber?: string;
      invoicePrefix: string;
      street?: string;
      city?: string;
      country?: string;
      branchName?: string;
      warehouseName?: string;
    }
  ): Promise<Business> {
    const user = this.authService.user();
    if (!user) {
      throw new Error('Authentication required to update business');
    }

    this.loadingSignal.set(true);
    try {
      const existing = this.currentBusinessSignal();
      const matchedCurrency =
        SUPPORTED_CURRENCIES.find((c) => c.code === params.currencyCode) || SUPPORTED_CURRENCIES[0];
      const taxRatePercentScaled = Math.round((params.taxRatePercent || 0) * 10000);
      const now = new Date().toISOString();

      const updatedBusiness: Business = {
        ...(existing || ({} as Business)),
        id: businessId,
        ownerUid: existing?.ownerUid || user.uid,
        name: params.name.trim(),
        businessType: params.businessType,
        phone: params.phone.trim(),
        phoneCountryCode: params.phoneCountryCode?.trim(),
        phoneNational: params.phoneNational?.trim(),
        email: params.email?.trim() || user.email || '',
        address: {
          street: params.street?.trim() || '',
          city: params.city?.trim() || '',
          country: params.country?.trim() || ''
        },
        currencyCode: matchedCurrency.code,
        currencySymbol: matchedCurrency.symbol,
        currencyDecimals: 2,
        taxRatePercentScaled,
        taxRegistrationNumber: params.taxRegistrationNumber?.trim() || '',
        invoicePrefix: (params.invoicePrefix || 'INV').trim().toUpperCase(),
        invoiceNextNumber: existing?.invoiceNextNumber || 1,
        defaultBranchId: existing?.defaultBranchId || 'branch_main',
        defaultBranchName: params.branchName?.trim() || existing?.defaultBranchName || 'Main Branch',
        defaultWarehouseId: existing?.defaultWarehouseId || 'warehouse_main',
        defaultWarehouseName: params.warehouseName?.trim() || existing?.defaultWarehouseName || 'Main Warehouse',
        status: existing?.status || 'ACTIVE',
        createdAt: existing?.createdAt || now,
        updatedAt: now
      };

      await setDoc(doc(this.db, 'businesses', businessId), updatedBusiness, { merge: true });

      localStorage.setItem(`${ACTIVE_BUSINESS_KEY}_${user.uid}`, businessId);
      this.currentBusinessSignal.set(updatedBusiness);
      this.loadingSignal.set(false);

      return updatedBusiness;
    } catch (err) {
      this.loadingSignal.set(false);
      console.error('Error updating business:', err);
      throw err;
    }
  }

  clearBusiness(): void {
    const user = this.authService.user();
    if (user) {
      localStorage.removeItem(`${ACTIVE_BUSINESS_KEY}_${user.uid}`);
    }
    this.currentBusinessSignal.set(null);
  }
}
