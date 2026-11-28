import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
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
  IonBadge,
  IonModal,
  IonLabel,
  IonInput,
  IonTextarea,
  IonSpinner,
  IonRefresher,
  IonRefresherContent,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  createOutline,
  trashOutline,
  checkmarkCircleOutline,
  checkmarkCircle,
  closeOutline,
  folderOpenOutline,
  cubeOutline,
  pricetagOutline,
  layersOutline,
  searchOutline,
  storefrontOutline,
  chevronBackOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Brand } from '../../../../core/models/product.model';
import { PaginationControlsComponent } from '../../../../shared/components/pagination-controls/pagination-controls.component';
import { CursorPager, PageSize } from '../../../../core/models/pagination.model';

@Component({
  selector: 'app-brand-list',
  templateUrl: './brand-list.page.html',
  styleUrls: ['./brand-list.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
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
    IonBadge,
    IonModal,
    IonLabel,
    IonInput,
    IonTextarea,
    IonSpinner,
    IonRefresher,
    IonRefresherContent
  ]
})
export class BrandListPage implements OnInit {
  private productService = inject(ProductService);
  private businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  searchTerm = signal('');
  filter = signal<'all' | 'with_products' | 'no_products'>('all');

  readonly pager = new CursorPager();
  readonly pagedBrands = signal<Brand[]>([]);

  // Modal State
  isModalOpen = signal(false);
  modalMode = signal<'create' | 'edit'>('create');
  editingBrandId = signal<string | null>(null);
  isSaving = signal(false);

  // Form State
  formName = '';
  formDescription = '';
  formTouched = false;

  readonly brands = computed(() => this.pagedBrands());
  readonly isLoading = computed(() => this.productService.isLoading());

  readonly totalBrandsCount = computed(() => this.brands().length);

  readonly brandsWithProductsCount = computed(() =>
    this.brands().filter((b) => this.getProductCount(b.id) > 0).length
  );

  readonly totalBrandedProducts = computed(() =>
    this.productService.products().filter((p) => !p.isDeleted && !!p.brandId).length
  );

  constructor() {
    addIcons({
      addOutline,
      createOutline,
      trashOutline,
      checkmarkCircleOutline,
      checkmarkCircle,
      closeOutline,
      folderOpenOutline,
      cubeOutline,
      pricetagOutline,
      layersOutline,
      searchOutline,
      storefrontOutline,
      chevronBackOutline
    });
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      const res = await this.productService.loadBrandsPaginated(business.id, {
        pageSize: this.pager.pageSize,
        cursor: this.pager.currentCursor,
        searchTerm: this.searchTerm(),
        filter: this.filter()
      });
      this.pagedBrands.set(res.items);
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

  getProductCount(brandId: string): number {
    return this.productService
      .products()
      .filter((p) => !p.isDeleted && p.brandId === brandId).length;
  }

  async onSearch(event: any): Promise<void> {
    this.searchTerm.set(event.detail.value ?? '');
    this.pager.reset();
    await this.load();
  }

  async onFilter(event: any): Promise<void> {
    this.filter.set(event.detail.value);
    this.pager.reset();
    await this.load();
  }

  openCreateModal(): void {
    this.modalMode.set('create');
    this.editingBrandId.set(null);
    this.formName = '';
    this.formDescription = '';
    this.formTouched = false;
    this.isModalOpen.set(true);
  }

  openEditModal(brand: Brand): void {
    this.modalMode.set('edit');
    this.editingBrandId.set(brand.id);
    this.formName = brand.name;
    this.formDescription = brand.description ?? '';
    this.formTouched = false;
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
  }

  async saveModal(): Promise<void> {
    this.formTouched = true;
    const name = this.formName.trim();
    if (!name) return;

    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (!business) return;

    this.isSaving.set(true);
    try {
      if (this.modalMode() === 'create') {
        await this.productService.createBrand(business.id, {
          name,
          description: this.formDescription.trim() || undefined
        });
        const toast = await this.toastCtrl.create({
          message: `Brand "${name}" added to catalog.`,
          duration: 2500,
          color: 'success',
          position: 'top'
        });
        await toast.present();
      } else {
        const id = this.editingBrandId();
        if (id) {
          await this.productService.updateBrand(id, business.id, {
            name,
            description: this.formDescription.trim() || undefined
          });
          const toast = await this.toastCtrl.create({
            message: `Brand "${name}" updated successfully.`,
            duration: 2500,
            color: 'success',
            position: 'top'
          });
          await toast.present();
        }
      }
      this.closeModal();
    } catch (err: any) {
      console.error('Save brand error:', err);
      const toast = await this.toastCtrl.create({
        message: err.message || 'Failed to save brand.',
        duration: 3500,
        color: 'danger',
        position: 'top'
      });
      await toast.present();
    } finally {
      this.isSaving.set(false);
    }
  }

  async confirmDelete(brand: Brand): Promise<void> {
    const productCount = this.getProductCount(brand.id);
    let message = `Are you sure you want to delete brand "${brand.name}"?`;
    if (productCount > 0) {
      message = `Warning: ${productCount} active product(s) are currently associated with "${brand.name}". Deleting this brand will unassign them.`;
    }

    const alert = await this.alertCtrl.create({
      header: 'Delete Brand',
      subHeader: brand.name,
      message,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            const business = await this.businessService.getOrLoadCurrentBusiness();
            if (!business) return;
            try {
              await this.productService.deleteBrand(brand.id, business.id);
              const toast = await this.toastCtrl.create({
                message: `Brand "${brand.name}" removed.`,
                duration: 2500,
                color: 'success',
                position: 'top'
              });
              await toast.present();
            } catch {
              const toast = await this.toastCtrl.create({
                message: 'Failed to delete brand.',
                duration: 3000,
                color: 'danger',
                position: 'top'
              });
              await toast.present();
            }
          }
        }
      ]
    });
    await alert.present();
  }

  goProducts(): void {
    this.router.navigate(['/products'], { replaceUrl: true });
  }
}
