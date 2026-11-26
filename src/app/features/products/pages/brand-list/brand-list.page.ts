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
  storefrontOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Brand } from '../../../../core/models/product.model';

@Component({
  selector: 'app-brand-list',
  templateUrl: './brand-list.page.html',
  styleUrls: ['./brand-list.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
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

  // Modal State
  isModalOpen = signal(false);
  modalMode = signal<'create' | 'edit'>('create');
  editingBrandId = signal<string | null>(null);
  isSaving = signal(false);

  // Form State
  formName = '';
  formDescription = '';
  formTouched = false;

  readonly brands = computed(() => this.productService.brands().filter((b) => !b.isDeleted));
  readonly isLoading = computed(() => this.productService.isLoading());

  readonly totalBrandsCount = computed(() => this.brands().length);

  readonly brandsWithProductsCount = computed(() =>
    this.brands().filter((b) => this.getProductCount(b.id) > 0).length
  );

  readonly totalBrandedProducts = computed(() =>
    this.productService.products().filter((p) => !p.isDeleted && !!p.brandId).length
  );

  readonly filteredBrands = computed(() => {
    let list = this.brands();
    const query = this.searchTerm().trim().toLowerCase();

    if (query) {
      list = list.filter(
        (b) =>
          b.name.toLowerCase().includes(query) ||
          (b.description && b.description.toLowerCase().includes(query))
      );
    }

    const currentFilter = this.filter();
    if (currentFilter === 'with_products') {
      list = list.filter((b) => this.getProductCount(b.id) > 0);
    } else if (currentFilter === 'no_products') {
      list = list.filter((b) => this.getProductCount(b.id) === 0);
    }

    return list;
  });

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
      storefrontOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await Promise.all([
        this.productService.loadBrands(business.id),
        this.productService.loadProducts(business.id)
      ]);
    }
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await Promise.all([
        this.productService.loadBrands(business.id),
        this.productService.loadProducts(business.id)
      ]);
    }
    (event.target as HTMLIonRefresherElement).complete();
  }

  getProductCount(brandId: string): number {
    return this.productService
      .products()
      .filter((p) => !p.isDeleted && p.brandId === brandId).length;
  }

  onSearch(event: any): void {
    this.searchTerm.set(event.detail.value ?? '');
  }

  onFilter(event: any): void {
    this.filter.set(event.detail.value);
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
    this.router.navigate(['/products']);
  }
}
