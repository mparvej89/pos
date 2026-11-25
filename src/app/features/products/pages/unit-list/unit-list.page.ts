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
  IonNote,
  IonSelect,
  IonSelectOption,
  IonToggle,
  IonGrid,
  IonRow,
  IonCol,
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
  scaleOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Unit } from '../../../../core/models/product.model';

@Component({
  selector: 'app-unit-list',
  templateUrl: './unit-list.page.html',
  styleUrls: ['./unit-list.page.scss'],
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
    IonRefresherContent,
    IonNote,
    IonSelect,
    IonSelectOption,
    IonToggle,
    IonGrid,
    IonRow,
    IonCol
  ]
})
export class UnitListPage implements OnInit {
  private productService = inject(ProductService);
  private businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  // New unit form
  newName = '';
  newShortCode = '';
  newIsBase = true;
  newBaseUnitId: string | null = null;
  newNumerator = 1;
  newDenominator = 1;
  isSaving = signal(false);

  readonly units = computed(() => this.productService.units().filter(u => !u.isDeleted));
  readonly baseUnits = computed(() => this.units().filter(u => u.isBaseUnit));
  readonly derivedUnits = computed(() => this.units().filter(u => !u.isBaseUnit));
  readonly isLoading = computed(() => this.productService.isLoading());

  constructor() {
    addIcons({
      addOutline,
      chevronBackOutline,
      trashOutline,
      createOutline,
      checkmarkOutline,
      closeOutline,
      scaleOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await this.productService.loadUnits(business.id);
    }
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) await this.productService.loadUnits(business.id);
    (event.target as HTMLIonRefresherElement).complete();
  }

  get conversionPreview(): string {
    if (this.newIsBase) return 'Base unit';
    const baseUnit = this.baseUnits().find(u => u.id === this.newBaseUnitId);
    if (!baseUnit || !this.newNumerator || !this.newDenominator) return '';
    const factor = this.newNumerator / this.newDenominator;
    return `1 ${this.newShortCode || 'unit'} = ${factor % 1 === 0 ? factor.toFixed(0) : factor.toFixed(4)} ${baseUnit.shortCode}`;
  }

  async addUnit(): Promise<void> {
    const name = this.newName.trim();
    const shortCode = this.newShortCode.trim().toUpperCase();
    if (!name || !shortCode) {
      const toast = await this.toastCtrl.create({ message: 'Name and short code are required.', duration: 2500, color: 'warning' });
      await toast.present();
      return;
    }
    if (!this.newIsBase && !this.newBaseUnitId) {
      const toast = await this.toastCtrl.create({ message: 'Select a base unit for conversion.', duration: 2500, color: 'warning' });
      await toast.present();
      return;
    }
    if (!this.newIsBase && (this.newNumerator <= 0 || this.newDenominator <= 0)) {
      const toast = await this.toastCtrl.create({ message: 'Conversion numerator and denominator must be positive.', duration: 2500, color: 'warning' });
      await toast.present();
      return;
    }

    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (!business) return;
    this.isSaving.set(true);
    try {
      await this.productService.createUnit(business.id, {
        name,
        shortCode,
        isBaseUnit: this.newIsBase,
        baseUnitId: this.newIsBase ? null : this.newBaseUnitId,
        rationalNumerator: this.newIsBase ? 1 : this.newNumerator,
        rationalDenominator: this.newIsBase ? 1 : this.newDenominator
      });
      this.newName = '';
      this.newShortCode = '';
      this.newIsBase = true;
      this.newBaseUnitId = null;
      this.newNumerator = 1;
      this.newDenominator = 1;
      const toast = await this.toastCtrl.create({ message: `Unit "${name}" created.`, duration: 2000, color: 'success' });
      await toast.present();
    } catch {
      const toast = await this.toastCtrl.create({ message: 'Failed to create unit.', duration: 3000, color: 'danger' });
      await toast.present();
    } finally {
      this.isSaving.set(false);
    }
  }

  async confirmDelete(unit: Unit): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Delete Unit',
      message: `Delete "${unit.name}"? Products using this unit may be affected.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            try {
              await this.productService.deleteUnit(unit.id, unit.businessId);
              const toast = await this.toastCtrl.create({ message: 'Unit deleted.', duration: 2000, color: 'medium' });
              await toast.present();
            } catch {
              const toast = await this.toastCtrl.create({ message: 'Failed to delete unit.', duration: 3000, color: 'danger' });
              await toast.present();
            }
          }
        }
      ]
    });
    await alert.present();
  }

  formatConversion(unit: Unit): string {
    if (unit.isBaseUnit) return 'Base unit';
    const base = this.units().find(u => u.id === unit.baseUnitId);
    const factor = unit.rationalNumerator / unit.rationalDenominator;
    return `1 ${unit.shortCode} = ${factor % 1 === 0 ? factor.toFixed(0) : factor.toFixed(4)} ${base?.shortCode ?? '?'}`;
  }

  goBack(): void {
    this.router.navigate(['/products']);
  }
}
