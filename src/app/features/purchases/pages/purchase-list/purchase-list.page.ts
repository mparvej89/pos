import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonButtons,
  IonBackButton,
  IonIcon,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonLabel,
  IonRefresher,
  IonRefresherContent,
  IonBadge,
  IonSpinner
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  receiptOutline,
  peopleOutline,
  timeOutline,
  checkmarkCircleOutline,
  hourglassOutline,
  closeCircleOutline,
  documentTextOutline,
  cashOutline,
  cubeOutline,
  calendarOutline,
  chevronForwardOutline,
  businessOutline,
  cardOutline,
  bagCheckOutline
} from 'ionicons/icons';
import { PurchaseService } from '../../../../core/services/purchase.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Purchase, PurchaseStatus } from '../../../../core/models/purchase.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { PURCHASE_STATUS_COLOR, PURCHASE_STATUS_LABEL } from '../../purchase-status';

type Filter = 'all' | 'draft' | 'open' | 'received';

@Component({
  selector: 'app-purchase-list',
  templateUrl: './purchase-list.page.html',
  styleUrls: ['./purchase-list.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonContent,
    IonButton,
    IonButtons,
    IonBackButton,
    IonIcon,
    IonSearchbar,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonRefresher,
    IonRefresherContent,
    IonBadge,
    IonSpinner
  ]
})
export class PurchaseListPage implements OnInit {
  private purchaseService = inject(PurchaseService);
  private businessService = inject(BusinessService);
  private router = inject(Router);

  readonly statusLabel = PURCHASE_STATUS_LABEL;
  readonly statusColor = PURCHASE_STATUS_COLOR;

  readonly statusIcon: Record<PurchaseStatus, string> = {
    DRAFT: 'document-text-outline',
    CONFIRMED: 'time-outline',
    PARTIALLY_RECEIVED: 'hourglass-outline',
    RECEIVED: 'checkmark-circle-outline',
    CANCELLED: 'close-circle-outline'
  };

  filter = signal<Filter>('all');
  search = signal('');
  readonly isLoading = computed(() => this.purchaseService.isLoading());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly purchases = computed(() => this.purchaseService.purchases());

  readonly totalSpendMinor = computed(() =>
    this.purchases()
      .filter((p) => p.status !== 'CANCELLED')
      .reduce((sum, p) => sum + p.totalMinor, 0)
  );

  readonly totalCount = computed(() => this.purchases().length);

  readonly openCount = computed(
    () => this.purchases().filter((p) => p.status === 'CONFIRMED' || p.status === 'PARTIALLY_RECEIVED').length
  );

  readonly receivedCount = computed(
    () => this.purchases().filter((p) => p.status === 'RECEIVED').length
  );

  readonly draftCount = computed(
    () => this.purchases().filter((p) => p.status === 'DRAFT').length
  );

  readonly filtered = computed(() => {
    const f = this.filter();
    const term = this.search().toLowerCase();
    return this.purchases().filter((p) => {
      const matchFilter =
        f === 'all' ||
        (f === 'draft' && p.status === 'DRAFT') ||
        (f === 'open' && (p.status === 'CONFIRMED' || p.status === 'PARTIALLY_RECEIVED')) ||
        (f === 'received' && p.status === 'RECEIVED');
      const matchSearch =
        !term ||
        p.purchaseNumber.toLowerCase().includes(term) ||
        p.supplierName.toLowerCase().includes(term) ||
        (p.supplierReference ?? '').toLowerCase().includes(term);
      return matchFilter && matchSearch;
    });
  });

  constructor() {
    addIcons({
      addOutline,
      receiptOutline,
      peopleOutline,
      timeOutline,
      checkmarkCircleOutline,
      hourglassOutline,
      closeCircleOutline,
      documentTextOutline,
      cashOutline,
      cubeOutline,
      calendarOutline,
      chevronForwardOutline,
      businessOutline,
      cardOutline,
      bagCheckOutline
    });
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (business) await this.purchaseService.loadPurchases(business.id);
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    await this.load();
    (event.target as HTMLIonRefresherElement).complete();
  }

  onFilter(event: CustomEvent): void {
    this.filter.set(event.detail.value as Filter);
  }

  onSearch(event: CustomEvent): void {
    this.search.set((event.detail.value ?? '').trim());
  }

  format(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }

  open(p: Purchase): void {
    this.router.navigate(['/purchases', p.id]);
  }

  create(): void {
    this.router.navigate(['/purchases/new']);
  }

  goSuppliers(): void {
    this.router.navigate(['/suppliers']);
  }
}
