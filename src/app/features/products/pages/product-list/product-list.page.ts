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
  IonGrid,
  IonRow,
  IonCol,
  IonCard,
  IonCardContent,
  IonSegment,
  IonSegmentButton,
  IonChip,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  cubeOutline,
  searchOutline,
  alertCircleOutline,
  chevronForwardOutline,
  createOutline,
  trashOutline,
  archiveOutline,
  filterOutline,
  listOutline,
  gridOutline,
  folderOpenOutline,
  pricetagOutline,
  scaleOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Product } from '../../../../core/models/product.model';
import { MathEngine } from '../../../../core/utils/math-engine';

@Component({
  selector: 'app-product-list',
  templateUrl: './product-list.page.html',
  styleUrls: ['./product-list.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonButtons,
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
    IonGrid,
    IonRow,
    IonCol,
    IonCard,
    IonCardContent,
    IonSegment,
    IonSegmentButton,
    IonChip
  ]
})
export class ProductListPage implements OnInit {
  private productService = inject(ProductService);
  private businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  searchTerm = signal('');
  activeFilter = signal<'all' | 'active' | 'low_stock'>('all');
  viewMode = signal<'list' | 'grid'>('list');

  readonly products = computed(() => this.productService.products());
  readonly isLoading = computed(() => this.productService.isLoading());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '');

  readonly filteredProducts = computed(() => {
    const term = this.searchTerm().toLowerCase();
    const filter = this.activeFilter();
    return this.products().filter(p => {
      if (p.isDeleted || p.isArchived) return false;
      const matchSearch =
        !term ||
        p.name.toLowerCase().includes(term) ||
        p.sku.toLowerCase().includes(term) ||
        (p.categoryName ?? '').toLowerCase().includes(term);
      const matchFilter =
        filter === 'all' ||
        (filter === 'active' && p.isActive) ||
        (filter === 'low_stock' && p.currentStockScaled <= p.minStockAlertScaled && p.minStockAlertScaled > 0);
      return matchSearch && matchFilter;
    });
  });

  readonly lowStockCount = computed(() =>
    this.products().filter(
      p => !p.isDeleted && !p.isArchived && p.minStockAlertScaled > 0 && p.currentStockScaled <= p.minStockAlertScaled
    ).length
  );

  constructor() {
    addIcons({
      addOutline,
      cubeOutline,
      searchOutline,
      alertCircleOutline,
      chevronForwardOutline,
      createOutline,
      trashOutline,
      archiveOutline,
      filterOutline,
      listOutline,
      gridOutline,
      folderOpenOutline,
      pricetagOutline,
      scaleOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await this.loadProducts(business.id);
    }
  }

  async loadProducts(businessId: string): Promise<void> {
    try {
      await this.productService.loadProducts(businessId);
    } catch {
      const toast = await this.toastCtrl.create({
        message: 'Failed to load products.',
        duration: 3000,
        color: 'danger'
      });
      await toast.present();
    }
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await this.loadProducts(business.id);
    }
    (event.target as HTMLIonRefresherElement).complete();
  }

  onSearch(event: CustomEvent): void {
    this.searchTerm.set((event.detail.value ?? '').trim());
  }

  onFilterChange(event: CustomEvent): void {
    this.activeFilter.set(event.detail.value as 'all' | 'active' | 'low_stock');
  }

  toggleView(): void {
    this.viewMode.set(this.viewMode() === 'list' ? 'grid' : 'list');
  }

  navigateToCreate(): void {
    this.router.navigate(['/products/new']);
  }

  navigateToEdit(product: Product): void {
    this.router.navigate(['/products', product.id, 'edit']);
  }

  formatStock(product: Product): string {
    const qty = product.currentStockScaled / 10000;
    return qty % 1 === 0 ? qty.toFixed(0) : qty.toFixed(2);
  }

  formatPrice(minor: number): string {
    const sym = this.currency();
    const val = MathEngine.minorToDecimalString(minor);
    return sym ? `${sym} ${val}` : val;
  }

  isLowStock(product: Product): boolean {
    return product.minStockAlertScaled > 0 && product.currentStockScaled <= product.minStockAlertScaled;
  }

  getStockBadgeColor(product: Product): string {
    if (product.currentStockScaled <= 0) return 'danger';
    if (this.isLowStock(product)) return 'warning';
    return 'success';
  }

  async confirmArchive(product: Product): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Archive Product',
      message: `Archive "${product.name}"? It will be hidden but not deleted.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Archive',
          role: 'confirm',
          handler: async () => {
            try {
              await this.productService.archiveProduct(product.id, product.businessId);
              const toast = await this.toastCtrl.create({
                message: 'Product archived.',
                duration: 2000,
                color: 'medium'
              });
              await toast.present();
            } catch {
              const toast = await this.toastCtrl.create({
                message: 'Failed to archive product.',
                duration: 3000,
                color: 'danger'
              });
              await toast.present();
            }
          }
        }
      ]
    });
    await alert.present();
  }

  navigateToCategories(): void {
    this.router.navigate(['/categories']);
  }

  navigateToUnits(): void {
    this.router.navigate(['/units']);
  }

  navigateToBrands(): void {
    this.router.navigate(['/brands']);
  }
}
