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
  IonSpinner,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  downloadOutline,
  checkmarkDoneOutline,
  cubeOutline,
  businessOutline,
  timeOutline,
  calendarOutline,
  informationCircleOutline,
  refreshOutline,
  checkmarkCircleOutline,
  alertCircleOutline
} from 'ionicons/icons';
import { PurchaseService } from '../../../../core/services/purchase.service';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Purchase, PurchaseLine, ReceiveLineInput } from '../../../../core/models/purchase.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { remainingBaseQuantity } from '../../../../core/utils/purchase-calc';

export interface ReceiveRow {
  line: PurchaseLine;
  remainingScaled: number;
  qtyStr: string;
  batchNumber: string;
  expiryDate: string;
}

const QTY_PATTERN = /^\d+(\.\d{1,4})?$/;

@Component({
  selector: 'app-purchase-receive',
  templateUrl: './purchase-receive.page.html',
  styleUrls: ['./purchase-receive.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonContent,
    IonButtons,
    IonBackButton,
    IonIcon,
    IonSpinner
  ]
})
export class PurchaseReceivePage implements OnInit {
  private purchaseService = inject(PurchaseService);
  private productService = inject(ProductService);
  private businessService = inject(BusinessService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  purchase: Purchase | null = null;
  rows: ReceiveRow[] = [];
  notes = '';
  submitted = false;
  isSaving = signal(false);
  isLoading = signal(true);

  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  constructor() {
    addIcons({
      downloadOutline,
      checkmarkDoneOutline,
      cubeOutline,
      businessOutline,
      timeOutline,
      calendarOutline,
      informationCircleOutline,
      refreshOutline,
      checkmarkCircleOutline,
      alertCircleOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = this.businessService.currentBusiness();
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    if (!business) return;
    try {
      this.purchase = await this.purchaseService.getPurchase(business.id, id);
      if (!this.purchase || (this.purchase.status !== 'CONFIRMED' && this.purchase.status !== 'PARTIALLY_RECEIVED')) {
        await this.toast('This purchase cannot be received.', 'warning');
        this.router.navigate(['/purchases', id], { replaceUrl: true });
        return;
      }
      this.rows = this.purchase.lines
        .map((line) => ({
          line,
          remainingScaled: remainingBaseQuantity(line),
          qtyStr: MathEngine.scaledToQuantityString(remainingBaseQuantity(line)),
          batchNumber: '',
          expiryDate: ''
        }))
        .filter((r) => r.remainingScaled > 0);
    } finally {
      this.isLoading.set(false);
    }
  }

  qty(scaled: number): string {
    return MathEngine.scaledToQuantityString(scaled);
  }

  format(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }

  costPerBase(row: ReceiveRow): string {
    return MathEngine.minorToDecimalString(Math.round(row.line.baseUnitCostMicros / 10000));
  }

  receiveAll(): void {
    this.rows.forEach((r) => (r.qtyStr = MathEngine.scaledToQuantityString(r.remainingScaled)));
  }

  clearAll(): void {
    this.rows.forEach((r) => (r.qtyStr = '0'));
  }

  fillRowMax(row: ReceiveRow): void {
    row.qtyStr = MathEngine.scaledToQuantityString(row.remainingScaled);
  }

  rowError(row: ReceiveRow): string {
    const raw = (row.qtyStr ?? '').toString();
    if (raw === '' || !QTY_PATTERN.test(raw)) return 'Enter a valid quantity (max 4 decimals).';
    const scaled = MathEngine.decimalToQuantityScaled(raw);
    if (scaled > row.remainingScaled) {
      return `Cannot exceed remaining ${this.qty(row.remainingScaled)} ${row.line.baseUnitShortCode}.`;
    }
    if (scaled > 0 && row.line.hasBatchExpiry && !row.batchNumber.trim()) return 'Batch number is required.';
    if (scaled > 0 && row.line.isExpiryTracked && row.expiryDate && row.expiryDate < this.purchase!.purchaseDate) {
      return 'Expiry date is before the purchase date.';
    }
    return '';
  }

  rowValue(row: ReceiveRow): string {
    if (this.rowError(row)) return '0.00';
    const scaled = MathEngine.decimalToQuantityScaled(row.qtyStr);
    return this.format(MathEngine.computeLineTotalMinor(scaled, row.line.baseUnitCostMicros));
  }

  get totalValue(): string {
    const total = this.rows.reduce((sum, r) => {
      if (this.rowError(r)) return sum;
      return sum + MathEngine.computeLineTotalMinor(MathEngine.decimalToQuantityScaled(r.qtyStr), r.line.baseUnitCostMicros);
    }, 0);
    return this.format(total);
  }

  get totalReceivingUnits(): number {
    return this.rows.reduce((sum, r) => {
      if (this.rowError(r)) return sum;
      return sum + (Number(r.qtyStr) || 0);
    }, 0);
  }

  async submit(): Promise<void> {
    this.submitted = true;
    const firstError = this.rows.map((r) => this.rowError(r)).find((e) => !!e);
    if (firstError) {
      await this.toast(firstError, 'warning');
      return;
    }
    const inputs: ReceiveLineInput[] = this.rows
      .map((r) => ({
        lineId: r.line.lineId,
        receiveBaseQuantityScaled: MathEngine.decimalToQuantityScaled(r.qtyStr),
        batchNumber: r.batchNumber.trim() || undefined,
        expiryDate: r.expiryDate || undefined
      }))
      .filter((i) => i.receiveBaseQuantityScaled > 0);

    if (inputs.length === 0) {
      await this.toast('Enter a quantity for at least one item.', 'warning');
      return;
    }

    const alert = await this.alertCtrl.create({
      header: 'Confirm Goods Receiving',
      message: `Receive ${inputs.length} product(s) worth ${this.currency()} ${this.totalValue} into stock inventory? This immediately records Stock Ledger movements and updates Moving Average Cost.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Receive into Stock', role: 'confirm', handler: () => this.doReceive(inputs) }
      ]
    });
    await alert.present();
  }

  private async doReceive(inputs: ReceiveLineInput[]): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business || !this.purchase) return;
    this.isSaving.set(true);
    try {
      const { purchase } = await this.purchaseService.receiveGoods(business.id, this.purchase.id, inputs, this.notes);
      await this.productService.loadProducts(business.id);
      await this.toast(
        purchase.status === 'RECEIVED' ? 'All items received successfully into inventory!' : 'Partial goods receipt saved. Inventory updated.',
        'success'
      );
      this.router.navigate(['/purchases', purchase.id], { replaceUrl: true });
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Failed to receive goods.', 'danger');
    } finally {
      this.isSaving.set(false);
    }
  }

  private async toast(message: string, color: string): Promise<void> {
    const t = await this.toastCtrl.create({ message, color, duration: 3000 });
    await t.present();
  }
}
