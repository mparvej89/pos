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
  IonIcon,
  IonList,
  IonItem,
  IonLabel,
  IonInput,
  IonBadge,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonRefresher,
  IonRefresherContent,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  chevronBackOutline,
  trashOutline,
  createOutline,
  checkmarkOutline,
  closeOutline,
  folderOpenOutline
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
    IonIcon,
    IonList,
    IonItem,
    IonLabel,
    IonInput,
    IonBadge,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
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

  newCategoryName = '';
  newCategoryNameBn = '';
  isSaving = signal(false);
  editingId = signal<string | null>(null);
  editName = '';
  editNameBn = '';

  readonly categories = computed(() =>
    this.productService.categories().filter(c => !c.isDeleted)
  );
  readonly isLoading = computed(() => this.productService.isLoading());

  constructor() {
    addIcons({
      addOutline,
      chevronBackOutline,
      trashOutline,
      createOutline,
      checkmarkOutline,
      closeOutline,
      folderOpenOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await this.productService.loadCategories(business.id);
    }
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) await this.productService.loadCategories(business.id);
    (event.target as HTMLIonRefresherElement).complete();
  }

  async addCategory(): Promise<void> {
    const name = this.newCategoryName.trim();
    if (!name) return;
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (!business) return;
    this.isSaving.set(true);
    try {
      await this.productService.createCategory(business.id, {
        name,
        nameBn: this.newCategoryNameBn.trim() || undefined
      });
      this.newCategoryName = '';
      this.newCategoryNameBn = '';
      const toast = await this.toastCtrl.create({
        message: `Category "${name}" created.`,
        duration: 2000,
        color: 'success'
      });
      await toast.present();
    } catch {
      const toast = await this.toastCtrl.create({
        message: 'Failed to create category.',
        duration: 3000,
        color: 'danger'
      });
      await toast.present();
    } finally {
      this.isSaving.set(false);
    }
  }

  startEdit(cat: Category): void {
    this.editingId.set(cat.id);
    this.editName = cat.name;
    this.editNameBn = cat.nameBn ?? '';
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.editName = '';
    this.editNameBn = '';
  }

  async saveEdit(cat: Category): Promise<void> {
    const name = this.editName.trim();
    if (!name) return;
    this.isSaving.set(true);
    try {
      await this.productService.updateCategory(cat.id, cat.businessId, {
        name,
        nameBn: this.editNameBn.trim() || undefined
      });
      this.cancelEdit();
      const toast = await this.toastCtrl.create({
        message: 'Category updated.',
        duration: 2000,
        color: 'success'
      });
      await toast.present();
    } catch {
      const toast = await this.toastCtrl.create({
        message: 'Failed to update category.',
        duration: 3000,
        color: 'danger'
      });
      await toast.present();
    } finally {
      this.isSaving.set(false);
    }
  }

  async confirmDelete(cat: Category): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Delete Category',
      message: `Delete "${cat.name}"? This cannot be undone.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            try {
              await this.productService.deleteCategory(cat.id, cat.businessId);
              const toast = await this.toastCtrl.create({
                message: 'Category deleted.',
                duration: 2000,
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

  goBack(): void {
    this.router.navigate(['/products']);
  }
}
