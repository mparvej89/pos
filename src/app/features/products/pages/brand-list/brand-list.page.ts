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
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonRefresher,
  IonRefresherContent,
  IonBadge,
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
  pricetagOutline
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
export class BrandListPage implements OnInit {
  private productService = inject(ProductService);
  private businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  newBrandName = '';
  newBrandDescription = '';
  isSaving = signal(false);
  editingId = signal<string | null>(null);
  editName = '';
  editDescription = '';

  readonly brands = computed(() => this.productService.brands().filter(b => !b.isDeleted));
  readonly isLoading = computed(() => this.productService.isLoading());

  constructor() {
    addIcons({
      addOutline,
      chevronBackOutline,
      trashOutline,
      createOutline,
      checkmarkOutline,
      closeOutline,
      pricetagOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await this.productService.loadBrands(business.id);
    }
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) await this.productService.loadBrands(business.id);
    (event.target as HTMLIonRefresherElement).complete();
  }

  async addBrand(): Promise<void> {
    const name = this.newBrandName.trim();
    if (!name) return;
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (!business) return;
    this.isSaving.set(true);
    try {
      await this.productService.createBrand(business.id, {
        name,
        description: this.newBrandDescription.trim() || undefined
      });
      this.newBrandName = '';
      this.newBrandDescription = '';
      const toast = await this.toastCtrl.create({ message: `Brand "${name}" created.`, duration: 2000, color: 'success' });
      await toast.present();
    } catch {
      const toast = await this.toastCtrl.create({ message: 'Failed to create brand.', duration: 3000, color: 'danger' });
      await toast.present();
    } finally {
      this.isSaving.set(false);
    }
  }

  startEdit(brand: Brand): void {
    this.editingId.set(brand.id);
    this.editName = brand.name;
    this.editDescription = brand.description ?? '';
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.editName = '';
    this.editDescription = '';
  }

  async saveEdit(brand: Brand): Promise<void> {
    const name = this.editName.trim();
    if (!name) return;
    this.isSaving.set(true);
    try {
      await this.productService.updateBrand(brand.id, brand.businessId, {
        name,
        description: this.editDescription.trim() || undefined
      });
      this.cancelEdit();
      const toast = await this.toastCtrl.create({ message: 'Brand updated.', duration: 2000, color: 'success' });
      await toast.present();
    } catch {
      const toast = await this.toastCtrl.create({ message: 'Failed to update brand.', duration: 3000, color: 'danger' });
      await toast.present();
    } finally {
      this.isSaving.set(false);
    }
  }

  async confirmDelete(brand: Brand): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Delete Brand',
      message: `Delete "${brand.name}"?`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            try {
              await this.productService.deleteBrand(brand.id, brand.businessId);
              const toast = await this.toastCtrl.create({ message: 'Brand deleted.', duration: 2000, color: 'medium' });
              await toast.present();
            } catch {
              const toast = await this.toastCtrl.create({ message: 'Failed to delete brand.', duration: 3000, color: 'danger' });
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
