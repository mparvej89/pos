import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonButtons,
  IonIcon,
  IonList,
  IonItem,
  IonLabel,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonToggle,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonNote,
  IonGrid,
  IonRow,
  IonCol,
  IonSpinner,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  chevronBackOutline,
  addOutline,
  removeOutline,
  checkmarkOutline,
  cubeOutline,
  pricetagOutline,
  layersOutline,
  calendarOutline,
  swapHorizontalOutline,
  informationCircleOutline,
  closeCircleOutline,
  chevronForwardOutline,
  chevronDownOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
import { AuthService } from '../../../../core/services/auth.service';
import { MathEngine } from '../../../../core/utils/math-engine';
import { UnitConversion } from '../../../../core/models/product.model';

interface SecondaryUnitRow {
  unitId: string;
  numerator: number;
  denominator: number;
}

interface FormErrors {
  name?: string;
  sku?: string;
  categoryId?: string;
  baseUnitId?: string;
  purchasePrice?: string;
  retailPrice?: string;
  wholesalePrice?: string;
  minStock?: string;
  openingQty?: string;
  openingCost?: string;
  batchNumber?: string;
}

@Component({
  selector: 'app-product-form',
  templateUrl: './product-form.page.html',
  styleUrls: ['./product-form.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonContent,
    IonButton,
    IonButtons,
    IonIcon,
    IonToggle,
    IonSpinner
  ]
})
export class ProductFormPage implements OnInit {
  private productService = inject(ProductService);
  private businessService = inject(BusinessService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toastCtrl = inject(ToastController);

  productId: string | null = null;
  isEdit = false;
  currentStockScaled = 0;
  movingAverageCostMicros = 0;

  isLoading = signal(true);
  isSaving = signal(false);

  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '');

  // ── Form fields ───────────────────────────────────────────────
  name = '';
  nameBn = '';
  sku = '';
  barcode = '';
  categoryId = '';
  brandId = '';
  baseUnitId = '';

  purchasePriceStr = '';
  retailPriceStr = '';
  wholesalePriceStr = '';
  minStockStr = '0';
  locationRack = '';

  hasBatchExpiry = false;
  isExpiryTracked = false;
  expiryAlertDaysStr = '30';

  openingQtyStr = '';
  openingCostStr = '';
  openingBatchNumber = '';
  openingExpiryDate = '';

  secondaryUnits: SecondaryUnitRow[] = [];
  showSecondaryUnits = false;

  touched: Record<string, boolean> = {};

  // ── Derived ───────────────────────────────────────────────────
  readonly categories = computed(() =>
    this.productService.categories().filter(c => !c.isDeleted && c.isActive)
  );
  readonly brands = computed(() =>
    this.productService.brands().filter(b => !b.isDeleted && b.isActive)
  );
  readonly units = computed(() =>
    this.productService.units().filter(u => !u.isDeleted)
  );
  readonly baseUnits = computed(() => this.units().filter(u => u.isBaseUnit));
  readonly secondaryUnitOptions = computed(() =>
    this.units().filter(u => u.id !== this.baseUnitId && !u.isBaseUnit)
  );

  getErrors(): FormErrors {
    const e: FormErrors = {};
    const nameStr = String(this.name ?? '').trim();
    if (!nameStr) e.name = 'Product name is required.';

    const skuStr = String(this.sku ?? '').trim();
    if (!skuStr) {
      e.sku = 'SKU is required.';
    } else {
      const normalizedSku = skuStr.toUpperCase();
      const existing = this.productService.products().find(p =>
        !p.isDeleted &&
        p.sku?.toUpperCase() === normalizedSku &&
        (!this.isEdit || p.id !== this.productId)
      );
      if (existing) {
        e.sku = `SKU "${normalizedSku}" is already used by "${existing.name}".`;
      }
    }

    if (!this.categoryId) e.categoryId = 'Category is required.';
    if (!this.baseUnitId) e.baseUnitId = 'Base unit is required.';

    const ppStr = String(this.purchasePriceStr ?? '').trim();
    const pp = parseFloat(ppStr);
    if (!ppStr || isNaN(pp) || pp < 0) e.purchasePrice = 'Enter a valid purchase price.';

    const rpStr = String(this.retailPriceStr ?? '').trim();
    const rp = parseFloat(rpStr);
    if (!rpStr || isNaN(rp) || rp < 0) e.retailPrice = 'Enter a valid retail price.';

    const wpStr = String(this.wholesalePriceStr ?? '').trim();
    if (wpStr) {
      const wp = parseFloat(wpStr);
      if (isNaN(wp) || wp < 0) e.wholesalePrice = 'Enter a valid wholesale price.';
    }

    const msStr = String(this.minStockStr ?? '0').trim();
    const ms = parseFloat(msStr || '0');
    if (isNaN(ms) || ms < 0) e.minStock = 'Min stock must be 0 or more.';

    const oqStr = String(this.openingQtyStr ?? '').trim();
    const oq = parseFloat(oqStr || '0');
    if (oqStr && (isNaN(oq) || oq < 0)) e.openingQty = 'Opening quantity must be 0 or more.';

    if (oq > 0) {
      const effectiveCost = String(this.openingCostStr || this.purchasePriceStr || '').trim();
      const oc = parseFloat(effectiveCost);
      if (!effectiveCost || isNaN(oc) || oc <= 0) {
        e.openingCost = 'Opening unit cost required when quantity > 0.';
      }
    }

    const batchStr = String(this.openingBatchNumber ?? '').trim();
    if (this.hasBatchExpiry && oq > 0 && !batchStr) {
      e.batchNumber = 'Batch number required for batch-tracked products.';
    }

    return e;
  }

  get isFormValid(): boolean {
    return Object.keys(this.getErrors()).length === 0;
  }

  get baseUnitName(): string {
    return this.units().find(u => u.id === this.baseUnitId)?.name ?? '';
  }

  get currentStockDisplay(): string {
    return MathEngine.scaledToQuantityString(this.currentStockScaled);
  }

  get currentMacDisplay(): string {
    return MathEngine.minorToDecimalString(MathEngine.computeLineTotalMinor(10000, this.movingAverageCostMicros));
  }

  get openingCostPlaceholder(): string {
    return this.purchasePriceStr ? `Default: ${this.purchasePriceStr}` : '0.00';
  }

  constructor() {
    addIcons({
      chevronBackOutline,
      addOutline,
      removeOutline,
      checkmarkOutline,
      cubeOutline,
      pricetagOutline,
      layersOutline,
      calendarOutline,
      swapHorizontalOutline,
      informationCircleOutline,
      closeCircleOutline,
      chevronForwardOutline,
      chevronDownOutline
    });
  }

  async ngOnInit(): Promise<void> {
    this.isLoading.set(true);
    try {
      const business = await this.businessService.getOrLoadCurrentBusiness();
      if (!business) {
        const toast = await this.toastCtrl.create({
          message: 'No active business found. Please set up your business first.',
          duration: 3500,
          color: 'warning'
        });
        await toast.present();
        this.router.navigate(['/business-setup']);
        return;
      }

      const [cats, , units] = await Promise.all([
        this.productService.loadCategories(business.id),
        this.productService.loadBrands(business.id),
        this.productService.loadUnits(business.id),
        this.productService.products().length === 0 ? this.productService.loadProducts(business.id) : Promise.resolve([])
      ]);

      const editId = this.route.snapshot.paramMap.get('id');
      if (editId) {
        this.productId = editId;
        this.isEdit = true;
        const product = await this.productService.getProduct(editId, business.id);
        if (product) {
          this.name = product.name;
          this.nameBn = product.nameBn || '';
          this.sku = product.sku;
          this.barcode = product.barcode || '';
          this.categoryId = product.categoryId;
          this.brandId = product.brandId || '';
          this.baseUnitId = product.baseUnitId;
          this.purchasePriceStr = MathEngine.minorToDecimalString(product.purchasePriceMinor);
          this.retailPriceStr = MathEngine.minorToDecimalString(product.retailPriceMinor);
          this.wholesalePriceStr = product.wholesalePriceMinor !== undefined ? MathEngine.minorToDecimalString(product.wholesalePriceMinor) : '';
          this.minStockStr = MathEngine.scaledToQuantityString(product.minStockAlertScaled);
          this.locationRack = product.locationRack || '';
          this.hasBatchExpiry = product.hasBatchExpiry;
          this.isExpiryTracked = product.isExpiryTracked ?? false;
          this.expiryAlertDaysStr = product.expiryAlertDays !== undefined ? String(product.expiryAlertDays) : '30';
          this.currentStockScaled = product.currentStockScaled;
          this.movingAverageCostMicros = product.movingAverageCostMicros;
          if (product.secondaryUnits && product.secondaryUnits.length > 0) {
            this.secondaryUnits = product.secondaryUnits.map((u) => ({
              unitId: u.unitId,
              numerator: u.rationalNumerator,
              denominator: u.rationalDenominator
            }));
            this.showSecondaryUnits = true;
          }
        }
      } else {
        // Pre-select first category if none selected
        if (!this.categoryId && cats.length > 0) {
          const activeCat = cats.find(c => !c.isDeleted && c.isActive);
          if (activeCat) this.categoryId = activeCat.id;
        }

        // Pre-select first base unit (e.g. PCS) if none selected
        if (!this.baseUnitId && units.length > 0) {
          const activeBase = units.find(u => !u.isDeleted && u.isBaseUnit);
          if (activeBase) this.baseUnitId = activeBase.id;
        }
      }
    } catch (err) {
      console.error('Failed to load initial product form data:', err);
      const toast = await this.toastCtrl.create({
        message: 'Failed to load categories and units. Please pull to refresh.',
        duration: 3000,
        color: 'danger'
      });
      await toast.present();
    } finally {
      this.isLoading.set(false);
    }
  }

  // ── Unified Field Input Handler ──────────────────────────────
  onFieldInput(field: string, event: any): void {
    const val = event?.detail?.value ?? event?.target?.value ?? '';
    const strVal = typeof val === 'string' ? val : String(val ?? '');
    (this as any)[field] = strVal;

    if (field === 'name') {
      if (!this.sku.trim() && this.name.trim()) {
        this.generateSku();
      }
    } else if (field === 'purchasePriceStr') {
      this.onPurchasePriceChange();
    }
  }

  // ── SKU generation ─────────────────────────────────────────────
  generateSku(): void {
    const prefix = this.name.trim().substring(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, 'X') || 'PRD';
    const rand = Math.floor(1000 + Math.random() * 9000);
    this.sku = `${prefix}-${rand}`;
    this.touchField('sku');
  }

  // ── Validation helpers ─────────────────────────────────────────
  touchField(field: string): void {
    this.touched[field] = true;
  }

  touchAll(): void {
    ['name', 'sku', 'categoryId', 'baseUnitId', 'purchasePrice', 'retailPrice',
      'wholesalePrice', 'minStock', 'openingQty', 'openingCost', 'batchNumber'].forEach(f => this.touched[f] = true);
  }

  showError(field: keyof FormErrors): boolean {
    return !!this.touched[field] && !!this.getErrors()[field];
  }

  getError(field: keyof FormErrors): string {
    return this.getErrors()[field] ?? '';
  }

  // ── Secondary units ───────────────────────────────────────────
  addSecondaryUnit(): void {
    this.secondaryUnits = [...this.secondaryUnits, { unitId: '', numerator: 1, denominator: 1 }];
  }

  removeSecondaryUnit(index: number): void {
    this.secondaryUnits = this.secondaryUnits.filter((_, i) => i !== index);
  }

  getUnitConversionPreview(row: SecondaryUnitRow): string {
    const unit = this.units().find(u => u.id === row.unitId);
    const base = this.units().find(u => u.id === this.baseUnitId);
    if (!unit || !base || !row.numerator || !row.denominator) return '';
    const factor = row.numerator / row.denominator;
    return `1 ${unit.shortCode} = ${factor % 1 === 0 ? factor.toFixed(0) : factor.toFixed(4)} ${base.shortCode}`;
  }

  trackByIndex(index: number): number {
    return index;
  }

  // ── Fill opening cost from purchase price ──────────────────────
  onPurchasePriceChange(): void {
    if (!this.openingCostStr && this.purchasePriceStr) {
      this.openingCostStr = String(this.purchasePriceStr);
    }
  }

  // ── Submit ────────────────────────────────────────────────────
  async submit(): Promise<void> {
    // If SKU is not set, auto-generate it so the user is never blocked
    if (!this.sku || !String(this.sku).trim()) {
      this.generateSku();
    }

    this.touchAll();
    const currentErrors = this.getErrors();
    if (Object.keys(currentErrors).length > 0) {
      const firstError = Object.values(currentErrors)[0] || 'Please complete all required fields.';
      const toast = await this.toastCtrl.create({
        message: firstError,
        duration: 3000,
        color: 'warning'
      });
      await toast.present();
      return;
    }

    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (!business) {
      const toast = await this.toastCtrl.create({
        message: 'No active business found. Please set up a business first.',
        duration: 3500,
        color: 'danger'
      });
      await toast.present();
      this.router.navigate(['/business-setup']);
      return;
    }

    this.isSaving.set(true);
    try {
      const purchasePriceMinor = MathEngine.decimalToMinor(parseFloat(String(this.purchasePriceStr)));
      const retailPriceMinor = MathEngine.decimalToMinor(parseFloat(String(this.retailPriceStr)));
      const wholesalePriceMinor = this.wholesalePriceStr
        ? MathEngine.decimalToMinor(parseFloat(String(this.wholesalePriceStr)))
        : undefined;
      const minStockAlertScaled = MathEngine.decimalToQuantityScaled(parseFloat(String(this.minStockStr || '0')));

      const openingQty = parseFloat(String(this.openingQtyStr || '0'));
      const openingCost = parseFloat(String(this.openingCostStr || this.purchasePriceStr || '0'));
      const openingQtyScaled = MathEngine.decimalToQuantityScaled(openingQty);
      const openingCostMicros = MathEngine.minorToCostMicros(MathEngine.decimalToMinor(openingCost));

      const secondaryUnitsConverted: UnitConversion[] = this.secondaryUnits
        .filter(r => r.unitId && r.numerator > 0 && r.denominator > 0)
        .map(r => {
          const unit = this.units().find(u => u.id === r.unitId);
          if (!unit) return null;
          return {
            unitId: r.unitId,
            unitName: unit.name,
            shortCode: unit.shortCode,
            isBaseUnit: false,
            rationalNumerator: r.numerator,
            rationalDenominator: r.denominator,
            conversionFactorScaled: MathEngine.decimalToQuantityScaled(r.numerator / r.denominator)
          };
        })
        .filter((u): u is UnitConversion => u !== null);

      const categoryName = this.categories().find(c => c.id === this.categoryId)?.name ?? '';
      const brandName = this.brandId ? (this.brands().find(b => b.id === this.brandId)?.name ?? '') : undefined;
      const baseUnitName = this.units().find(u => u.id === this.baseUnitId)?.name ?? '';

      if (this.isEdit && this.productId) {
        await this.productService.updateProduct(this.productId, business.id, {
          name: this.name.trim(),
          nameBn: this.nameBn.trim() || undefined,
          sku: this.sku.trim(),
          barcode: this.barcode.trim() || undefined,
          categoryId: this.categoryId,
          categoryName,
          brandId: this.brandId || undefined,
          brandName,
          purchasePriceMinor,
          retailPriceMinor,
          wholesalePriceMinor,
          minStockAlertScaled,
          locationRack: this.locationRack.trim() || undefined,
          hasBatchExpiry: this.hasBatchExpiry,
          isExpiryTracked: this.hasBatchExpiry ? this.isExpiryTracked : false,
          expiryAlertDays: (this.hasBatchExpiry && this.isExpiryTracked) ? parseInt(this.expiryAlertDaysStr || '30') : undefined,
          secondaryUnits: secondaryUnitsConverted.length > 0 ? secondaryUnitsConverted : undefined
        });

        const toast = await this.toastCtrl.create({
          message: `Product "${this.name}" updated successfully!`,
          duration: 2500,
          color: 'success'
        });
        await toast.present();
        this.router.navigate(['/products']);
        return;
      }

      await this.productService.createProductWithOpeningStock(business.id, {
        name: this.name.trim(),
        nameBn: this.nameBn.trim() || undefined,
        sku: this.sku.trim(),
        barcode: this.barcode.trim() || undefined,
        categoryId: this.categoryId,
        categoryName,
        brandId: this.brandId || undefined,
        brandName,
        baseUnitId: this.baseUnitId,
        baseUnitName,
        purchasePriceMinor,
        retailPriceMinor,
        wholesalePriceMinor,
        minStockAlertScaled,
        locationRack: this.locationRack.trim() || undefined,
        hasBatchExpiry: this.hasBatchExpiry,
        isExpiryTracked: this.hasBatchExpiry ? this.isExpiryTracked : false,
        expiryAlertDays: (this.hasBatchExpiry && this.isExpiryTracked) ? parseInt(this.expiryAlertDaysStr || '30') : undefined,
        secondaryUnits: secondaryUnitsConverted.length > 0 ? secondaryUnitsConverted : undefined,
        openingQtyScaled,
        openingCostMicros,
        openingBatchNumber: this.hasBatchExpiry ? this.openingBatchNumber.trim() || undefined : undefined,
        openingExpiryDate: (this.hasBatchExpiry && this.isExpiryTracked) ? this.openingExpiryDate || undefined : undefined,
        branchId: business.defaultBranchId ?? 'default',
        warehouseId: business.defaultWarehouseId ?? 'default'
      });

      const toast = await this.toastCtrl.create({
        message: `Product "${this.name}" created successfully!`,
        duration: 2500,
        color: 'success'
      });
      await toast.present();
      this.router.navigate(['/products']);
    } catch (err: unknown) {
      console.error('Failed to create product:', err);
      const msg = err instanceof Error ? err.message : 'Failed to create product.';
      const toast = await this.toastCtrl.create({ message: msg, duration: 3500, color: 'danger' });
      await toast.present();
    } finally {
      this.isSaving.set(false);
    }
  }

  goBack(): void {
    this.router.navigate(['/products']);
  }
}
