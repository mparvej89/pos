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
  bagCheckOutline,
  chevronBackOutline
} from 'ionicons/icons';
import { PurchaseService } from '../../../../core/services/purchase.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Purchase, PurchaseStatus } from '../../../../core/models/purchase.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { PURCHASE_STATUS_COLOR, PURCHASE_STATUS_LABEL } from '../../purchase-status';
import { PaginationControlsComponent } from '../../../../shared/components/pagination-controls/pagination-controls.component';
import { CursorPager, PageSize } from '../../../../core/models/pagination.model';

type Filter = 'all' | 'draft' | 'open' | 'received';

@Component({
  selector: 'app-purchase-list',
  templateUrl: './purchase-list.page.html',
  styleUrls: ['./purchase-list.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    PaginationControlsComponent,
    IonHeader,
    IonToolbar,
    IonContent,
    IonButton,
    IonButtons,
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

  readonly pager = new CursorPager();
  readonly pagedPurchases = signal<Purchase[]>([]);
  readonly isLoading = computed(() => this.purchaseService.isLoading());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly purchases = computed(() => this.pagedPurchases());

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
      bagCheckOutline,
      chevronBackOutline
    });
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const business = this.businessService.currentBusiness() || await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      const res = await this.purchaseService.loadPurchasesPaginated(business.id, {
        pageSize: this.pager.pageSize,
        cursor: this.pager.currentCursor,
        searchTerm: this.search(),
        filter: this.filter()
      });
      this.pagedPurchases.set(res.items);
      this.pager.recordPage(res.nextCursor, res.hasNextPage);
    }
  }

  async onPageChange(newPage: number): Promise<void> {
    if (newPage > this.pager.currentPage) {
      if (this.pager.nextPage()) {
        await this.load();
      }
    } else if (newPage < this.pager.currentPage) {
      if (this.pager.prevPage()) {
        await this.load();
      }
    }
  }

  async onPageSizeChange(newSize: PageSize): Promise<void> {
    if (this.pager.setPageSize(newSize)) {
      await this.load();
    }
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    this.pager.reset();
    await this.load();
    (event.target as HTMLIonRefresherElement).complete();
  }

  async onFilter(event: CustomEvent): Promise<void> {
    this.filter.set(event.detail.value as Filter);
    this.pager.reset();
    await this.load();
  }

  async onSearch(event: CustomEvent): Promise<void> {
    this.search.set((event.detail.value ?? '').trim());
    this.pager.reset();
    await this.load();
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

  goDashboard(): void {
    this.router.navigate(['/dashboard']);
  }

  goSuppliers(): void {
    this.router.navigate(['/suppliers'], { replaceUrl: true });
  }
}
