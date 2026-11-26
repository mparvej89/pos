import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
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
  IonBadge,
  IonModal,
  IonItem,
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
  searchOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Category } from '../../../../core/models/product.model';

@Component({
  selector: 'app-category-list',
  templateUrl: './category-list.page.html',
  styleUrls: ['./category-list.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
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
    IonBadge,
    IonModal,
    IonItem,
    IonLabel,
    IonInput,
    IonTextarea,
    IonSpinner,
    IonRefresher,
    IonRefresherContent
  ]
})
export class CategoryListPage implements OnInit {
  private productService = inject(ProductService);
  private businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  searchTerm = signal('');
  filter = signal<'all' | 'active' | 'with_products'>('all');

  // Modal State
  isModalOpen = signal(false);
  modalMode = signal<'create' | 'edit'>('create');
  editingCategoryId = signal<string | null>(null);
  isSaving = signal(false);

  // Form State
  formName = '';
  formNameBn = '';
  formDescription = '';
  formIsActive = true;
  formTouched = false;

  readonly categories = computed(() =>
    this.productService.categories().filter((c) => !c.isDeleted)
  );

  readonly products = computed(() =>
    this.productService.products().filter((p) => !p.isDeleted)
  );

  readonly isLoading = computed(() => this.productService.isLoading());

  readonly totalCategoriesCount = computed(() => this.categories().length);

  readonly activeCategoriesCount = computed(
    () => this.categories().filter((c) => c.isActive !== false).length
  );

  readonly categoriesWithProductsCount = computed(
    () => this.categories().filter((c) => this.getProductCount(c.id) > 0).length
  );

  readonly totalCategorizedProducts = computed(
    () => this.products().filter((p) => !!p.categoryId).length
  );

  readonly filteredCategories = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const currentFilter = this.filter();
    let list = this.categories();

    if (currentFilter === 'active') {
      list = list.filter((c) => c.isActive !== false);
    } else if (currentFilter === 'with_products') {
      list = list.filter((c) => this.getProductCount(c.id) > 0);
    }

    if (!term) return list;

    return list.filter((c) => {
      const matchName = c.name.toLowerCase().includes(term);
      const matchBn = c.nameBn ? c.nameBn.toLowerCase().includes(term) : false;
      const matchDesc = c.description ? c.description.toLowerCase().includes(term) : false;
      return matchName || matchBn || matchDesc;
    });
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
      searchOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await Promise.all([
        this.productService.loadCategories(business.id),
        this.productService.loadProducts(business.id)
      ]);
    }
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await Promise.all([
        this.productService.loadCategories(business.id),
        this.productService.loadProducts(business.id)
      ]);
    }
    (event.target as HTMLIonRefresherElement).complete();
  }

  getProductCount(categoryId: string): number {
    return this.products().filter((p) => p.categoryId === categoryId).length;
  }

  onSearch(event: CustomEvent): void {
    this.searchTerm.set(event.detail.value ?? '');
  }

  onFilter(event: CustomEvent): void {
    const val = event.detail.value as 'all' | 'active' | 'with_products';
    this.filter.set(val || 'all');
  }

  // ── Modal Actions ──────────────────────────────────────────
  openCreateModal(): void {
    this.modalMode.set('create');
    this.editingCategoryId.set(null);
    this.formName = '';
    this.formNameBn = '';
    this.formDescription = '';
    this.formIsActive = true;
    this.formTouched = false;
    this.isModalOpen.set(true);
  }

  openEditModal(cat: Category): void {
    this.modalMode.set('edit');
    this.editingCategoryId.set(cat.id);
    this.formName = cat.name;
    this.formNameBn = cat.nameBn ?? '';
    this.formDescription = cat.description ?? '';
    this.formIsActive = cat.isActive !== false;
    this.formTouched = false;
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
  }

  async saveCategory(): Promise<void> {
    this.formTouched = true;
    const name = this.formName.trim();
    if (!name) return;

    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (!business) return;

    this.isSaving.set(true);
    try {
      if (this.modalMode() === 'create') {
        await this.productService.createCategory(business.id, {
          name,
          nameBn: this.formNameBn.trim() || undefined,
          description: this.formDescription.trim() || undefined
        });
        const toast = await this.toastCtrl.create({
          message: `Category "${name}" created successfully.`,
          duration: 2500,
          color: 'success'
        });
        await toast.present();
      } else {
        const id = this.editingCategoryId();
        if (id) {
          await this.productService.updateCategory(id, business.id, {
            name,
            nameBn: this.formNameBn.trim() || undefined,
            description: this.formDescription.trim() || undefined
          });
          const toast = await this.toastCtrl.create({
            message: `Category "${name}" updated.`,
            duration: 2500,
            color: 'success'
          });
          await toast.present();
        }
      }
      this.closeModal();
    } catch {
      const toast = await this.toastCtrl.create({
        message: 'Failed to save category. Please try again.',
        duration: 3000,
        color: 'danger'
      });
      await toast.present();
    } finally {
      this.isSaving.set(false);
    }
  }

  async confirmDelete(cat: Category): Promise<void> {
    const productCount = this.getProductCount(cat.id);
    const alert = await this.alertCtrl.create({
      header: 'Delete Category',
      subHeader: cat.name,
      message:
        productCount > 0
          ? `This category currently has ${productCount} assigned products. Deleting it will leave those products uncategorized.`
          : 'Are you sure you want to delete this category? This action cannot be undone.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            try {
              await this.productService.deleteCategory(cat.id, cat.businessId);
              const toast = await this.toastCtrl.create({
                message: `Category "${cat.name}" deleted.`,
                duration: 2500,
                color: 'medium'
              });
              await toast.present();
            } catch {
              const toast = await this.toastCtrl.create({
                message: 'Failed to delete category.',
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

  goProducts(): void {
    this.router.navigate(['/products']);
  }
}
