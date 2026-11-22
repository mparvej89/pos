import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonButtons,
  IonBackButton,
  IonIcon,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardContent,
  IonBadge,
  IonNote,
  IonProgressBar,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  createOutline,
  checkmarkDoneOutline,
  downloadOutline,
  closeCircleOutline
} from 'ionicons/icons';
import { PurchaseService } from '../../../../core/services/purchase.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Purchase, PurchaseLine } from '../../../../core/models/purchase.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { PURCHASE_STATUS_COLOR, PURCHASE_STATUS_LABEL } from '../../purchase-status';

@Component({
  selector: 'app-purchase-detail',
  templateUrl: './purchase-detail.page.html',
  styleUrls: ['./purchase-detail.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonButtons,
    IonBackButton,
    IonIcon,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonBadge,
    IonNote,
    IonProgressBar
  ]
})
export class PurchaseDetailPage implements OnInit {
  private purchaseService = inject(PurchaseService);
  private businessService = inject(BusinessService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  readonly statusLabel = PURCHASE_STATUS_LABEL;
  readonly statusColor = PURCHASE_STATUS_COLOR;

  private purchaseId = '';
  isLoading = signal(true);
  isWorking = signal(false);

  readonly purchase = computed<Purchase | undefined>(() =>
    this.purchaseService.purchases().find((p) => p.id === this.purchaseIdSignal())
  );
  private purchaseIdSignal = signal('');
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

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

  constructor() {
    addIcons({ createOutline, checkmarkDoneOutline, downloadOutline, closeCircleOutline });
  }

  async ionViewWillEnter(): Promise<void> {
    // Refresh when returning from the receive screen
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
      const p = await this.purchaseService.getPurchase(business.id, this.purchaseId);
      if (!p) await this.toast('Purchase not found.', 'danger');
    } catch {
      await this.toast('Failed to load purchase.', 'danger');
    } finally {
      this.isLoading.set(false);
    }
  }

  format(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }

  qty(scaled: number): string {
    return MathEngine.scaledToQuantityString(scaled);
  }

  receivedPct(line: PurchaseLine): number {
    return line.baseQuantityScaled > 0 ? line.receivedBaseQuantityScaled / line.baseQuantityScaled : 0;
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
      header: 'Confirm Purchase',
      message: `Confirm ${p.purchaseNumber}? ${this.currency()} ${this.format(p.totalMinor)} will be added to ${p.supplierName}'s payable. Stock changes only when goods are received.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Confirm', role: 'confirm', handler: () => this.run(() => this.doConfirm()) }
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
          ? `Cancel ${p.purchaseNumber}? The supplier payable of ${this.currency()} ${this.format(p.totalMinor)} will be reversed.`
          : `Cancel draft ${p.purchaseNumber}?`,
      buttons: [
        { text: 'Keep', role: 'cancel' },
        { text: 'Cancel Purchase', role: 'destructive', handler: () => this.run(() => this.doCancel()) }
      ]
    });
    await alert.present();
  }

  private async doConfirm(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    await this.purchaseService.confirmPurchase(business.id, this.purchaseId);
    await this.toast('Purchase confirmed.', 'success');
  }

  private async doCancel(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    await this.purchaseService.cancelPurchase(business.id, this.purchaseId);
    await this.toast('Purchase cancelled.', 'medium');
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
