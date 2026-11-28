import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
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
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  personOutline,
  peopleOutline,
  callOutline,
  businessOutline,
  walletOutline,
  chevronForwardOutline,
  checkmarkCircleOutline,
  warningOutline,
  mailOutline,
  locationOutline,
  receiptOutline,
  chevronBackOutline,
  personAddOutline,
  cardOutline,
  alertCircleOutline
} from 'ionicons/icons';
import { CustomerService } from '../../../../core/services/customer.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Customer } from '../../../../core/models/customer.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { PaginationControlsComponent } from '../../../../shared/components/pagination-controls/pagination-controls.component';
import { CursorPager, PageSize } from '../../../../core/models/pagination.model';

type CustomerFilter = 'all' | 'due' | 'clear';

@Component({
  selector: 'app-customer-list',
  templateUrl: './customer-list.page.html',
  styleUrls: ['./customer-list.page.scss'],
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
export class CustomerListPage implements OnInit {
  private customerService = inject(CustomerService);
  private businessService = inject(BusinessService);
  private router = inject(Router);

  filter = signal<CustomerFilter>('all');
  searchTerm = signal('');
  readonly pager = new CursorPager();
  readonly pagedCustomers = signal<Customer[]>([]);

  readonly isLoading = computed(() => this.customerService.isLoading());
  readonly totalReceivable = computed(() => this.customerService.totalReceivableMinor());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly customers = computed(() => this.pagedCustomers());
  readonly totalCustomersCount = computed(() => this.customers().length);
  readonly withDuesCount = computed(
    () => this.customers().filter((c) => (c.receivableBalanceMinor || 0) > 0).length
  );
  readonly clearBalanceCount = computed(
    () => this.customers().filter((c) => (c.receivableBalanceMinor || 0) === 0).length
  );

  constructor() {
    addIcons({
      addOutline,
      personOutline,
      peopleOutline,
      callOutline,
      businessOutline,
      walletOutline,
      chevronForwardOutline,
      checkmarkCircleOutline,
      warningOutline,
      mailOutline,
      locationOutline,
      receiptOutline,
      chevronBackOutline,
      personAddOutline,
      cardOutline,
      alertCircleOutline
    });
  }

  goDashboard(): void {
    this.router.navigate(['/dashboard']);
  }

  goSales(): void {
    this.router.navigate(['/sales']);
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const business = this.businessService.currentBusiness() || await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      const res = await this.customerService.loadCustomersPaginated(business.id, {
        pageSize: this.pager.pageSize,
        cursor: this.pager.currentCursor,
        searchTerm: this.searchTerm(),
        filter: this.filter()
      });
      this.pagedCustomers.set(res.items);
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
    this.filter.set(event.detail.value as CustomerFilter);
    this.pager.reset();
    await this.load();
  }

  async onSearch(event: CustomEvent): Promise<void> {
    this.searchTerm.set((event.detail.value ?? '').trim());
    this.pager.reset();
    await this.load();
  }

  format(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }

  openCustomer(c: Customer): void {
    if (c.isWalkIn) return; // Walk-in is auto-managed
    this.router.navigate(['/customers', c.id, 'edit']);
  }

  create(): void {
    this.router.navigate(['/customers/new']);
  }
}
