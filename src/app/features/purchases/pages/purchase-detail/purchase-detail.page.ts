import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonButtons,
  IonBackButton,
  IonIcon,
  IonBadge,
  IonProgressBar,
  IonSpinner,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  createOutline,
  checkmarkDoneOutline,
  downloadOutline,
  closeCircleOutline,
  receiptOutline,
  businessOutline,
  callOutline,
  mailOutline,
  calendarOutline,
  cubeOutline,
  timeOutline,
  checkmarkCircleOutline,
  hourglassOutline,
  chevronBackOutline,
  documentTextOutline,
  informationCircleOutline,
  arrowForwardOutline,
  pricetagOutline
} from 'ionicons/icons';
import { PurchaseService } from '../../../../core/services/purchase.service';
import { BusinessService } from '../../../../core/services/business.service';
import { SupplierService } from '../../../../core/services/supplier.service';
import { Purchase, PurchaseLine, PurchaseStatus } from '../../../../core/models/purchase.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { PURCHASE_STATUS_COLOR, PURCHASE_STATUS_LABEL } from '../../purchase-status';

@Component({
  selector: 'app-purchase-detail',
  templateUrl: './purchase-detail.page.html',
  styleUrls: ['./purchase-detail.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonContent,
    IonButton,
    IonButtons,
    IonIcon,
    IonBadge,
    IonProgressBar,
    IonSpinner
  ]
})
export class PurchaseDetailPage implements OnInit {
  private purchaseService = inject(PurchaseService);
  private businessService = inject(BusinessService);
  private supplierService = inject(SupplierService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  readonly statusLabel = PURCHASE_STATUS_LABEL;
  readonly statusColor = PURCHASE_STATUS_COLOR;

  readonly statusIcon: Record<PurchaseStatus, string> = {
    DRAFT: 'document-text-outline',
    CONFIRMED: 'time-outline',
    PARTIALLY_RECEIVED: 'hourglass-outline',
    RECEIVED: 'checkmark-circle-outline',
    CANCELLED: 'close-circle-outline'
  };

  private purchaseId = '';
  isLoading = signal(true);
  isWorking = signal(false);

  readonly purchase = computed<Purchase | undefined>(() =>
    this.purchaseService.purchases().find((p) => p.id === this.purchaseIdSignal())
  );
  private purchaseIdSignal = signal('');
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly supplier = computed(() => {
    const p = this.purchase();
    if (!p) return undefined;
    return this.supplierService.suppliers().find((s) => s.id === p.supplierId);
  });

  readonly canEdit = computed(() => this.purchase()?.status === 'DRAFT');
  readonly canConfirm = computed(() => this.purchase()?.status === 'DRAFT');
  readonly canReceive = computed(() => {
    const s = this.purchase()?.status;
    return s === 'CONFIRMED' || s === 'PARTIALLY_RECEIVED';
  });
  readonly canCancel = computed(() => {
    const p = this.purchase();
    if (!p) return false;
    if (p.status === 'DRAFT') return true;
    return p.status === 'CONFIRMED' && p.lines.every((l) => l.receivedBaseQuantityScaled === 0);
  });

  // Overall receiving percentage across all lines
  readonly overallReceivedPct = computed(() => {
    const p = this.purchase();
    if (!p || p.lines.length === 0) return 0;
    const totalOrdered = p.lines.reduce((sum, l) => sum + l.baseQuantityScaled, 0);
    const totalReceived = p.lines.reduce((sum, l) => sum + l.receivedBaseQuantityScaled, 0);
    return totalOrdered > 0 ? Math.min(1, totalReceived / totalOrdered) : 0;
  });

  readonly overallReceivedDisplay = computed(() => {
    return Math.round(this.overallReceivedPct() * 100);
  });

  constructor() {
    addIcons({
      createOutline,
      checkmarkDoneOutline,
      downloadOutline,
      closeCircleOutline,
      receiptOutline,
      businessOutline,
      callOutline,
      mailOutline,
      calendarOutline,
      cubeOutline,
      timeOutline,
      checkmarkCircleOutline,
      hourglassOutline,
      chevronBackOutline,
      documentTextOutline,
      informationCircleOutline,
      arrowForwardOutline,
      pricetagOutline
    });
  }

  async ionViewWillEnter(): Promise<void> {
    if (this.purchaseId) await this.reload();
  }

  async ngOnInit(): Promise<void> {
    this.purchaseId = this.route.snapshot.paramMap.get('id') ?? '';
    this.purchaseIdSignal.set(this.purchaseId);
    await this.reload();
  }

  private async reload(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    try {
      await this.supplierService.loadSuppliers(business.id);
      const p = await this.purchaseService.getPurchase(business.id, this.purchaseId);
      if (!p) await this.toast('Purchase not found.', 'danger');
    } catch {
      await this.toast('Failed to load purchase.', 'danger');
    } finally {
      this.isLoading.set(false);
    }
  }

  goPurchases(): void {
    this.router.navigate(['/purchases']);
  }

  format(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }

  qty(scaled: number): string {
    return MathEngine.scaledToQuantityString(scaled);
  }

  receivedPct(line: PurchaseLine): number {
    return line.baseQuantityScaled > 0 ? Math.min(1, line.receivedBaseQuantityScaled / line.baseQuantityScaled) : 0;
  }

  receivedPctDisplay(line: PurchaseLine): number {
    return Math.round(this.receivedPct(line) * 100);
  }

  edit(): void {
    this.router.navigate(['/purchases', this.purchaseId, 'edit']);
  }

  receive(): void {
    this.router.navigate(['/purchases', this.purchaseId, 'receive']);
  }

  async confirm(): Promise<void> {
    const p = this.purchase();
    if (!p) return;
    const alert = await this.alertCtrl.create({
      header: 'Confirm Purchase Order',
      message: `Confirm ${p.purchaseNumber}? This will create a binding payable of ${this.currency()} ${this.format(p.totalMinor)} against ${p.supplierName}. Stock levels will increase once physical goods are received.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Confirm Order', role: 'confirm', handler: () => this.run(() => this.doConfirm()) }
      ]
    });
    await alert.present();
  }

  async cancel(): Promise<void> {
    const p = this.purchase();
    if (!p) return;
    const alert = await this.alertCtrl.create({
      header: 'Cancel Purchase',
      message:
        p.status === 'CONFIRMED'
          ? `Cancel ${p.purchaseNumber}? The accrued supplier payable of ${this.currency()} ${this.format(p.totalMinor)} will be fully reversed.`
          : `Cancel draft ${p.purchaseNumber}? This will mark the draft as cancelled.`,
      buttons: [
        { text: 'Keep Order', role: 'cancel' },
        { text: 'Yes, Cancel Purchase', role: 'destructive', handler: () => this.run(() => this.doCancel()) }
      ]
    });
    await alert.present();
  }

  private async doConfirm(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    await this.purchaseService.confirmPurchase(business.id, this.purchaseId);
    await this.toast('Purchase confirmed successfully.', 'success');
  }

  private async doCancel(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    await this.purchaseService.cancelPurchase(business.id, this.purchaseId);
    await this.toast('Purchase cancelled and liability reversed.', 'medium');
  }

  private async run(fn: () => Promise<void>): Promise<void> {
    this.isWorking.set(true);
    try {
      await fn();
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Action failed.', 'danger');
    } finally {
      this.isWorking.set(false);
    }
  }

  private async toast(message: string, color: string): Promise<void> {
    const t = await this.toastCtrl.create({ message, color, duration: 2800 });
    await t.present();
  }
}
