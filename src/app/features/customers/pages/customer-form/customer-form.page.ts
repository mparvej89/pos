import { Component, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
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
  IonList,
  IonItem,
  IonInput,
  IonTextarea,
  IonSelect,
  IonSelectOption,
  IonToggle,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardContent,
  IonNote,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  checkmarkOutline,
  trashOutline,
  personOutline,
  businessOutline,
  callOutline,
  mailOutline,
  locationOutline,
  walletOutline,
  chevronBackOutline
} from 'ionicons/icons';
import { CustomerService } from '../../../../core/services/customer.service';
import { BusinessService } from '../../../../core/services/business.service';
import { SUPPORTED_DIAL_CODES, CountryDialCode } from '../../../../core/models/business.model';
import { MathEngine } from '../../../../core/utils/math-engine';

type Field = 'name' | 'phone' | 'email' | 'openingReceivable';

@Component({
  selector: 'app-customer-form',
  templateUrl: './customer-form.page.html',
  styleUrls: ['./customer-form.page.scss'],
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
    IonSelect,
    IonSelectOption,
    IonToggle
  ]
})
export class CustomerFormPage implements OnInit {
  private customerService = inject(CustomerService);
  private businessService = inject(BusinessService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  readonly dialCodes = SUPPORTED_DIAL_CODES;

  customerId: string | null = null;
  name = '';
  companyName = '';
  countryCode = 'BD';
  phoneNational = '';
  email = '';
  address = '';
  notes = '';
  openingReceivableStr = '';
  isActive = true;
  isWalkIn = false;
  currentReceivableMinor = 0;

  touched: Partial<Record<Field, boolean>> = {};
  isSaving = signal(false);

  get isEdit(): boolean {
    return !!this.customerId;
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
      personOutline,
      businessOutline,
      callOutline,
      mailOutline,
      locationOutline,
      walletOutline,
      chevronBackOutline
    });
  }

  goCustomers(): void {
    this.router.navigate(['/customers']);
  }

  async ngOnInit(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (business) {
      const defaultDial = this.dialCodes.find((d) => d.code === business.phoneCountryCode);
      if (defaultDial) this.countryCode = defaultDial.code;
    }

    this.customerId = this.route.snapshot.paramMap.get('id');
    if (this.customerId && business) {
      if (!this.customerService.getById(this.customerId)) {
        await this.customerService.loadCustomers(business.id);
      }
      const c = this.customerService.getById(this.customerId);
      if (!c) {
        await this.toast('Customer not found.', 'danger');
        this.router.navigate(['/customers']);
        return;
      }
      this.name = c.name;
      this.companyName = c.companyName ?? '';
      this.countryCode = c.phoneCountryCode ?? this.countryCode;
      this.phoneNational = c.phoneNational ?? '';
      this.email = c.email ?? '';
      this.address = c.address ?? '';
      this.notes = c.notes ?? '';
      this.isActive = c.isActive;
      this.isWalkIn = c.isWalkIn ?? false;
      this.openingReceivableStr = MathEngine.minorToDecimalString(c.openingReceivableMinor);
      this.currentReceivableMinor = c.receivableBalanceMinor;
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
        if (!this.name.trim()) return 'Customer name is required.';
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
      case 'openingReceivable': {
        if (!this.openingReceivableStr) return '';
        const v = Number(this.openingReceivableStr);
        if (isNaN(v) || v < 0) return 'Opening balance must be 0 or more.';
        if (!/^\d+(\.\d{1,2})?$/.test(String(this.openingReceivableStr))) return 'Use at most 2 decimal places.';
        return '';
      }
    }
  }

  show(f: Field): boolean {
    return !!this.touched[f] && !!this.error(f);
  }

  private isValid(): boolean {
    (['name', 'phone', 'email', 'openingReceivable'] as Field[]).forEach((f) => (this.touched[f] = true));
    return (['name', 'phone', 'email', 'openingReceivable'] as Field[]).every((f) => !this.error(f));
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
      if (this.customerId) {
        await this.customerService.updateCustomer(business.id, this.customerId, base);
        await this.toast('Customer updated.', 'success');
      } else {
        await this.customerService.createCustomer(business.id, {
          ...base,
          openingReceivableMinor: MathEngine.decimalToMinor(this.openingReceivableStr || '0')
        });
        await this.toast('Customer created.', 'success');
      }
      this.router.navigate(['/customers']);
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Failed to save customer.', 'danger');
    } finally {
      this.isSaving.set(false);
    }
  }

  async confirmDelete(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business || !this.customerId) return;
    const alert = await this.alertCtrl.create({
      header: 'Delete Customer',
      message: `Delete "${this.name}"? Sales history is kept.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: async () => {
            try {
              await this.customerService.deleteCustomer(business.id, this.customerId!);
              await this.toast('Customer deleted.', 'medium');
              this.router.navigate(['/customers']);
            } catch (err) {
              await this.toast(err instanceof Error ? err.message : 'Failed to delete customer.', 'danger');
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
