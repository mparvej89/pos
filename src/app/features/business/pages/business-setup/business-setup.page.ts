import { Component, inject, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonCard,
  IonCardHeader,
  IonCardTitle,
  IonCardSubtitle,
  IonCardContent,
  IonGrid,
  IonRow,
  IonCol,
  IonItem,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonButton,
  IonIcon,
  IonText,
  IonNote,
  IonSegment,
  IonSegmentButton,
  IonLabel,
  IonSpinner,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  businessOutline,
  cashOutline,
  storefrontOutline,
  arrowForwardOutline,
  arrowBackOutline,
  checkmarkCircleOutline,
  callOutline,
  mailOutline,
  locationOutline,
  receiptOutline
} from 'ionicons/icons';
import { BusinessService } from '../../../../core/services/business.service';
import {
  BusinessType,
  CountryDialCode,
  SUPPORTED_CURRENCIES,
  SUPPORTED_DIAL_CODES
} from '../../../../core/models/business.model';

@Component({
  selector: 'app-business-setup',
  templateUrl: './business-setup.page.html',
  styleUrls: ['./business-setup.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonGrid,
    IonRow,
    IonCol,
    IonItem,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonButton,
    IonIcon,
    IonText,
    IonNote,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonSpinner
  ]
})
export class BusinessSetupPage implements OnInit {
  private businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

  existingBusinessId: string | null = null;
  isEdit = false;
  currentStep: 'general' | 'financial' | 'defaults' = 'general';
  readonly currencies = SUPPORTED_CURRENCIES;
  readonly dialCodes = SUPPORTED_DIAL_CODES;

  // Step 1: General Info
  businessName = '';
  businessType: BusinessType = 'RETAIL';
  selectedCountryCode = 'BD';
  phoneNational = '';
  email = '';
  street = '';
  city = 'Dhaka';
  country = 'Bangladesh';

  // Step 2: Financial & Tax
  currencyCode = 'BDT';
  taxRatePercent = 0;
  taxRegistrationNumber = '';

  // Step 3: Store & Invoicing Defaults
  invoicePrefix = 'INV';
  branchName = 'Main Branch';
  warehouseName = 'Main Warehouse';

  isSubmitting = false;

  // Validation State Tracking
  touched: { [key: string]: boolean } = {};

  readonly businessTypes: { value: BusinessType; label: string }[] = [
    { value: 'RETAIL', label: 'Retail Store / Shop' },
    { value: 'WHOLESALE', label: 'Wholesale Business' },
    { value: 'GROCERY', label: 'Grocery / Supermarket' },
    { value: 'ELECTRONICS', label: 'Electronics & Gadgets' },
    { value: 'GARMENTS', label: 'Clothing & Garments' },
    { value: 'PHARMACY', label: 'Pharmacy & Healthcare' },
    { value: 'COSMETICS', label: 'Cosmetics & Beauty' },
    { value: 'HARDWARE', label: 'Hardware & Tools' },
    { value: 'FURNITURE', label: 'Furniture & Decor' },
    { value: 'DISTRIBUTOR', label: 'Product Distributor' },
    { value: 'BUILDING_MATERIALS', label: 'Building Materials' },
    { value: 'GENERAL', label: 'General Product Trading' }
  ];

  constructor() {
    addIcons({
      businessOutline,
      cashOutline,
      storefrontOutline,
      arrowForwardOutline,
      arrowBackOutline,
      checkmarkCircleOutline,
      callOutline,
      mailOutline,
      locationOutline,
      receiptOutline
    });
  }

  async ngOnInit(): Promise<void> {
    const business = await this.businessService.getOrLoadCurrentBusiness();
    if (business) {
      this.existingBusinessId = business.id;
      this.isEdit = true;
      this.populateFromBusiness(business);
    }
  }

  private populateFromBusiness(b: any): void {
    this.businessName = b.name || '';
    this.businessType = b.businessType || 'RETAIL';
    this.email = b.email || '';
    if (b.phoneNational) {
      this.phoneNational = b.phoneNational;
    } else if (b.phone) {
      // Fallback: extract digits from full phone
      const matched = this.dialCodes.find(d => b.phone.startsWith(d.dialCode));
      if (matched) {
        this.selectedCountryCode = matched.code;
        this.phoneNational = b.phone.replace(matched.dialCode, '');
      } else {
        this.phoneNational = b.phone;
      }
    }
    if (b.phoneCountryCode) {
      const match = this.dialCodes.find(d => d.dialCode === b.phoneCountryCode);
      if (match) this.selectedCountryCode = match.code;
    }
    if (b.address) {
      this.street = b.address.street || '';
      this.city = b.address.city || 'Dhaka';
      this.country = b.address.country || 'Bangladesh';
    }
    this.currencyCode = b.currencyCode || 'BDT';
    this.taxRatePercent = b.taxRatePercentScaled !== undefined ? b.taxRatePercentScaled / 10000 : 0;
    this.taxRegistrationNumber = b.taxRegistrationNumber || '';
    this.invoicePrefix = b.invoicePrefix || 'INV';
    this.branchName = b.defaultBranchName || 'Main Branch';
    this.warehouseName = b.defaultWarehouseName || 'Main Warehouse';
  }

  get selectedCountry(): CountryDialCode {
    return (
      this.dialCodes.find((c) => c.code === this.selectedCountryCode) || this.dialCodes[0]
    );
  }

  onCountryCodeChange(): void {
    const matched = this.selectedCountry;
    if (matched.code === 'BD') {
      this.country = 'Bangladesh';
      this.city = this.city || 'Dhaka';
      this.currencyCode = 'BDT';
    } else if (matched.code === 'IN') {
      this.country = 'India';
      this.currencyCode = 'INR';
    } else if (matched.code === 'US') {
      this.country = 'United States';
      this.currencyCode = 'USD';
    } else if (matched.code === 'GB') {
      this.country = 'United Kingdom';
      this.currencyCode = 'GBP';
    } else if (matched.code === 'SA') {
      this.country = 'Saudi Arabia';
      this.currencyCode = 'SAR';
    } else if (matched.code === 'AE') {
      this.country = 'UAE';
      this.currencyCode = 'AED';
    }
  }

  onPhoneInput(event: CustomEvent): void {
    const raw = (event.detail?.value || '') as string;
    // Keep only numeric digits
    let digits = raw.replace(/\D/g, '');

    // For Bangladesh numbers, if user types leading '0', strip it since country code +880 already includes it
    if (this.selectedCountryCode === 'BD' && digits.startsWith('0')) {
      digits = digits.substring(1);
    }

    // Limit to max digits for selected country
    if (digits.length > this.selectedCountry.maxDigits) {
      digits = digits.substring(0, this.selectedCountry.maxDigits);
    }

    this.phoneNational = digits;
  }

  markTouched(field: string): void {
    this.touched[field] = true;
  }

  isInvalid(field: string): boolean {
    return !!this.touched[field] && !!this.getErrorMessage(field);
  }

  getErrorMessage(field: string): string {
    switch (field) {
      case 'businessName':
        if (!this.businessName.trim()) {
          return 'Store name is required';
        }
        if (this.businessName.trim().length < 3) {
          return 'Store name must be at least 3 characters';
        }
        if (this.businessName.trim().length > 100) {
          return 'Store name cannot exceed 100 characters';
        }
        return '';

      case 'businessType':
        if (!this.businessType) {
          return 'Please select a business category';
        }
        return '';

      case 'phoneNational':
        if (!this.phoneNational.trim()) {
          return 'Phone number is required';
        }
        if (!/^\d+$/.test(this.phoneNational)) {
          return 'Phone number must contain digits only';
        }
        if (this.phoneNational.length < this.selectedCountry.minDigits) {
          return `Phone number must be at least ${this.selectedCountry.minDigits} digits (e.g. ${this.selectedCountry.example})`;
        }
        if (this.phoneNational.length > this.selectedCountry.maxDigits) {
          return `Phone number cannot exceed ${this.selectedCountry.maxDigits} digits`;
        }
        if (!this.selectedCountry.pattern.test(this.phoneNational)) {
          return `Invalid format for ${this.selectedCountry.name}. Example: ${this.selectedCountry.example}`;
        }
        return '';

      case 'email':
        if (this.email.trim()) {
          const emailPattern = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
          if (!emailPattern.test(this.email.trim())) {
            return 'Please enter a valid email address (e.g. name@domain.com)';
          }
        }
        return '';

      case 'street':
        if (!this.street.trim()) {
          return 'Street / market address is required';
        }
        if (this.street.trim().length < 3) {
          return 'Address must be at least 3 characters';
        }
        return '';

      case 'city':
        if (!this.city.trim()) {
          return 'City / district is required';
        }
        if (this.city.trim().length < 2) {
          return 'City must be at least 2 characters';
        }
        return '';

      case 'country':
        if (!this.country.trim()) {
          return 'Country is required';
        }
        return '';

      case 'taxRatePercent':
        if (this.taxRatePercent !== null && this.taxRatePercent !== undefined) {
          const val = Number(this.taxRatePercent);
          if (isNaN(val) || val < 0 || val > 100) {
            return 'Tax rate must be between 0% and 100%';
          }
        }
        return '';

      case 'invoicePrefix':
        if (!this.invoicePrefix.trim()) {
          return 'Invoice prefix is required';
        }
        if (!/^[a-zA-Z0-9]{2,8}$/.test(this.invoicePrefix.trim())) {
          return 'Prefix must be 2 to 8 alphanumeric characters (e.g. INV)';
        }
        return '';

      case 'branchName':
        if (!this.branchName.trim()) {
          return 'Branch name is required';
        }
        if (this.branchName.trim().length < 2) {
          return 'Branch name must be at least 2 characters';
        }
        return '';

      case 'warehouseName':
        if (!this.warehouseName.trim()) {
          return 'Warehouse name is required';
        }
        if (this.warehouseName.trim().length < 2) {
          return 'Warehouse name must be at least 2 characters';
        }
        return '';

      default:
        return '';
    }
  }

  isStep1Valid(): boolean {
    return (
      !this.getErrorMessage('businessName') &&
      !this.getErrorMessage('businessType') &&
      !this.getErrorMessage('phoneNational') &&
      !this.getErrorMessage('email') &&
      !this.getErrorMessage('street') &&
      !this.getErrorMessage('city') &&
      !this.getErrorMessage('country')
    );
  }

  isStep2Valid(): boolean {
    return !this.getErrorMessage('taxRatePercent');
  }

  isStep3Valid(): boolean {
    return (
      !this.getErrorMessage('invoicePrefix') &&
      !this.getErrorMessage('branchName') &&
      !this.getErrorMessage('warehouseName')
    );
  }

  nextStep(): void {
    if (this.currentStep === 'general') {
      // Mark all Step 1 fields as touched
      ['businessName', 'businessType', 'phoneNational', 'email', 'street', 'city', 'country'].forEach(
        (f) => (this.touched[f] = true)
      );

      if (!this.isStep1Valid()) {
        this.showToast('Please correct the highlighted errors before proceeding', 'warning');
        return;
      }
      this.currentStep = 'financial';
    } else if (this.currentStep === 'financial') {
      ['taxRatePercent'].forEach((f) => (this.touched[f] = true));
      if (!this.isStep2Valid()) {
        this.showToast('Please enter a valid tax rate', 'warning');
        return;
      }
      this.currentStep = 'defaults';
    }
  }

  prevStep(): void {
    if (this.currentStep === 'defaults') {
      this.currentStep = 'financial';
    } else if (this.currentStep === 'financial') {
      this.currentStep = 'general';
    }
  }

  async completeSetup(): Promise<void> {
    // Touch all fields across all steps
    [
      'businessName',
      'businessType',
      'phoneNational',
      'email',
      'street',
      'city',
      'country',
      'taxRatePercent',
      'invoicePrefix',
      'branchName',
      'warehouseName'
    ].forEach((f) => (this.touched[f] = true));

    if (!this.isStep1Valid()) {
      this.currentStep = 'general';
      this.showToast('Please fix the errors in General Business Details', 'warning');
      return;
    }

    if (!this.isStep2Valid()) {
      this.currentStep = 'financial';
      this.showToast('Please fix the errors in Currency & Tax Rules', 'warning');
      return;
    }

    if (!this.isStep3Valid()) {
      this.currentStep = 'defaults';
      this.showToast('Please fix the errors in Store Defaults', 'warning');
      return;
    }

    this.isSubmitting = true;
    try {
      const fullPhone = `${this.selectedCountry.dialCode}${this.phoneNational.trim()}`;

      if (this.isEdit && this.existingBusinessId) {
        const updated = await this.businessService.updateBusiness(this.existingBusinessId, {
          name: this.businessName,
          businessType: this.businessType,
          phone: fullPhone,
          phoneCountryCode: this.selectedCountry.dialCode,
          phoneNational: this.phoneNational.trim(),
          email: this.email,
          currencyCode: this.currencyCode,
          taxRatePercent: Number(this.taxRatePercent) || 0,
          taxRegistrationNumber: this.taxRegistrationNumber,
          invoicePrefix: this.invoicePrefix.toUpperCase(),
          street: this.street,
          city: this.city,
          country: this.country,
          branchName: this.branchName,
          warehouseName: this.warehouseName
        });
        await this.showToast(`Store profile "${updated.name}" updated successfully!`, 'success');
      } else {
        const created = await this.businessService.createBusiness({
          name: this.businessName,
          businessType: this.businessType,
          phone: fullPhone,
          phoneCountryCode: this.selectedCountry.dialCode,
          phoneNational: this.phoneNational.trim(),
          email: this.email,
          currencyCode: this.currencyCode,
          taxRatePercent: Number(this.taxRatePercent) || 0,
          taxRegistrationNumber: this.taxRegistrationNumber,
          invoicePrefix: this.invoicePrefix.toUpperCase(),
          street: this.street,
          city: this.city,
          country: this.country,
          branchName: this.branchName,
          warehouseName: this.warehouseName
        });
        await this.showToast(`Congratulations! "${created.name}" is ready!`, 'success');
      }
      this.router.navigate(['/dashboard']);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save business settings';
      await this.showToast(msg, 'danger');
    } finally {
      this.isSubmitting = false;
    }
  }

  private async showToast(message: string, color: 'success' | 'danger' | 'warning'): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 3000,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}
