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
  IonSelect,
  IonSelectOption,
  IonToggle,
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
  scaleOutline,
  cubeOutline,
  swapHorizontalOutline,
  layersOutline,
  searchOutline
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
    IonSelect,
    IonSelectOption,
    IonToggle,
    IonSpinner,
    IonRefresher,
    IonRefresherContent
  ]
})
export class UnitListPage implements OnInit {
  private productService = inject(ProductService);
  private businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  searchTerm = signal('');
  filter = signal<'all' | 'base' | 'derived'>('all');

  // Modal State
  isModalOpen = signal(false);
  modalMode = signal<'create' | 'edit'>('create');
  editingUnitId = signal<string | null>(null);
  isSaving = signal(false);

  // Form State
  formName = '';
  formShortCode = '';
  formNameBn = '';
  formIsBase = true;
  formBaseUnitId: string | null = null;
  formNumerator = 1;
  formDenominator = 1;
  formTouched = false;

  readonly units = computed(() => this.productService.units().filter((u) => !u.isDeleted));
  readonly baseUnits = computed(() => this.units().filter((u) => u.isBaseUnit));
  readonly derivedUnits = computed(() => this.units().filter((u) => !u.isBaseUnit));
  readonly isLoading = computed(() => this.productService.isLoading());

  readonly totalUnitsCount = computed(() => this.units().length);
  readonly baseUnitsCount = computed(() => this.baseUnits().length);
  readonly derivedUnitsCount = computed(() => this.derivedUnits().length);

  readonly filteredUnits = computed(() => {
    let list = this.units();
    const query = this.searchTerm().trim().toLowerCase();

    if (query) {
      list = list.filter(
        (u) =>
          u.name.toLowerCase().includes(query) ||
          u.shortCode.toLowerCase().includes(query) ||
          (u.nameBn && u.nameBn.toLowerCase().includes(query))
      );
    }

    const currentFilter = this.filter();
    if (currentFilter === 'base') {
      list = list.filter((u) => u.isBaseUnit);
    } else if (currentFilter === 'derived') {
      list = list.filter((u) => !u.isBaseUnit);
    }

    return list;
  });

  get conversionPreview(): string {
    if (this.formIsBase) return 'Base unit (1:1 standard scale)';
    const baseUnit = this.baseUnits().find((u) => u.id === this.formBaseUnitId);
    if (!baseUnit || !this.formNumerator || !this.formDenominator) return '';
    const factor = this.formNumerator / this.formDenominator;
    const factorStr = factor % 1 === 0 ? factor.toFixed(0) : factor.toFixed(4);
    return `1 ${this.formShortCode || 'UNIT'} = ${factorStr} ${baseUnit.shortCode}`;
  }

  constructor() {
    addIcons({
      addOutline,
      createOutline,
      trashOutline,
      checkmarkCircleOutline,
      checkmarkCircle,
      closeOutline,
      scaleOutline,
      cubeOutline,
      swapHorizontalOutline,
      layersOutline,
      searchOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await Promise.all([
        this.productService.loadUnits(business.id),
        this.productService.loadProducts(business.id)
      ]);
    }
  }

  async handleRefresh(event: CustomEvent): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      await Promise.all([
        this.productService.loadUnits(business.id),
        this.productService.loadProducts(business.id)
      ]);
    }
    (event.target as HTMLIonRefresherElement).complete();
  }

  getProductCount(unitId: string): number {
    return this.productService.products().filter(
      (p) =>
        !p.isDeleted &&
        (p.baseUnitId === unitId || p.secondaryUnits?.some((s) => s.unitId === unitId))
    ).length;
  }

  formatConversion(unit: Unit): string {
    if (unit.isBaseUnit) return 'Base unit';
    const base = this.units().find((u) => u.id === unit.baseUnitId);
    const num = unit.rationalNumerator ?? 1;
    const den = unit.rationalDenominator ?? 1;
    const factor = num / den;
    const factorStr = factor % 1 === 0 ? factor.toFixed(0) : factor.toFixed(4);
    return `1 ${unit.shortCode} = ${factorStr} ${base ? base.shortCode : 'Base'}`;
  }

  getBaseUnitName(unit: Unit): string {
    if (unit.isBaseUnit) return 'Standard Base';
    const base = this.units().find((u) => u.id === unit.baseUnitId);
    return base ? `${base.name} (${base.shortCode})` : 'Unknown Base';
  }

  onSearch(event: any): void {
    this.searchTerm.set(event.detail.value ?? '');
  }

  onFilter(event: any): void {
    this.filter.set(event.detail.value);
  }

  openCreateModal(): void {
    this.modalMode.set('create');
    this.editingUnitId.set(null);
    this.formName = '';
    this.formShortCode = '';
    this.formNameBn = '';
    this.formIsBase = true;
    this.formBaseUnitId = this.baseUnits()[0]?.id ?? null;
    this.formNumerator = 1;
    this.formDenominator = 1;
    this.formTouched = false;
    this.isModalOpen.set(true);
  }

  openEditModal(unit: Unit): void {
    this.modalMode.set('edit');
    this.editingUnitId.set(unit.id);
    this.formName = unit.name;
    this.formShortCode = unit.shortCode;
    this.formNameBn = unit.nameBn ?? '';
    this.formIsBase = unit.isBaseUnit;
    this.formBaseUnitId = unit.baseUnitId ?? this.baseUnits()[0]?.id ?? null;
    this.formNumerator = unit.rationalNumerator ?? 1;
    this.formDenominator = unit.rationalDenominator ?? 1;
    this.formTouched = false;
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
  }

  async saveModal(): Promise<void> {
    this.formTouched = true;
    const name = this.formName.trim();
    const shortCode = this.formShortCode.trim().toUpperCase();

    if (!name || !shortCode) return;
    if (!this.formIsBase && !this.formBaseUnitId) return;
    if (!this.formIsBase && (this.formNumerator <= 0 || this.formDenominator <= 0)) return;

    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (!business) return;

    this.isSaving.set(true);
    try {
      if (this.modalMode() === 'create') {
        await this.productService.createUnit(business.id, {
          name,
          shortCode,
          nameBn: this.formNameBn.trim() || undefined,
          isBaseUnit: this.formIsBase,
          baseUnitId: this.formIsBase ? null : this.formBaseUnitId,
          rationalNumerator: this.formIsBase ? 1 : this.formNumerator,
          rationalDenominator: this.formIsBase ? 1 : this.formDenominator
        });
        const toast = await this.toastCtrl.create({
          message: `Unit "${name} (${shortCode})" added.`,
          duration: 2500,
          color: 'success',
          position: 'top'
        });
        await toast.present();
      } else {
        const id = this.editingUnitId();
        if (id) {
          await this.productService.updateUnit(id, business.id, {
            name,
            shortCode,
            nameBn: this.formNameBn.trim() || undefined,
            isBaseUnit: this.formIsBase,
            baseUnitId: this.formIsBase ? null : this.formBaseUnitId,
            rationalNumerator: this.formIsBase ? 1 : this.formNumerator,
            rationalDenominator: this.formIsBase ? 1 : this.formDenominator
          });
          const toast = await this.toastCtrl.create({
            message: `Unit "${name}" updated successfully.`,
            duration: 2500,
            color: 'success',
            position: 'top'
          });
          await toast.present();
        }
      }
      this.closeModal();
    } catch (err: any) {
      console.error('Save unit error:', err);
      const toast = await this.toastCtrl.create({
        message: err.message || 'Failed to save unit.',
        duration: 3500,
        color: 'danger',
        position: 'top'
      });
      await toast.present();
    } finally {
      this.isSaving.set(false);
    }
  }

  async confirmDelete(unit: Unit): Promise<void> {
    const productCount = this.getProductCount(unit.id);
    let message = `Are you sure you want to delete unit "${unit.name} (${unit.shortCode})"?`;
    if (productCount > 0) {
      message = `Warning: ${productCount} product(s) reference this unit. Deleting it may cause conversion or display issues.`;
    }

    const alert = await this.alertCtrl.create({
      header: 'Delete Unit',
      subHeader: `${unit.name} (${unit.shortCode})`,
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
              await this.productService.deleteUnit(unit.id, business.id);
              const toast = await this.toastCtrl.create({
                message: `Unit "${unit.name}" deleted.`,
                duration: 2500,
                color: 'success',
                position: 'top'
              });
              await toast.present();
            } catch {
              const toast = await this.toastCtrl.create({
                message: 'Failed to delete unit.',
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
