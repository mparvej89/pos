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
import { addOutline, peopleOutline, callOutline, businessOutline } from 'ionicons/icons';
import { SupplierService } from '../../../../core/services/supplier.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Supplier } from '../../../../core/models/purchase.model';
import { MathEngine } from '../../../../core/utils/math-engine';

@Component({
  selector: 'app-supplier-list',
  templateUrl: './supplier-list.page.html',
  styleUrls: ['./supplier-list.page.scss'],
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
export class SupplierListPage implements OnInit {
  private supplierService = inject(SupplierService);
  private businessService = inject(BusinessService);
  private router = inject(Router);

  searchTerm = signal('');
  readonly isLoading = computed(() => this.supplierService.isLoading());
  readonly totalPayable = computed(() => this.supplierService.totalPayableMinor());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');

  readonly filtered = computed(() => {
    const term = this.searchTerm().toLowerCase();
    return this.supplierService.suppliers().filter(
      (s) =>
        !term ||
        s.name.toLowerCase().includes(term) ||
        (s.companyName ?? '').toLowerCase().includes(term) ||
        (s.phone ?? '').includes(term)
    );
  });

  constructor() {
    addIcons({ addOutline, peopleOutline, callOutline, businessOutline });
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
}
