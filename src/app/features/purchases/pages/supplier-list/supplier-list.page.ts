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
  receiptOutline
} from 'ionicons/icons';
import { SupplierService } from '../../../../core/services/supplier.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Supplier } from '../../../../core/models/purchase.model';
import { MathEngine } from '../../../../core/utils/math-engine';

type SupplierFilter = 'all' | 'payable' | 'clear';

@Component({
  selector: 'app-supplier-list',
  templateUrl: './supplier-list.page.html',
  styleUrls: ['./supplier-list.page.scss'],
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
export class SupplierListPage implements OnInit {
  private supplierService = inject(SupplierService);
  private businessService = inject(BusinessService);
  private router = inject(Router);

  filter = signal<SupplierFilter>('all');
  searchTerm = signal('');
  readonly isLoading = computed(() => this.supplierService.isLoading());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly suppliers = computed(() => this.supplierService.suppliers());

  readonly totalSuppliersCount = computed(() => this.suppliers().length);

  readonly withBalanceCount = computed(
    () => this.suppliers().filter((s) => s.payableBalanceMinor > 0).length
  );

  readonly zeroBalanceCount = computed(
    () => this.suppliers().filter((s) => s.payableBalanceMinor === 0).length
  );

  readonly totalPayable = computed(() => this.supplierService.totalPayableMinor());

  readonly filtered = computed(() => {
    const f = this.filter();
    const term = this.searchTerm().toLowerCase();

    return this.suppliers().filter((s) => {
      const matchFilter =
        f === 'all' ||
        (f === 'payable' && s.payableBalanceMinor > 0) ||
        (f === 'clear' && s.payableBalanceMinor === 0);

      const matchSearch =
        !term ||
        s.name.toLowerCase().includes(term) ||
        (s.companyName ?? '').toLowerCase().includes(term) ||
        (s.phone ?? '').includes(term) ||
        (s.email ?? '').toLowerCase().includes(term);

      return matchFilter && matchSearch;
    });
  });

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
      receiptOutline
    });
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (business) await this.supplierService.loadSuppliers(business.id);
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    await this.load();
    (event.target as HTMLIonRefresherElement).complete();
  }

  onFilter(event: CustomEvent): void {
    this.filter.set(event.detail.value as SupplierFilter);
  }

  onSearch(event: CustomEvent): void {
    this.searchTerm.set((event.detail.value ?? '').trim());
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

  goPurchases(): void {
    this.router.navigate(['/purchases']);
  }
}
