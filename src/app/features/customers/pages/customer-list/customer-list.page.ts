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
  IonRefresher,
  IonRefresherContent,
  IonFab,
  IonFabButton,
  IonList,
  IonItem,
  IonLabel,
  IonBadge,
  IonCard,
  IonCardContent
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { addOutline, personOutline, callOutline, businessOutline } from 'ionicons/icons';
import { CustomerService } from '../../../../core/services/customer.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Customer } from '../../../../core/models/customer.model';
import { MathEngine } from '../../../../core/utils/math-engine';

@Component({
  selector: 'app-customer-list',
  templateUrl: './customer-list.page.html',
  styleUrls: ['./customer-list.page.scss'],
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
    IonRefresher,
    IonRefresherContent,
    IonFab,
    IonFabButton,
    IonList,
    IonItem,
    IonLabel,
    IonBadge,
    IonCard,
    IonCardContent
  ]
})
export class CustomerListPage implements OnInit {
  private customerService = inject(CustomerService);
  private businessService = inject(BusinessService);
  private router = inject(Router);

  searchTerm = signal('');
  readonly isLoading = computed(() => this.customerService.isLoading());
  readonly totalReceivable = computed(() => this.customerService.totalReceivableMinor());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly filtered = computed(() => {
    const term = this.searchTerm().toLowerCase();
    return this.customerService.customers().filter(
      (c) =>
        !term ||
        c.name.toLowerCase().includes(term) ||
        (c.companyName ?? '').toLowerCase().includes(term) ||
        (c.phone ?? '').includes(term)
    );
  });

  constructor() {
    addIcons({ addOutline, personOutline, callOutline, businessOutline });
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (business) await this.customerService.loadCustomers(business.id);
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    await this.load();
    (event.target as HTMLIonRefresherElement).complete();
  }

  onSearch(event: CustomEvent): void {
    this.searchTerm.set((event.detail.value ?? '').trim());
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
