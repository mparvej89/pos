import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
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
  scaleOutline,
  chevronBackOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Product } from '../../../../core/models/product.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { PaginationControlsComponent } from '../../../../shared/components/pagination-controls/pagination-controls.component';
import { CursorPager, PageSize } from '../../../../core/models/pagination.model';

@Component({
  selector: 'app-product-list',
  templateUrl: './product-list.page.html',
  styleUrls: ['./product-list.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    PaginationControlsComponent,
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

  readonly pager = new CursorPager();
  readonly pagedProducts = signal<Product[]>([]);
  readonly isLoading = computed(() => this.productService.isLoading());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '');

  readonly lowStockCount = computed(() =>
    this.pagedProducts().filter(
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
      scaleOutline,
      chevronBackOutline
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
      const res = await this.productService.loadProductsPaginated(businessId, {
        pageSize: this.pager.pageSize,
        cursor: this.pager.currentCursor,
        searchTerm: this.searchTerm(),
        filter: this.activeFilter()
      });
      this.pagedProducts.set(res.items);
      this.pager.recordPage(res.nextCursor, res.hasNextPage);
    } catch {
      const toast = await this.toastCtrl.create({
        message: 'Failed to load products.',
        duration: 3000,
        color: 'danger'
      });
      await toast.present();
    }
  }

  async onPageChange(newPage: number): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;

    if (newPage > this.pager.currentPage) {
      if (this.pager.nextPage()) {
        await this.loadProducts(business.id);
      }
    } else if (newPage < this.pager.currentPage) {
      if (this.pager.prevPage()) {
        await this.loadProducts(business.id);
      }
    }
  }

  async onPageSizeChange(newSize: PageSize): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    if (this.pager.setPageSize(newSize)) {
      await this.loadProducts(business.id);
    }
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    this.pager.reset();
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await this.loadProducts(business.id);
    }
    (event.target as HTMLIonRefresherElement).complete();
  }

  async onSearch(event: CustomEvent): Promise<void> {
    this.searchTerm.set((event.detail.value ?? '').trim());
    this.pager.reset();
    const business = this.businessService.currentBusiness();
    if (business) {
      await this.loadProducts(business.id);
    }
  }

  async onFilterChange(event: CustomEvent): Promise<void> {
    this.activeFilter.set(event.detail.value as 'all' | 'active' | 'low_stock');
    this.pager.reset();
    const business = this.businessService.currentBusiness();
    if (business) {
      await this.loadProducts(business.id);
    }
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

  goDashboard(): void {
    this.router.navigate(['/dashboard']);
  }

  navigateToCategories(): void {
    this.router.navigate(['/categories'], { replaceUrl: true });
  }

  navigateToUnits(): void {
    this.router.navigate(['/units'], { replaceUrl: true });
  }

  navigateToBrands(): void {
    this.router.navigate(['/brands'], { replaceUrl: true });
  }
}
