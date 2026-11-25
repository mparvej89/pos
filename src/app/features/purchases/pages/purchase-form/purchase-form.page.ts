import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonButtons,
  IonBackButton,
  IonIcon,
  IonList,
  IonItem,
  IonLabel,
  IonInput,
  IonTextarea,
  IonSelect,
  IonSelectOption,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardContent,
  IonNote,
  IonModal,
  IonSearchbar,
  IonBadge,
  IonGrid,
  IonRow,
  IonCol,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  trashOutline,
  saveOutline,
  checkmarkDoneOutline,
  closeOutline,
  cubeOutline,
  businessOutline,
  callOutline,
  cardOutline,
  informationCircleOutline,
  pricetagOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { SupplierService } from '../../../../core/services/supplier.service';
import { PurchaseService } from '../../../../core/services/purchase.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Product } from '../../../../core/models/product.model';
import { PurchaseLine } from '../../../../core/models/purchase.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { buildPurchaseLine } from '../../../../core/utils/purchase-calc';

interface UnitOption {
  unitId: string;
  shortCode: string;
  isBaseUnit: boolean;
  num: number;
  den: number;
}

interface LineDraft {
  lineId: string;
  product: Product;
  unitOptions: UnitOption[];
  unitId: string;
  qtyStr: string;
  priceStr: string;
  discountStr: string;
}

const QTY_PATTERN = /^\d+(\.\d{1,4})?$/;
const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

@Component({
  selector: 'app-purchase-form',
  templateUrl: './purchase-form.page.html',
  styleUrls: ['./purchase-form.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonContent,
    IonButton,
    IonButtons,
    IonBackButton,
    IonIcon,
    IonModal,
    IonSearchbar
  ]
})
export class PurchaseFormPage implements OnInit {
  private productService = inject(ProductService);
  private supplierService = inject(SupplierService);
  private purchaseService = inject(PurchaseService);
  private businessService = inject(BusinessService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

  purchaseId: string | null = null;
  purchaseNumber = '';
  supplierIdSignal = signal('');
  get supplierId(): string {
    return this.supplierIdSignal();
  }
  set supplierId(val: string) {
    this.supplierIdSignal.set(val);
  }
  purchaseDate = PurchaseFormPage.todayLocal();
  supplierReference = '';
  notes = '';
  lines: LineDraft[] = [];

  submitted = false;
  isSaving = signal(false);
  pickerOpen = false;
  pickerSearch = signal('');

  readonly suppliers = computed(() => this.supplierService.suppliers().filter((s) => s.isActive));
  readonly selectedSupplier = computed(() => this.suppliers().find((s) => s.id === this.supplierIdSignal()));
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');
  readonly pickerProducts = computed(() => {
    const term = this.pickerSearch().toLowerCase();
    return this.productService
      .products()
      .filter((p) => !p.isDeleted && !p.isArchived && p.isActive)
      .filter((p) => !term || p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term));
  });

  constructor() {
    addIcons({
      addOutline,
      trashOutline,
      saveOutline,
      checkmarkDoneOutline,
      closeOutline,
      cubeOutline,
      businessOutline,
      callOutline,
      cardOutline,
      informationCircleOutline,
      pricetagOutline
    });
  }

  conversionPill(line: LineDraft): string | null {
    const opt = line.unitOptions.find((u) => u.unitId === line.unitId);
    if (!opt || opt.isBaseUnit) return null;
    const ratio = opt.den > 0 ? (opt.num / opt.den) : 1;
    return `1 ${opt.shortCode} = ${ratio} ${line.product.baseUnitName}`;
  }

  static todayLocal(): string {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
  }

  async ngOnInit(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    await Promise.all([
      this.supplierService.loadSuppliers(business.id),
      this.productService.loadProducts(business.id),
      this.productService.loadUnits(business.id)
    ]);

    this.purchaseId = this.route.snapshot.paramMap.get('id');
    if (this.purchaseId) {
      const purchase = await this.purchaseService.getPurchase(business.id, this.purchaseId);
      if (!purchase || purchase.status !== 'DRAFT') {
        await this.toast('Only draft purchases can be edited.', 'warning');
        this.router.navigate(['/purchases', this.purchaseId]);
        return;
      }
      this.purchaseNumber = purchase.purchaseNumber;
      this.supplierId = purchase.supplierId;
      this.purchaseDate = purchase.purchaseDate;
      this.supplierReference = purchase.supplierReference ?? '';
      this.notes = purchase.notes ?? '';
      let missing = 0;
      this.lines = purchase.lines
        .map((l) => {
          const product = this.productService.products().find((p) => p.id === l.productId);
          if (!product) {
            missing++;
            return null;
          }
          const draft = this.makeDraft(product);
          draft.lineId = l.lineId;
          draft.unitId = l.unitId;
          draft.qtyStr = MathEngine.scaledToQuantityString(l.quantityScaled);
          draft.priceStr = MathEngine.minorToDecimalString(l.unitPriceMinor);
          draft.discountStr = l.discountMinor ? MathEngine.minorToDecimalString(l.discountMinor) : '';
          return draft;
        })
        .filter((d): d is LineDraft => !!d);
      if (missing) await this.toast(`${missing} line(s) removed: product no longer exists.`, 'warning');
    }
  }

  // ---------------------------------------------------------------- lines
  private unitOptionsFor(product: Product): UnitOption[] {
    const baseUnit = this.productService.units().find((u) => u.id === product.baseUnitId);
    const options: UnitOption[] = [
      {
        unitId: product.baseUnitId,
        shortCode: baseUnit?.shortCode ?? product.baseUnitName ?? 'unit',
        isBaseUnit: true,
        num: 1,
        den: 1
      }
    ];
    (product.secondaryUnits ?? []).forEach((s) =>
      options.push({
        unitId: s.unitId,
        shortCode: s.shortCode,
        isBaseUnit: false,
        num: s.rationalNumerator,
        den: s.rationalDenominator
      })
    );
    return options;
  }

  private findLastPurchaseDetails(productId: string): { unitId: string; priceStr: string; discountStr: string } | null {
    const allPurchases = this.purchaseService.purchases();
    for (const p of allPurchases) {
      if (p.status !== 'CANCELLED') {
        const found = p.lines.find(l => l.productId === productId);
        if (found) {
          return {
            unitId: found.unitId,
            priceStr: MathEngine.minorToDecimalString(found.unitPriceMinor),
            discountStr: found.discountMinor > 0 ? MathEngine.minorToDecimalString(found.discountMinor) : ''
          };
        }
      }
    }
    return null;
  }

  private makeDraft(product: Product): LineDraft {
    const last = this.findLastPurchaseDetails(product.id);
    const unitOptions = this.unitOptionsFor(product);
    const selectedUnitId = (last && unitOptions.some(u => u.unitId === last.unitId))
      ? last.unitId
      : product.baseUnitId;

    const initialPriceStr = last
      ? last.priceStr
      : MathEngine.minorToDecimalString(product.purchasePriceMinor);

    const initialDiscountStr = last?.discountStr ?? '';

    return {
      lineId: `ln_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      product,
      unitOptions,
      unitId: selectedUnitId,
      qtyStr: '1',
      priceStr: initialPriceStr,
      discountStr: initialDiscountStr
    };
  }

  openPicker(): void {
    this.pickerSearch.set('');
    this.pickerOpen = true;
  }

  pickProduct(product: Product): void {
    const draft = this.makeDraft(product);

    // Merge rule: Same product, same unit, same rate, and same discount -> merge quantity
    // Different rate, discount, or unit -> create a separate line
    const existingIndex = this.lines.findIndex(
      (l) => l.product.id === product.id &&
             l.unitId === draft.unitId &&
             l.priceStr === draft.priceStr &&
             l.discountStr === draft.discountStr
    );

    if (existingIndex !== -1) {
      const existing = this.lines[existingIndex];
      const currentQty = parseFloat(existing.qtyStr || '0');
      existing.qtyStr = String(currentQty + 1);
      this.lines = [...this.lines];
    } else {
      this.lines = [...this.lines, draft];
    }
    this.pickerOpen = false;
  }

  removeLine(index: number): void {
    this.lines = this.lines.filter((_, i) => i !== index);
  }

  selectedUnit(line: LineDraft): UnitOption {
    return line.unitOptions.find((u) => u.unitId === line.unitId) ?? line.unitOptions[0];
  }

  /** When the unit changes, re-derive default price from the product's base purchase price. */
  onUnitChange(line: LineDraft): void {
    const unit = this.selectedUnit(line);
    const priceMinor = Math.round((line.product.purchasePriceMinor * unit.num) / unit.den);
    line.priceStr = MathEngine.minorToDecimalString(priceMinor);
  }

  baseShortCode(line: LineDraft): string {
    return line.unitOptions[0].shortCode;
  }

  lineError(line: LineDraft): string {
    if (!QTY_PATTERN.test(line.qtyStr?.toString() ?? '') || Number(line.qtyStr) <= 0) {
      return 'Quantity must be > 0 (max 4 decimals).';
    }
    if (!MONEY_PATTERN.test(line.priceStr?.toString() ?? '')) return 'Enter a valid unit price.';
    if (line.discountStr && !MONEY_PATTERN.test(line.discountStr.toString())) return 'Enter a valid discount.';
    const result = this.compute(line);
    return typeof result === 'string' ? result : '';
  }

  private compute(line: LineDraft): PurchaseLine | string {
    const unit = this.selectedUnit(line);
    try {
      return buildPurchaseLine({
        lineId: line.lineId,
        productId: line.product.id,
        productName: line.product.name,
        sku: line.product.sku,
        unitId: unit.unitId,
        unitShortCode: unit.shortCode,
        isBaseUnit: unit.isBaseUnit,
        conversionNumerator: unit.num,
        conversionDenominator: unit.den,
        baseUnitShortCode: this.baseShortCode(line),
        quantityScaled: MathEngine.decimalToQuantityScaled(line.qtyStr),
        unitPriceMinor: MathEngine.decimalToMinor(line.priceStr),
        discountMinor: MathEngine.decimalToMinor(line.discountStr || '0'),
        hasBatchExpiry: line.product.hasBatchExpiry,
        isExpiryTracked: !!line.product.isExpiryTracked
      });
    } catch (err) {
      return err instanceof Error ? err.message : 'Invalid line.';
    }
  }

  lineTotal(line: LineDraft): string {
    const r = this.compute(line);
    return typeof r === 'string' ? '—' : MathEngine.minorToDecimalString(r.lineTotalMinor);
  }

  baseQtyHint(line: LineDraft): string {
    const unit = this.selectedUnit(line);
    if (unit.isBaseUnit) return '';
    const r = this.compute(line);
    if (typeof r === 'string') return '';
    return `= ${MathEngine.scaledToQuantityString(r.baseQuantityScaled)} ${this.baseShortCode(line)}`;
  }

  get grandTotal(): string {
    const total = this.lines.reduce((sum, l) => {
      const r = this.compute(l);
      return typeof r === 'string' ? sum : sum + r.lineTotalMinor;
    }, 0);
    return MathEngine.minorToDecimalString(total);
  }

  get supplierError(): string {
    return this.supplierId ? '' : 'Select a supplier.';
  }

  get dateError(): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(this.purchaseDate)) return 'Select a purchase date.';
    if (this.purchaseDate > PurchaseFormPage.todayLocal()) return 'Purchase date cannot be in the future.';
    return '';
  }

  // ---------------------------------------------------------------- save
  async save(confirm: boolean): Promise<void> {
    this.submitted = true;
    if (this.supplierError || this.dateError) {
      await this.toast(this.supplierError || this.dateError, 'warning');
      return;
    }
    if (this.lines.length === 0) {
      await this.toast('Add at least one product.', 'warning');
      return;
    }
    const computed = this.lines.map((l) => this.compute(l));
    const firstError = computed.find((c) => typeof c === 'string');
    if (firstError) {
      await this.toast(firstError as string, 'warning');
      return;
    }

    const business = this.businessService.currentBusiness();
    if (!business) return;
    const supplier = this.supplierService.getById(this.supplierId);

    this.isSaving.set(true);
    try {
      const saved = await this.purchaseService.saveDraft(
        business.id,
        {
          supplierId: this.supplierId,
          supplierName: supplier?.name ?? '',
          purchaseDate: this.purchaseDate,
          supplierReference: this.supplierReference,
          notes: this.notes,
          lines: computed as PurchaseLine[],
          branchId: business.defaultBranchId,
          warehouseId: business.defaultWarehouseId
        },
        this.purchaseId ?? undefined
      );

      if (confirm) {
        await this.purchaseService.confirmPurchase(business.id, saved.id);
        await this.toast(`${saved.purchaseNumber} confirmed. Receive goods when they arrive.`, 'success');
      } else {
        await this.toast(`${saved.purchaseNumber} saved as draft.`, 'success');
      }
      this.router.navigate(['/purchases', saved.id], { replaceUrl: true });
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Failed to save purchase.', 'danger');
    } finally {
      this.isSaving.set(false);
    }
  }

  format(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }

  goNewSupplier(): void {
    this.router.navigate(['/suppliers/new']);
  }

  stockLabel(p: Product): string {
    return MathEngine.scaledToQuantityString(p.currentStockScaled);
  }

  private async toast(message: string, color: string): Promise<void> {
    const t = await this.toastCtrl.create({ message, color, duration: 2800 });
    await t.present();
  }
}
