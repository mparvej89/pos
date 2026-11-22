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
  IonFab,
  IonFabButton,
  IonList,
  IonItem,
  IonBadge
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, receiptOutline, cartOutline } from 'ionicons/icons';
import { SalesService } from '../../../../core/services/sales.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Sale } from '../../../../core/models/sale.model';
import { MathEngine } from '../../../../core/utils/math-engine';

type SaleFilter = 'ALL' | 'PAID' | 'DUE' | 'VOIDED';

@Component({
  selector: 'app-sales-list',
  templateUrl: './sales-list.page.html',
  styleUrls: ['./sales-list.page.scss'],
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
    IonSearchbar,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonRefresher,
    IonRefresherContent,
    IonFab,
    IonFabButton,
    IonList,
    IonItem,
    IonBadge
  ]
})
export class SalesListPage implements OnInit {
  private salesService = inject(SalesService);
  private businessService = inject(BusinessService);
  private router = inject(Router);

  filter = signal<SaleFilter>('ALL');
  searchTerm = signal('');

  readonly isLoading = computed(() => this.salesService.isLoading());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly filteredSales = computed(() => {
    const f = this.filter();
    const term = this.searchTerm().toLowerCase();
    return this.salesService.sales().filter((s) => {
      const matchFilter =
        f === 'ALL' ||
        (f === 'PAID' && s.status === 'CONFIRMED' && s.dueAmountMinor === 0) ||
        (f === 'DUE' && s.status === 'CONFIRMED' && s.dueAmountMinor > 0) ||
        (f === 'VOIDED' && s.status === 'VOIDED');

      const matchSearch =
        !term ||
        s.invoiceNumber.toLowerCase().includes(term) ||
        s.customerName.toLowerCase().includes(term) ||
        (s.customerPhone && s.customerPhone.includes(term));

      return matchFilter && matchSearch;
    });
  });

  constructor() {
    addIcons({ addOutline, receiptOutline, cartOutline });
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (business) {
      await this.salesService.loadSales(business.id);
    }
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    await this.load();
    (event.target as HTMLIonRefresherElement).complete();
  }

  onFilterChange(event: CustomEvent): void {
    const val = event.detail.value;
    if (val === 'ALL' || val === 'PAID' || val === 'DUE' || val === 'VOIDED') {
      this.filter.set(val);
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
