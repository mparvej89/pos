import { Injectable, signal, computed, inject } from '@angular/core';
import { FirebaseApp } from 'firebase/app';
import {
  Firestore,
  doc,
  collection,
  query,
  where,
  getDocs,
  getDoc,
  writeBatch,
  updateDoc,
  limit,
  orderBy,
  startAfter,
  QueryDocumentSnapshot,
  QueryConstraint
} from 'firebase/firestore';
import { getFirebaseApp, getAppFirestore } from '../firebase/firestore';
import {
  Category,
  Brand,
  Unit,
  Product,
  ProductBatch,
  StockLedgerEntry,
  UnitConversion
} from '../models/product.model';
import { PageSize, PaginatedResult } from '../models/pagination.model';
import { MathEngine } from '../utils/math-engine';
import { BusinessService } from './business.service';

@Injectable({
  providedIn: 'root'
})
export class ProductService {
  private businessService = inject(BusinessService);
  private app: FirebaseApp;
  private db: Firestore;

  private productsSignal = signal<Product[]>([]);
  private categoriesSignal = signal<Category[]>([]);
  private brandsSignal = signal<Brand[]>([]);
  private unitsSignal = signal<Unit[]>([]);
  private isLoadingSignal = signal<boolean>(false);

  readonly products = computed(() => this.productsSignal());
  readonly categories = computed(() => this.categoriesSignal());
  readonly brands = computed(() => this.brandsSignal());
  readonly units = computed(() => this.unitsSignal());
  readonly isLoading = computed(() => this.isLoadingSignal());

  constructor() {
    this.app = getFirebaseApp();
    this.db = getAppFirestore();
  }

  // --------------------------------------------------------------------------
  // Categories
  // --------------------------------------------------------------------------
  async loadCategories(businessId: string): Promise<Category[]> {
    try {
      const q = query(
        collection(this.db, `businesses/${businessId}/categories`),
        where('isDeleted', '==', false)
      );
      const snapshot = await getDocs(q);
      let list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Category));

      if (list.length === 0) {
        const cached = localStorage.getItem(`ubm_cached_categories_${businessId}`);
        if (cached) {
          try { list = JSON.parse(cached); } catch {}
        }
        if (list.length === 0) {
          list = await this.seedDefaultCategories(businessId);
        }
      }

      try {
        localStorage.setItem(`ubm_cached_categories_${businessId}`, JSON.stringify(list));
      } catch {}

      this.categoriesSignal.set(list);
      return list;
    } catch (err) {
      console.warn('Network issue loading categories, checking local storage cache:', err);
      const cached = localStorage.getItem(`ubm_cached_categories_${businessId}`);
      if (cached) {
        try {
          const list = JSON.parse(cached);
          this.categoriesSignal.set(list);
          return list;
        } catch {}
      }
      return [];
    }
  }

  /**
   * Server-side paginated category query with Firestore limit & cursor navigation.
   * Default pageSize is 10.
   */
  async loadCategoriesPaginated(
    businessId: string,
    params: {
      pageSize: PageSize;
      cursor?: QueryDocumentSnapshot | null;
      searchTerm?: string;
      filter?: 'all' | 'active' | 'with_products';
    }
  ): Promise<PaginatedResult<Category>> {
    this.isLoadingSignal.set(true);
    try {
      const constraints: QueryConstraint[] = [];
      const term = params.searchTerm?.trim();
      if (term) {
        constraints.push(
          where('name', '>=', term),
          where('name', '<=', term + '\uf8ff'),
          orderBy('name', 'asc')
        );
      } else {
        constraints.push(orderBy('name', 'asc'));
      }
      constraints.push(limit(params.pageSize + 5));
      if (params.cursor) {
        constraints.push(startAfter(params.cursor));
      }
      const q = query(collection(this.db, `businesses/${businessId}/categories`), ...constraints);
      const snapshot = await getDocs(q);
      const rawDocs = snapshot.docs;
      const filtered = rawDocs
        .map((d) => ({ id: d.id, ...d.data() } as Category))
        .filter((c) => !c.isDeleted && (params.filter !== 'active' || c.isActive));
      const hasNextPage = filtered.length > params.pageSize;
      const items = hasNextPage ? filtered.slice(0, params.pageSize) : filtered;
      const nextCursor = rawDocs.length > 0 ? rawDocs[Math.min(rawDocs.length - 1, params.pageSize - 1)] : null;
      return { items, page: 1, pageSize: params.pageSize, hasNextPage, hasPrevPage: !!params.cursor, nextCursor };
    } catch (err) {
      console.error('Failed to load paginated categories:', err);
      return { items: [], page: 1, pageSize: params.pageSize, hasNextPage: false, hasPrevPage: false };
    } finally {
      this.isLoadingSignal.set(false);
    }
  }

  async createCategory(
    businessId: string,
    params: { name: string; nameBn?: string; description?: string }
  ): Promise<Category> {
    const id = `cat_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const newCat: Category = {
      id,
      businessId,
      name: params.name.trim(),
      nameBn: params.nameBn?.trim() || undefined,
      description: params.description?.trim() || undefined,
      isActive: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    };

    const batch = writeBatch(this.db);
    batch.set(doc(this.db, `businesses/${businessId}/categories`, id), newCat);
    await batch.commit();

    this.categoriesSignal.update((cats) => [...cats, newCat]);
    return newCat;
  }

  async updateCategory(
    id: string,
    businessId: string,
    params: { name: string; nameBn?: string; description?: string }
  ): Promise<void> {
    const now = new Date().toISOString();
    const updates: Partial<Category> & { updatedAt: string } = {
      name: params.name.trim(),
      nameBn: params.nameBn?.trim() || undefined,
      description: params.description?.trim() || undefined,
      updatedAt: now
    };
    await updateDoc(doc(this.db, `businesses/${businessId}/categories`, id), updates);
    this.categoriesSignal.update((cats) =>
      cats.map((c) => (c.id === id ? { ...c, ...updates } : c))
    );
  }

  async deleteCategory(id: string, businessId: string): Promise<void> {
    const now = new Date().toISOString();
    await updateDoc(doc(this.db, `businesses/${businessId}/categories`, id), {
      isDeleted: true,
      updatedAt: now
    });
    this.categoriesSignal.update((cats) =>
      cats.map((c) => (c.id === id ? { ...c, isDeleted: true } : c))
    );
  }

  private async seedDefaultCategories(businessId: string): Promise<Category[]> {
    const defaults = [
      { name: 'General Goods', nameBn: 'সাধারণ পণ্য' },
      { name: 'Food & Groceries', nameBn: 'মুদি ও খাদ্য' },
      { name: 'Beverages', nameBn: 'পানীয়' },
      { name: 'Electronics & Gadgets', nameBn: 'ইলেকট্রনিক্স' },
      { name: 'Stationery', nameBn: 'স্টেশনারি' }
    ];

    const batch = writeBatch(this.db);
    const now = new Date().toISOString();
    const list: Category[] = [];

    defaults.forEach((item, index) => {
      const id = `cat_default_${index + 1}_${Date.now()}`;
      const cat: Category = {
        id,
        businessId,
        name: item.name,
        nameBn: item.nameBn,
        isActive: true,
        isDeleted: false,
        createdAt: now,
        updatedAt: now
      };
      batch.set(doc(this.db, `businesses/${businessId}/categories`, id), cat);
      list.push(cat);
    });

    await batch.commit();
    return list;
  }

  // --------------------------------------------------------------------------
  // Brands
  // --------------------------------------------------------------------------
  async loadBrands(businessId: string): Promise<Brand[]> {
    try {
      const q = query(
        collection(this.db, `businesses/${businessId}/brands`),
        where('isDeleted', '==', false)
      );
      const snapshot = await getDocs(q);
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Brand));
      this.brandsSignal.set(list);
      return list;
    } catch (err) {
      console.error('Failed to load brands:', err);
      return [];
    }
  }

  /**
   * Server-side paginated brand query with Firestore limit & cursor navigation.
   * Default pageSize is 10.
   */
  async loadBrandsPaginated(
    businessId: string,
    params: {
      pageSize: PageSize;
      cursor?: QueryDocumentSnapshot | null;
      searchTerm?: string;
      filter?: 'all' | 'with_products' | 'no_products';
    }
  ): Promise<PaginatedResult<Brand>> {
    this.isLoadingSignal.set(true);
    try {
      const constraints: QueryConstraint[] = [];
      const term = params.searchTerm?.trim();
      if (term) {
        constraints.push(
          where('name', '>=', term),
          where('name', '<=', term + '\uf8ff'),
          orderBy('name', 'asc')
        );
      } else {
        constraints.push(orderBy('name', 'asc'));
      }
      constraints.push(limit(params.pageSize + 5));
      if (params.cursor) {
        constraints.push(startAfter(params.cursor));
      }
      const q = query(collection(this.db, `businesses/${businessId}/brands`), ...constraints);
      const snapshot = await getDocs(q);
      const rawDocs = snapshot.docs;
      const filtered = rawDocs
        .map((d) => ({ id: d.id, ...d.data() } as Brand))
        .filter((b) => !b.isDeleted);
      const hasNextPage = filtered.length > params.pageSize;
      const items = hasNextPage ? filtered.slice(0, params.pageSize) : filtered;
      const nextCursor = rawDocs.length > 0 ? rawDocs[Math.min(rawDocs.length - 1, params.pageSize - 1)] : null;
      return { items, page: 1, pageSize: params.pageSize, hasNextPage, hasPrevPage: !!params.cursor, nextCursor };
    } catch (err) {
      console.error('Failed to load paginated brands:', err);
      return { items: [], page: 1, pageSize: params.pageSize, hasNextPage: false, hasPrevPage: false };
    } finally {
      this.isLoadingSignal.set(false);
    }
  }

  async createBrand(
    businessId: string,
    params: { name: string; description?: string }
  ): Promise<Brand> {
    const id = `brd_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const brand: Brand = {
      id,
      businessId,
      name: params.name.trim(),
      description: params.description?.trim() || undefined,
      isActive: true,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    };

    const batch = writeBatch(this.db);
    batch.set(doc(this.db, `businesses/${businessId}/brands`, id), brand);
    await batch.commit();

    this.brandsSignal.update((b) => [...b, brand]);
    return brand;
  }

  async updateBrand(
    id: string,
    businessId: string,
    params: { name: string; description?: string }
  ): Promise<void> {
    const now = new Date().toISOString();
    const updates: Partial<Brand> & { updatedAt: string } = {
      name: params.name.trim(),
      description: params.description?.trim() || undefined,
      updatedAt: now
    };
    await updateDoc(doc(this.db, `businesses/${businessId}/brands`, id), updates);
    this.brandsSignal.update((brands) =>
      brands.map((b) => (b.id === id ? { ...b, ...updates } : b))
    );
  }

  async deleteBrand(id: string, businessId: string): Promise<void> {
    const now = new Date().toISOString();
    await updateDoc(doc(this.db, `businesses/${businessId}/brands`, id), {
      isDeleted: true,
      updatedAt: now
    });
    this.brandsSignal.update((brands) =>
      brands.map((b) => (b.id === id ? { ...b, isDeleted: true } : b))
    );
  }

  // --------------------------------------------------------------------------
  // Units & Rational Conversions
  // --------------------------------------------------------------------------
  async loadUnits(businessId: string): Promise<Unit[]> {
    try {
      const q = query(
        collection(this.db, `businesses/${businessId}/units`),
        where('isDeleted', '==', false)
      );
      const snapshot = await getDocs(q);
      let list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Unit));

      if (list.length === 0) {
        list = await this.seedDefaultUnits(businessId);
      }

      this.unitsSignal.set(list);
      return list;
    } catch (err) {
      console.error('Failed to load units:', err);
      return [];
    }
  }

  /**
   * Server-side paginated unit query with Firestore limit & cursor navigation.
   * Default pageSize is 10.
   */
  async loadUnitsPaginated(
    businessId: string,
    params: {
      pageSize: PageSize;
      cursor?: QueryDocumentSnapshot | null;
      searchTerm?: string;
      filter?: 'all' | 'base' | 'derived';
    }
  ): Promise<PaginatedResult<Unit>> {
    this.isLoadingSignal.set(true);
    try {
      const constraints: QueryConstraint[] = [];
      const term = params.searchTerm?.trim();
      if (term) {
        constraints.push(
          where('name', '>=', term),
          where('name', '<=', term + '\uf8ff'),
          orderBy('name', 'asc')
        );
      } else {
        constraints.push(orderBy('name', 'asc'));
      }
      constraints.push(limit(params.pageSize + 5));
      if (params.cursor) {
        constraints.push(startAfter(params.cursor));
      }
      const q = query(collection(this.db, `businesses/${businessId}/units`), ...constraints);
      const snapshot = await getDocs(q);
      const rawDocs = snapshot.docs;
      const filtered = rawDocs
        .map((d) => ({ id: d.id, ...d.data() } as Unit))
        .filter((u) => {
          if (u.isDeleted) return false;
          if (params.filter === 'base' && !u.isBaseUnit) return false;
          if (params.filter === 'derived' && u.isBaseUnit) return false;
          return true;
        });
      const hasNextPage = filtered.length > params.pageSize;
      const items = hasNextPage ? filtered.slice(0, params.pageSize) : filtered;
      const nextCursor = rawDocs.length > 0 ? rawDocs[Math.min(rawDocs.length - 1, params.pageSize - 1)] : null;
      return { items, page: 1, pageSize: params.pageSize, hasNextPage, hasPrevPage: !!params.cursor, nextCursor };
    } catch (err) {
      console.error('Failed to load paginated units:', err);
      return { items: [], page: 1, pageSize: params.pageSize, hasNextPage: false, hasPrevPage: false };
    } finally {
      this.isLoadingSignal.set(false);
    }
  }

  async createUnit(
    businessId: string,
    params: {
      name: string;
      shortCode: string;
      nameBn?: string;
      isBaseUnit: boolean;
      baseUnitId?: string | null;
      rationalNumerator: number;
      rationalDenominator: number;
    }
  ): Promise<Unit> {
    const id = `unit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const factorScaled = Math.round((params.rationalNumerator / params.rationalDenominator) * 10000);

    const unit: Unit = {
      id,
      businessId,
      name: params.name.trim(),
      nameBn: params.nameBn?.trim() || undefined,
      shortCode: params.shortCode.trim().toUpperCase(),
      isBaseUnit: params.isBaseUnit,
      baseUnitId: params.isBaseUnit ? null : (params.baseUnitId ?? null),
      rationalNumerator: params.rationalNumerator,
      rationalDenominator: params.rationalDenominator,
      conversionFactorScaled: factorScaled,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    };

    const batch = writeBatch(this.db);
    batch.set(doc(this.db, `businesses/${businessId}/units`, id), unit);
    await batch.commit();

    this.unitsSignal.update((u) => [...u, unit]);
    return unit;
  }

  async updateUnit(
    id: string,
    businessId: string,
    params: {
      name: string;
      shortCode: string;
      nameBn?: string;
      isBaseUnit: boolean;
      baseUnitId?: string | null;
      rationalNumerator: number;
      rationalDenominator: number;
    }
  ): Promise<void> {
    const now = new Date().toISOString();
    const factorScaled = Math.round((params.rationalNumerator / params.rationalDenominator) * 10000);
    const updates: Partial<Unit> = {
      name: params.name.trim(),
      nameBn: params.nameBn?.trim() || undefined,
      shortCode: params.shortCode.trim().toUpperCase(),
      isBaseUnit: params.isBaseUnit,
      baseUnitId: params.isBaseUnit ? null : (params.baseUnitId ?? null),
      rationalNumerator: params.rationalNumerator,
      rationalDenominator: params.rationalDenominator,
      conversionFactorScaled: factorScaled,
      updatedAt: now
    };
    await updateDoc(doc(this.db, `businesses/${businessId}/units`, id), updates as any);
    this.unitsSignal.update((units) =>
      units.map((u) => (u.id === id ? { ...u, ...updates } : u))
    );
  }

  async deleteUnit(id: string, businessId: string): Promise<void> {
    const now = new Date().toISOString();
    await updateDoc(doc(this.db, `businesses/${businessId}/units`, id), {
      isDeleted: true,
      updatedAt: now
    });
    this.unitsSignal.update((units) =>
      units.map((u) => (u.id === id ? { ...u, isDeleted: true } : u))
    );
  }

  private async seedDefaultUnits(businessId: string): Promise<Unit[]> {
    const defaults = [
      { name: 'Piece', shortCode: 'PCS', nameBn: 'পিস' },
      { name: 'Box', shortCode: 'BOX', nameBn: 'বক্স' },
      { name: 'Kilogram', shortCode: 'KG', nameBn: 'কেজি' },
      { name: 'Gram', shortCode: 'G', nameBn: 'গ্রাম' },
      { name: 'Liter', shortCode: 'L', nameBn: 'লিটার' },
      { name: 'Dozen', shortCode: 'DZ', nameBn: 'ডজন' }
    ];

    const batch = writeBatch(this.db);
    const now = new Date().toISOString();
    const list: Unit[] = [];

    defaults.forEach((item, index) => {
      const id = `unit_default_${index + 1}_${Date.now()}`;
      const unit: Unit = {
        id,
        businessId,
        name: item.name,
        nameBn: item.nameBn,
        shortCode: item.shortCode,
        isBaseUnit: true,
        baseUnitId: null,
        rationalNumerator: 1,
        rationalDenominator: 1,
        conversionFactorScaled: 10000,
        isDeleted: false,
        createdAt: now,
        updatedAt: now
      };
      batch.set(doc(this.db, `businesses/${businessId}/units`, id), unit);
      list.push(unit);
    });

    await batch.commit();
    return list;
  }

  // --------------------------------------------------------------------------
  // Products & Opening Stock
  // --------------------------------------------------------------------------
  async loadProducts(businessId: string): Promise<Product[]> {
    this.isLoadingSignal.set(true);
    try {
      const q = query(
        collection(this.db, `businesses/${businessId}/products`),
        where('isDeleted', '==', false)
      );
      const snapshot = await getDocs(q);
      let list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Product));

      if (list.length === 0) {
        const cached = localStorage.getItem(`ubm_cached_products_${businessId}`);
        if (cached) {
          try { list = JSON.parse(cached); } catch {}
        }
      } else {
        try {
          localStorage.setItem(`ubm_cached_products_${businessId}`, JSON.stringify(list));
        } catch {}
      }

      this.productsSignal.set(list);
      return list;
    } catch (err) {
      console.warn('Network issue loading products, checking local storage cache:', err);
      const cached = localStorage.getItem(`ubm_cached_products_${businessId}`);
      if (cached) {
        try {
          const list = JSON.parse(cached);
          this.productsSignal.set(list);
          return list;
        } catch {}
      }
      return [];
    } finally {
      this.isLoadingSignal.set(false);
    }
  }

  applyStockDeductions(lines: { productId: string; baseQuantityScaled: number }[]): void {
    const deductions = new Map<string, number>();
    for (const l of lines) {
      deductions.set(l.productId, (deductions.get(l.productId) || 0) + l.baseQuantityScaled);
    }
    this.productsSignal.update((products) => {
      const updated = products.map((p) => {
        const qty = deductions.get(p.id);
        if (!qty) return p;
        const newStock = Math.max(0, p.currentStockScaled - qty);
        return {
          ...p,
          currentStockScaled: newStock,
          totalValuationMinor: MathEngine.computeLineTotalMinor(newStock, p.movingAverageCostMicros)
        };
      });
      try {
        const businessId = products[0]?.businessId;
        if (businessId) {
          localStorage.setItem(`ubm_cached_products_${businessId}`, JSON.stringify(updated));
        }
      } catch {}
      return updated;
    });
  }

  restoreStock(lines: { productId: string; baseQuantityScaled: number }[]): void {
    const additions = new Map<string, number>();
    for (const l of lines) {
      additions.set(l.productId, (additions.get(l.productId) || 0) + l.baseQuantityScaled);
    }
    this.productsSignal.update((products) => {
      const updated = products.map((p) => {
        const qty = additions.get(p.id);
        if (!qty) return p;
        const newStock = p.currentStockScaled + qty;
        return {
          ...p,
          currentStockScaled: newStock,
          totalValuationMinor: MathEngine.computeLineTotalMinor(newStock, p.movingAverageCostMicros)
        };
      });
      try {
        const businessId = products[0]?.businessId;
        if (businessId) {
          localStorage.setItem(`ubm_cached_products_${businessId}`, JSON.stringify(updated));
        }
      } catch {}
      return updated;
    });
  }

  /**
   * Server-side paginated product query with Firestore limit & cursor navigation.
   * Default pageSize is 10. Reads only pageSize + 1 records per page.
   */
  async loadProductsPaginated(
    businessId: string,
    params: {
      pageSize: PageSize;
      cursor?: QueryDocumentSnapshot | null;
      searchTerm?: string;
      filter?: 'all' | 'active' | 'low_stock';
      categoryId?: string;
    }
  ): Promise<PaginatedResult<Product>> {
    this.isLoadingSignal.set(true);
    try {
      const constraints: QueryConstraint[] = [];

      const term = params.searchTerm?.trim();
      if (term) {
        constraints.push(
          where('name', '>=', term),
          where('name', '<=', term + '\uf8ff'),
          orderBy('name', 'asc')
        );
      } else {
        constraints.push(orderBy('createdAt', 'desc'));
      }

      constraints.push(limit(params.pageSize + 10));

      if (params.cursor) {
        constraints.push(startAfter(params.cursor));
      }

      const q = query(
        collection(this.db, `businesses/${businessId}/products`),
        ...constraints
      );
      const snapshot = await getDocs(q);
      const rawDocs = snapshot.docs;

      const filtered = rawDocs
        .map((d) => ({ id: d.id, ...d.data() } as Product))
        .filter((p) => {
          if (p.isDeleted) return false;
          if (params.filter === 'active' && !p.isActive) return false;
          if (params.categoryId && params.categoryId !== 'ALL' && p.categoryId !== params.categoryId) return false;
          if (params.filter === 'low_stock' && !(p.minStockAlertScaled > 0 && p.currentStockScaled <= p.minStockAlertScaled)) return false;
          return true;
        });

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
      console.error('Failed to load paginated products:', err);
      return {
        items: [],
        page: 1,
        pageSize: params.pageSize,
        hasNextPage: false,
        hasPrevPage: false
      };
    } finally {
      this.isLoadingSignal.set(false);
    }
  }

  async archiveProduct(id: string, businessId: string): Promise<void> {
    const now = new Date().toISOString();
    await updateDoc(doc(this.db, `businesses/${businessId}/products`, id), {
      isArchived: true,
      updatedAt: now
    });
    this.productsSignal.update((products) =>
      products.map((p) => (p.id === id ? { ...p, isArchived: true } : p))
    );
  }

  async getProduct(id: string, businessId: string): Promise<Product | null> {
    const fromSignal = this.productsSignal().find((p) => p.id === id);
    if (fromSignal) return fromSignal;

    try {
      const snap = await getDoc(doc(this.db, `businesses/${businessId}/products`, id));
      if (snap.exists()) {
        return { id: snap.id, ...snap.data() } as Product;
      }
      return null;
    } catch (err) {
      console.error('Failed to get product:', err);
      return null;
    }
  }

  async updateProduct(
    id: string,
    businessId: string,
    params: {
      name: string;
      nameBn?: string;
      sku: string;
      barcode?: string;
      categoryId: string;
      categoryName?: string;
      brandId?: string;
      brandName?: string;
      purchasePriceMinor: number;
      retailPriceMinor: number;
      wholesalePriceMinor?: number;
      minStockAlertScaled: number;
      locationRack?: string;
      hasBatchExpiry: boolean;
      isExpiryTracked?: boolean;
      expiryAlertDays?: number;
      secondaryUnits?: UnitConversion[];
    }
  ): Promise<void> {
    const now = new Date().toISOString();
    const updates: Partial<Product> & { updatedAt: string } = {
      name: params.name.trim(),
      nameBn: params.nameBn?.trim() || undefined,
      sku: params.sku.trim().toUpperCase(),
      barcode: params.barcode?.trim() || undefined,
      categoryId: params.categoryId,
      categoryName: params.categoryName || '',
      brandId: params.brandId || undefined,
      brandName: params.brandName || undefined,
      purchasePriceMinor: params.purchasePriceMinor,
      retailPriceMinor: params.retailPriceMinor,
      wholesalePriceMinor: params.wholesalePriceMinor,
      minStockAlertScaled: params.minStockAlertScaled,
      locationRack: params.locationRack?.trim() || undefined,
      hasBatchExpiry: params.hasBatchExpiry,
      isExpiryTracked: params.isExpiryTracked ?? false,
      expiryAlertDays: params.expiryAlertDays,
      secondaryUnits: params.secondaryUnits || [],
      updatedAt: now
    };

    const cleanUpdates: any = {};
    for (const [k, v] of Object.entries(updates)) {
      if (v !== undefined) {
        cleanUpdates[k] = v;
      }
    }

    await updateDoc(doc(this.db, `businesses/${businessId}/products`, id), cleanUpdates);

    this.productsSignal.update((prods) =>
      prods.map((p) => (p.id === id ? { ...p, ...cleanUpdates } : p))
    );
  }

  async createProductWithOpeningStock(
    businessId: string,
    params: {
      name: string;
      nameBn?: string;
      sku: string;
      barcode?: string;
      categoryId: string;
      categoryName?: string;
      brandId?: string;
      brandName?: string;
      baseUnitId: string;
      baseUnitName?: string;
      purchasePriceMinor: number;
      retailPriceMinor: number;
      wholesalePriceMinor?: number;
      minStockAlertScaled: number;
      locationRack?: string;
      hasBatchExpiry: boolean;
      isExpiryTracked?: boolean;
      expiryAlertDays?: number;
      secondaryUnits?: UnitConversion[];
      openingQtyScaled: number;
      openingCostMicros: number;
      openingBatchNumber?: string;
      openingExpiryDate?: string;
      branchId?: string;
      warehouseId?: string;
    }
  ): Promise<Product> {
    const business = this.businessService.currentBusiness() || await this.businessService.getOrLoadCurrentBusiness();
    const branchId = params.branchId || business?.defaultBranchId || 'branch_main';
    const warehouseId = params.warehouseId || business?.defaultWarehouseId || 'warehouse_main';
    const now = new Date().toISOString();

    const productId = `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const batch = writeBatch(this.db);

    const hasStock = params.openingQtyScaled > 0;
    const initialMac = hasStock
      ? params.openingCostMicros
      : MathEngine.minorToCostMicros(params.purchasePriceMinor);

    const totalValuationMinor = hasStock
      ? MathEngine.computeLineTotalMinor(params.openingQtyScaled, initialMac)
      : 0;

    const newProduct: Product = {
      id: productId,
      productId,
      businessId,
      name: params.name.trim(),
      nameBn: params.nameBn?.trim() || undefined,
      sku: params.sku.trim().toUpperCase(),
      barcode: params.barcode?.trim() || undefined,
      categoryId: params.categoryId,
      categoryName: params.categoryName || '',
      brandId: params.brandId || undefined,
      brandName: params.brandName || undefined,
      baseUnitId: params.baseUnitId,
      baseUnitName: params.baseUnitName || '',
      purchasePriceMinor: params.purchasePriceMinor,
      retailPriceMinor: params.retailPriceMinor,
      wholesalePriceMinor: params.wholesalePriceMinor,
      minStockAlertScaled: params.minStockAlertScaled,
      locationRack: params.locationRack?.trim() || undefined,
      hasBatchExpiry: params.hasBatchExpiry,
      isExpiryTracked: params.isExpiryTracked ?? false,
      expiryAlertDays: params.expiryAlertDays,
      currentStockScaled: params.openingQtyScaled,
      movingAverageCostMicros: initialMac,
      totalValuationMinor,
      secondaryUnits: params.secondaryUnits || [],
      isActive: true,
      isArchived: false,
      isDeleted: false,
      createdAt: now,
      updatedAt: now
    };

    // Helper to sanitize undefined values for safe Firestore batch operations
    const cleanDoc = <T extends Record<string, any>>(obj: T): T => {
      const res: any = {};
      for (const [k, v] of Object.entries(obj)) {
        if (v !== undefined) {
          res[k] = v;
        }
      }
      return res;
    };

    // 1. Product document
    const productRef = doc(this.db, `businesses/${businessId}/products`, productId);
    batch.set(productRef, cleanDoc(newProduct));

    // 2. Opening stock ledger entry (only if stock > 0)
    if (hasStock) {
      const ledgerId = `stk_open_${Date.now()}_${productId}`;
      const ledgerRef = doc(this.db, `businesses/${businessId}/stock_ledger`, ledgerId);
      const ledgerEntry: StockLedgerEntry = {
        id: ledgerId,
        businessId,
        productId,
        productName: newProduct.name,
        movementType: 'OPENING_STOCK',
        quantityScaled: params.openingQtyScaled,
        balanceAfterScaled: params.openingQtyScaled,
        unitCostMicros: initialMac,
        totalMovementValueMinor: totalValuationMinor,
        batchNumber: params.openingBatchNumber?.trim() || undefined,
        referenceId: 'OPENING_BALANCE',
        notes: 'Initial opening stock ledger entry',
        branchId,
        warehouseId,
        createdAt: now
      };
      batch.set(ledgerRef, cleanDoc(ledgerEntry));

      // 3. Product batch document (if batch-tracked and batch number provided)
      if (params.hasBatchExpiry && params.openingBatchNumber) {
        const batchDocId = `bat_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const batchRef = doc(this.db, `businesses/${businessId}/product_batches`, batchDocId);
        const batchDoc: ProductBatch = {
          id: batchDocId,
          batchId: batchDocId,
          businessId,
          productId,
          productName: newProduct.name,
          batchNumber: params.openingBatchNumber.trim().toUpperCase(),
          expiryDate: params.openingExpiryDate || null,
          currentStockScaled: params.openingQtyScaled,
          purchaseCostMicros: initialMac,
          branchId,
          warehouseId,
          createdAt: now,
          updatedAt: now
        };
        batch.set(batchRef, cleanDoc(batchDoc));
      }
    }

    await batch.commit();

    this.productsSignal.update((prods) => [newProduct, ...prods]);
    return newProduct;
  }
}
