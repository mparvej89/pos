import { Component, inject } from '@angular/core';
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
  checkmarkCircleOutline
} from 'ionicons/icons';
import { BusinessService } from '../../../../core/services/business.service';
import { BusinessType, SUPPORTED_CURRENCIES } from '../../../../core/models/business.model';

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
export class BusinessSetupPage {
  private businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);

  currentStep: 'general' | 'financial' | 'defaults' = 'general';
  readonly currencies = SUPPORTED_CURRENCIES;

  // Step 1: General Info
  businessName = '';
  businessType: BusinessType = 'RETAIL';
  phone = '';
  email = '';
  street = '';
  city = '';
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
      checkmarkCircleOutline
    });
  }

  nextStep(): void {
    if (this.currentStep === 'general') {
      if (!this.businessName.trim()) {
        this.showToast('Please enter your business or shop name', 'warning');
        return;
      }
      if (!this.phone.trim()) {
        this.showToast('Please enter your contact phone number', 'warning');
        return;
      }
      this.currentStep = 'financial';
    } else if (this.currentStep === 'financial') {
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
    if (!this.businessName.trim()) {
      this.currentStep = 'general';
      this.showToast('Business name is required', 'warning');
      return;
    }

    this.isSubmitting = true;
    try {
      const created = await this.businessService.createBusiness({
        name: this.businessName,
        businessType: this.businessType,
        phone: this.phone,
        email: this.email,
        currencyCode: this.currencyCode,
        taxRatePercent: Number(this.taxRatePercent) || 0,
        taxRegistrationNumber: this.taxRegistrationNumber,
        invoicePrefix: this.invoicePrefix,
        street: this.street,
        city: this.city,
        country: this.country,
        branchName: this.branchName,
        warehouseName: this.warehouseName
      });

      await this.showToast(`Congratulations! "${created.name}" is ready!`, 'success');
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
