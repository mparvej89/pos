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
  searchOutline,
  chevronBackOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Unit } from '../../../../core/models/product.model';
import { PaginationControlsComponent } from '../../../../shared/components/pagination-controls/pagination-controls.component';
import { CursorPager, PageSize } from '../../../../core/models/pagination.model';

@Component({
  selector: 'app-unit-list',
  templateUrl: './unit-list.page.html',
  styleUrls: ['./unit-list.page.scss'],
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

  readonly pager = new CursorPager();
  readonly pagedUnits = signal<Unit[]>([]);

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

  readonly units = computed(() => this.pagedUnits());
  readonly baseUnits = computed(() => this.productService.units().filter((u) => !u.isDeleted && u.isBaseUnit));
  readonly derivedUnits = computed(() => this.units().filter((u) => !u.isBaseUnit));
  readonly isLoading = computed(() => this.productService.isLoading());

  readonly totalUnitsCount = computed(() => this.units().length);
  readonly baseUnitsCount = computed(() => this.baseUnits().length);
  readonly derivedUnitsCount = computed(() => this.derivedUnits().length);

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
      this.productService.loadUnits(business.id);

      const res = await this.productService.loadUnitsPaginated(business.id, {
        pageSize: this.pager.pageSize,
        cursor: this.pager.currentCursor,
        searchTerm: this.searchTerm(),
        filter: this.filter()
      });
      this.pagedUnits.set(res.items);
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
    this.router.navigate(['/products'], { replaceUrl: true });
  }
}
