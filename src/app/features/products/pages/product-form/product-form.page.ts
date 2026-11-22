import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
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
  closeCircleOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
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
    IonCol
  ]
})
export class ProductFormPage implements OnInit {
  private productService = inject(ProductService);
  private businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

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
  isSaving = signal(false);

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

  readonly errors = computed<FormErrors>(() => {
    const e: FormErrors = {};
    if (!this.name.trim()) e.name = 'Product name is required.';
    if (!this.sku.trim()) e.sku = 'SKU is required.';
    if (!this.categoryId) e.categoryId = 'Category is required.';
    if (!this.baseUnitId) e.baseUnitId = 'Base unit is required.';

    const pp = parseFloat(this.purchasePriceStr);
    if (!this.purchasePriceStr || isNaN(pp) || pp < 0) e.purchasePrice = 'Enter a valid purchase price.';

    const rp = parseFloat(this.retailPriceStr);
    if (!this.retailPriceStr || isNaN(rp) || rp < 0) e.retailPrice = 'Enter a valid retail price.';

    if (this.wholesalePriceStr) {
      const wp = parseFloat(this.wholesalePriceStr);
      if (isNaN(wp) || wp < 0) e.wholesalePrice = 'Enter a valid wholesale price.';
    }

    const ms = parseFloat(this.minStockStr);
    if (isNaN(ms) || ms < 0) e.minStock = 'Min stock must be 0 or more.';

    const oq = parseFloat(this.openingQtyStr);
    if (this.openingQtyStr && (isNaN(oq) || oq < 0)) e.openingQty = 'Opening quantity must be 0 or more.';

    if (this.openingQtyStr && parseFloat(this.openingQtyStr) > 0) {
      const oc = parseFloat(this.openingCostStr);
      if (!this.openingCostStr || isNaN(oc) || oc <= 0) e.openingCost = 'Opening unit cost required when quantity > 0.';
    }

    if (this.hasBatchExpiry && this.openingQtyStr && parseFloat(this.openingQtyStr) > 0 && !this.openingBatchNumber.trim()) {
      e.batchNumber = 'Batch number required for batch-tracked products.';
    }

    return e;
  });

  readonly isFormValid = computed(() => Object.keys(this.errors()).length === 0);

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
      closeCircleOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    await Promise.all([
      this.productService.loadCategories(business.id),
      this.productService.loadBrands(business.id),
      this.productService.loadUnits(business.id)
    ]);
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
    return !!this.touched[field] && !!this.errors()[field];
  }

  getError(field: keyof FormErrors): string {
    return this.errors()[field] ?? '';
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
      this.openingCostStr = this.purchasePriceStr;
    }
  }

  // ── Submit ────────────────────────────────────────────────────
  async submit(): Promise<void> {
    this.touchAll();
    if (!this.isFormValid()) return;

    const business = this.businessService.currentBusiness();
    if (!business) return;

    this.isSaving.set(true);
    try {
      const purchasePriceMinor = MathEngine.decimalToMinor(parseFloat(this.purchasePriceStr));
      const retailPriceMinor = MathEngine.decimalToMinor(parseFloat(this.retailPriceStr));
      const wholesalePriceMinor = this.wholesalePriceStr
        ? MathEngine.decimalToMinor(parseFloat(this.wholesalePriceStr))
        : undefined;
      const minStockAlertScaled = MathEngine.decimalToQuantityScaled(parseFloat(this.minStockStr || '0'));

      const openingQty = parseFloat(this.openingQtyStr || '0');
      const openingCost = parseFloat(this.openingCostStr || this.purchasePriceStr || '0');
      const openingQtyScaled = MathEngine.decimalToQuantityScaled(openingQty);
      const openingCostMicros = MathEngine.minorToCostMicros(MathEngine.decimalToMinor(openingCost));

      const secondaryUnitsConverted: UnitConversion[] = this.secondaryUnits
        .filter(r => r.unitId && r.numerator > 0 && r.denominator > 0)
        .map(r => {
          const unit = this.units().find(u => u.id === r.unitId)!;
          return {
            unitId: r.unitId,
            unitName: unit.name,
            shortCode: unit.shortCode,
            isBaseUnit: false,
            rationalNumerator: r.numerator,
            rationalDenominator: r.denominator,
            conversionFactorScaled: MathEngine.decimalToQuantityScaled(r.numerator / r.denominator)
          };
        });

      const categoryName = this.categories().find(c => c.id === this.categoryId)?.name ?? '';
      const brandName = this.brandId ? (this.brands().find(b => b.id === this.brandId)?.name ?? '') : undefined;
      const baseUnitName = this.units().find(u => u.id === this.baseUnitId)?.name ?? '';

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
