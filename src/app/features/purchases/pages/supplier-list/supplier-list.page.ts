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
  peopleOutline,
  callOutline,
  businessOutline,
  cardOutline,
  chevronForwardOutline,
  checkmarkCircleOutline,
  warningOutline,
  mailOutline,
  locationOutline,
  receiptOutline,
  chevronBackOutline
} from 'ionicons/icons';
import { SupplierService } from '../../../../core/services/supplier.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Supplier } from '../../../../core/models/purchase.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { PaginationControlsComponent } from '../../../../shared/components/pagination-controls/pagination-controls.component';
import { CursorPager, PageSize } from '../../../../core/models/pagination.model';

type SupplierFilter = 'all' | 'payable' | 'clear';

@Component({
  selector: 'app-supplier-list',
  templateUrl: './supplier-list.page.html',
  styleUrls: ['./supplier-list.page.scss'],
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
export class SupplierListPage implements OnInit {
  private supplierService = inject(SupplierService);
  private businessService = inject(BusinessService);
  private router = inject(Router);

  filter = signal<SupplierFilter>('all');
  searchTerm = signal('');

  readonly pager = new CursorPager();
  readonly pagedSuppliers = signal<Supplier[]>([]);

  readonly isLoading = computed(() => this.supplierService.isLoading());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly suppliers = computed(() => this.pagedSuppliers());

  readonly totalSuppliersCount = computed(() => this.suppliers().length);

  readonly withBalanceCount = computed(
    () => this.suppliers().filter((s) => s.payableBalanceMinor > 0).length
  );

  readonly zeroBalanceCount = computed(
    () => this.suppliers().filter((s) => s.payableBalanceMinor === 0).length
  );

  readonly totalPayable = computed(() => this.supplierService.totalPayableMinor());

  constructor() {
    addIcons({
      addOutline,
      peopleOutline,
      callOutline,
      businessOutline,
      cardOutline,
      chevronForwardOutline,
      checkmarkCircleOutline,
      warningOutline,
      mailOutline,
      locationOutline,
      receiptOutline,
      chevronBackOutline
    });
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const business = this.businessService.currentBusiness() || await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      const res = await this.supplierService.loadSuppliersPaginated(business.id, {
        pageSize: this.pager.pageSize,
        cursor: this.pager.currentCursor,
        searchTerm: this.searchTerm(),
        filter: this.filter()
      });
      this.pagedSuppliers.set(res.items);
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
    this.filter.set(event.detail.value as SupplierFilter);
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

  openSupplier(s: Supplier): void {
    this.router.navigate(['/suppliers', s.id, 'edit']);
  }

  create(): void {
    this.router.navigate(['/suppliers/new']);
  }

  goDashboard(): void {
    this.router.navigate(['/dashboard']);
  }

  goPurchases(): void {
    this.router.navigate(['/purchases'], { replaceUrl: true });
  }
}
