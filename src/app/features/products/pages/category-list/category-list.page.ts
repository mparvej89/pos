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
  searchOutline,
  chevronBackOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Category } from '../../../../core/models/product.model';
import { PaginationControlsComponent } from '../../../../shared/components/pagination-controls/pagination-controls.component';
import { CursorPager, PageSize } from '../../../../core/models/pagination.model';

@Component({
  selector: 'app-category-list',
  templateUrl: './category-list.page.html',
  styleUrls: ['./category-list.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PaginationControlsComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonButtons,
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

  readonly pager = new CursorPager();
  readonly pagedCategories = signal<Category[]>([]);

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

  readonly categories = computed(() => this.pagedCategories());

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
      chevronBackOutline
    });
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async load(): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      const res = await this.productService.loadCategoriesPaginated(business.id, {
        pageSize: this.pager.pageSize,
        cursor: this.pager.currentCursor,
        searchTerm: this.searchTerm(),
        filter: this.filter()
      });
      this.pagedCategories.set(res.items);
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

  getProductCount(categoryId: string): number {
    return this.products().filter((p) => p.categoryId === categoryId).length;
  }

  async onSearch(event: CustomEvent): Promise<void> {
    this.searchTerm.set(event.detail.value ?? '');
    this.pager.reset();
    await this.load();
  }

  async onFilter(event: CustomEvent): Promise<void> {
    const val = event.detail.value as 'all' | 'active' | 'with_products';
    this.filter.set(val || 'all');
    this.pager.reset();
    await this.load();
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
    this.router.navigate(['/products'], { replaceUrl: true });
  }
}
