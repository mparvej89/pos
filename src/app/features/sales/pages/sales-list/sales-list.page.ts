import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import {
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
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  receiptOutline,
  cartOutline,
  chevronBackOutline,
  peopleOutline,
  trendingUpOutline,
  walletOutline,
  alertCircleOutline,
  checkmarkCircleOutline,
  closeCircleOutline,
  timeOutline,
  cloudUploadOutline,
  chevronForwardOutline,
  eyeOutline
} from 'ionicons/icons';
import { SalesService } from '../../../../core/services/sales.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Sale } from '../../../../core/models/sale.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { PaginationControlsComponent } from '../../../../shared/components/pagination-controls/pagination-controls.component';
import { CursorPager, PageSize } from '../../../../core/models/pagination.model';

type SaleFilter = 'ALL' | 'PAID' | 'DUE' | 'VOIDED';

@Component({
  selector: 'app-sales-list',
  templateUrl: './sales-list.page.html',
  styleUrls: ['./sales-list.page.scss'],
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
export class SalesListPage implements OnInit {
  private salesService = inject(SalesService);
  private businessService = inject(BusinessService);
  private router = inject(Router);

  filter = signal<SaleFilter>('ALL');
  searchTerm = signal('');

  readonly pager = new CursorPager();
  readonly pagedSales = signal<Sale[]>([]);
  readonly isLoading = computed(() => this.salesService.isLoading());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly sales = computed(() => this.pagedSales());
  readonly totalSalesCount = computed(() => this.sales().length);
  readonly paidSalesCount = computed(
    () => this.sales().filter((s) => s.status !== 'VOIDED' && s.dueAmountMinor === 0).length
  );
  readonly dueSalesCount = computed(
    () => this.sales().filter((s) => s.status !== 'VOIDED' && s.dueAmountMinor > 0).length
  );
  readonly voidedSalesCount = computed(
    () => this.sales().filter((s) => s.status === 'VOIDED').length
  );
  readonly totalSalesAmount = computed(
    () => this.sales().filter((s) => s.status !== 'VOIDED').reduce((acc, s) => acc + s.totalMinor, 0)
  );
  readonly totalDueAmount = computed(
    () => this.sales().filter((s) => s.status !== 'VOIDED').reduce((acc, s) => acc + (s.dueAmountMinor || 0), 0)
  );

  constructor() {
    addIcons({
      addOutline,
      receiptOutline,
      cartOutline,
      chevronBackOutline,
      peopleOutline,
      trendingUpOutline,
      walletOutline,
      alertCircleOutline,
      checkmarkCircleOutline,
      closeCircleOutline,
      timeOutline,
      cloudUploadOutline,
      chevronForwardOutline,
      eyeOutline
    });
  }

  goDashboard(): void {
    this.router.navigate(['/dashboard']);
  }

  goCustomers(): void {
    this.router.navigate(['/customers']);
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const business = this.businessService.currentBusiness() || await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      this.salesService.loadOutbox(business.id);
      this.salesService.syncPendingOutbox(business.id).catch(() => {});
      const res = await this.salesService.loadSalesPaginated(business.id, {
        pageSize: this.pager.pageSize,
        cursor: this.pager.currentCursor,
        searchTerm: this.searchTerm(),
        filter: this.filter()
      });
      if (res.items.length > 0) {
        this.pagedSales.set(res.items);
        this.pager.recordPage(res.nextCursor, res.hasNextPage);
      } else if (this.salesService.sales().length > 0) {
        this.pagedSales.set(this.salesService.sales().slice(0, this.pager.pageSize));
      } else {
        this.pagedSales.set([]);
      }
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

  async onSearch(event: CustomEvent): Promise<void> {
    this.searchTerm.set((event.detail.value ?? '').trim());
    this.pager.reset();
    await this.load();
  }

  async onFilterChange(event: CustomEvent): Promise<void> {
    const val = event.detail.value;
    if (val === 'ALL' || val === 'PAID' || val === 'DUE' || val === 'VOIDED') {
      this.filter.set(val);
      this.pager.reset();
      await this.load();
    }
  }

  openSale(sale: Sale): void {
    this.router.navigate(['/sales', sale.id]);
  }

  openPos(): void {
    this.router.navigate(['/pos']);
  }

  format(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }
}
