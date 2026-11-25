import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import {
  IonHeader,
  IonToolbar,
  IonContent,
  IonButton,
  IonButtons,
  IonBackButton,
  IonIcon,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  checkmarkOutline,
  trashOutline,
  businessOutline,
  callOutline,
  mailOutline,
  locationOutline,
  cardOutline,
  documentTextOutline,
  informationCircleOutline,
  arrowBackOutline
} from 'ionicons/icons';
import { SupplierService } from '../../../../core/services/supplier.service';
import { BusinessService } from '../../../../core/services/business.service';
import { SUPPORTED_DIAL_CODES, CountryDialCode } from '../../../../core/models/business.model';
import { MathEngine } from '../../../../core/utils/math-engine';

type Field = 'name' | 'phone' | 'email' | 'openingBalance';

@Component({
  selector: 'app-supplier-form',
  templateUrl: './supplier-form.page.html',
  styleUrls: ['./supplier-form.page.scss'],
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
    IonIcon
  ]
})
export class SupplierFormPage implements OnInit {
  private supplierService = inject(SupplierService);
  private businessService = inject(BusinessService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  readonly dialCodes = SUPPORTED_DIAL_CODES;

  supplierId: string | null = null;
  name = '';
  companyName = '';
  countryCode = 'BD';
  phoneNational = '';
  email = '';
  address = '';
  notes = '';
  openingBalanceStr = '';
  isActive = true;
  currentPayableMinor = 0;

  touched: Partial<Record<Field, boolean>> = {};
  isSaving = signal(false);

  get isEdit(): boolean {
    return !!this.supplierId;
  }

  get selectedDial(): CountryDialCode {
    return this.dialCodes.find((d) => d.code === this.countryCode) ?? this.dialCodes[0];
  }

  get currency(): string {
    return this.businessService.currentBusiness()?.currencySymbol ?? '৳';
  }

  constructor() {
    addIcons({
      checkmarkOutline,
      trashOutline,
      businessOutline,
      callOutline,
      mailOutline,
      locationOutline,
      cardOutline,
      documentTextOutline,
      informationCircleOutline,
      arrowBackOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (business) {
      const defaultDial = this.dialCodes.find((d) => d.code === business.phoneCountryCode);
      if (defaultDial) this.countryCode = defaultDial.code;
    }

    this.supplierId = this.route.snapshot.paramMap.get('id');
    if (this.supplierId && business) {
      if (!this.supplierService.getById(this.supplierId)) {
        await this.supplierService.loadSuppliers(business.id);
      }
      const s = this.supplierService.getById(this.supplierId);
      if (!s) {
        await this.toast('Supplier not found.', 'danger');
        this.router.navigate(['/suppliers']);
        return;
      }
      this.name = s.name;
      this.companyName = s.companyName ?? '';
      this.countryCode = s.phoneCountryCode ?? this.countryCode;
      this.phoneNational = s.phoneNational ?? '';
      this.email = s.email ?? '';
      this.address = s.address ?? '';
      this.notes = s.notes ?? '';
      this.isActive = s.isActive;
      this.openingBalanceStr = MathEngine.minorToDecimalString(s.openingBalanceMinor);
      this.currentPayableMinor = s.payableBalanceMinor;
    }
  }

  onPhoneInput(value: string | null | undefined): void {
    this.phoneNational = (value ?? '').replace(/\D/g, '').replace(/^0+/, '').slice(0, this.selectedDial.maxDigits);
  }

  touch(f: Field): void {
    this.touched[f] = true;
  }

  error(f: Field): string {
    switch (f) {
      case 'name':
        if (!this.name.trim()) return 'Supplier name is required.';
        if (this.name.trim().length < 2) return 'Name must be at least 2 characters.';
        return '';
      case 'phone':
        if (!this.phoneNational) return '';
        if (!this.selectedDial.pattern.test(this.phoneNational)) {
          return `Enter a valid number, e.g. ${this.selectedDial.example}`;
        }
        return '';
      case 'email':
        if (!this.email.trim()) return '';
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(this.email.trim()) ? '' : 'Enter a valid email address.';
      case 'openingBalance': {
        if (!this.openingBalanceStr) return '';
        const v = Number(this.openingBalanceStr);
        if (isNaN(v) || v < 0) return 'Opening balance must be 0 or more.';
        if (!/^\d+(\.\d{1,2})?$/.test(String(this.openingBalanceStr))) return 'Use at most 2 decimal places.';
        return '';
      }
    }
  }

  show(f: Field): boolean {
    return !!this.touched[f] && !!this.error(f);
  }

  private isValid(): boolean {
    (['name', 'phone', 'email', 'openingBalance'] as Field[]).forEach((f) => (this.touched[f] = true));
    return (['name', 'phone', 'email', 'openingBalance'] as Field[]).every((f) => !this.error(f));
  }

  async save(): Promise<void> {
    if (!this.isValid()) {
      await this.toast('Please fix the highlighted fields.', 'warning');
      return;
    }
    const business = this.businessService.currentBusiness();
    if (!business) return;

    const phone = this.phoneNational ? `${this.selectedDial.dialCode}${this.phoneNational}` : undefined;
    const base = {
      name: this.name,
      companyName: this.companyName,
      phone,
      phoneCountryCode: this.phoneNational ? this.countryCode : undefined,
      phoneNational: this.phoneNational || undefined,
      email: this.email,
      address: this.address,
      notes: this.notes,
      isActive: this.isActive
    };

    this.isSaving.set(true);
    try {
      if (this.supplierId) {
        await this.supplierService.updateSupplier(business.id, this.supplierId, base);
        await this.toast('Supplier updated successfully.', 'success');
      } else {
        await this.supplierService.createSupplier(business.id, {
          ...base,
          openingBalanceMinor: MathEngine.decimalToMinor(this.openingBalanceStr || '0')
        });
        await this.toast('Supplier created successfully.', 'success');
      }
      this.router.navigate(['/suppliers']);
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Failed to save supplier.', 'danger');
    } finally {
      this.isSaving.set(false);
    }
  }

  async confirmDelete(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business || !this.supplierId) return;
    const alert = await this.alertCtrl.create({
      header: 'Delete Supplier',
      message: `Delete "${this.name}"? Previous purchase history is preserved in the ledger.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete Supplier',
          role: 'destructive',
          handler: async () => {
            try {
              await this.supplierService.deleteSupplier(business.id, this.supplierId!);
              await this.toast('Supplier deleted.', 'medium');
              this.router.navigate(['/suppliers']);
            } catch (err) {
              await this.toast(err instanceof Error ? err.message : 'Failed to delete supplier.', 'danger');
            }
          }
        }
      ]
    });
    await alert.present();
  }

  formatMinor(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }

  private async toast(message: string, color: string): Promise<void> {
    const t = await this.toastCtrl.create({ message, color, duration: 2500 });
    await t.present();
  }
}
