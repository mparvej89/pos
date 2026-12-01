import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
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
  IonGrid,
  IonRow,
  IonCol,
  IonCard,
  IonCardContent,
  IonBadge,
  IonItem,
  IonLabel,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonModal,
  IonPopover,
  IonSegment,
  IonSegmentButton,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  cartOutline,
  searchOutline,
  addOutline,
  removeOutline,
  trashOutline,
  checkmarkCircleOutline,
  checkmarkCircle,
  closeOutline,
  personOutline,
  receiptOutline,
  walletOutline,
  cardOutline,
  phonePortraitOutline,
  cashOutline,
  printOutline,
  personAddOutline,
  chevronDownOutline,
  chevronBackOutline,
  chevronForwardOutline,
  arrowBackOutline,
  gridOutline,
  cloudUploadOutline
} from 'ionicons/icons';
import { ProductService } from '../../../../core/services/product.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { SalesService } from '../../../../core/services/sales.service';
import { BusinessService } from '../../../../core/services/business.service';
import { Product } from '../../../../core/models/product.model';
import { Customer } from '../../../../core/models/customer.model';
import { SUPPORTED_DIAL_CODES, CountryDialCode } from '../../../../core/models/business.model';
import { SaleLine, PaymentMethod, SalePayment } from '../../../../core/models/sale.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { buildSaleLine, computeSaleTotals } from '../../../../core/utils/sales-calc';

interface PosCartItem {
  lineId: string;
  product: Product;
  unitId: string;
  unitShortCode: string;
  isBaseUnit: boolean;
  conversionNumerator: number;
  conversionDenominator: number;
  baseUnitShortCode: string;
  qty: number;
  unitPriceMinor: number;
  priceInputStr: string;
  discountMinor: number;
}

@Component({
  selector: 'app-pos',
  templateUrl: './pos.page.html',
  styleUrls: ['./pos.page.scss'],
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonButtons,
    IonIcon,
    IonSearchbar,
    IonGrid,
    IonRow,
    IonCol,
    IonCard,
    IonCardContent,
    IonBadge,
    IonItem,
    IonLabel,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonModal,
    IonPopover,
    IonSegment,
    IonSegmentButton
  ]
})
export class PosPage implements OnInit {
  private productService = inject(ProductService);
  private customerService = inject(CustomerService);
  readonly salesService = inject(SalesService);
  private businessService = inject(BusinessService);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  searchTerm = signal('');
  selectedCategory = signal<string>('ALL');

  cart = signal<PosCartItem[]>([]);
  mobileTab = signal<'catalog' | 'cart'>('catalog');
  readonly cartItemCount = computed(() =>
    Math.round(this.cart().reduce((sum, item) => sum + item.qty, 0) * 10000) / 10000
  );
  selectedCustomerId = signal<string>('');
  invoiceDiscountStr = signal('');
  isCheckoutOpen = false;
  isProcessing = signal(false);

  // Searchable customer dropdown state
  customerSearchTerm = signal('');
  isCustomerSearchOpen = signal(false);
  customerSearchEvent: MouseEvent | undefined = undefined;

  // Quick Add Customer modal state
  isAddCustomerOpen = signal(false);
  newCustomerName = signal('');
  newCustomerCompany = signal('');
  newCustomerPhoneCode = signal('BD');
  newCustomerPhoneNational = signal('');
  newCustomerAddress = signal('');
  isSavingCustomer = signal(false);
  readonly dialCodes = SUPPORTED_DIAL_CODES;

  // Payment modal state
  selectedPaymentMethod: PaymentMethod = 'CASH';
  paidAmountStr = signal('');
  transactionRef = '';
  paymentNotes = '';

  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '৳');
  readonly gstRatePercent = computed(() => {
    const scaled = this.businessService.currentBusiness()?.taxRatePercentScaled ?? 0;
    return Math.round((scaled / 10000) * 100) / 100;
  });
  readonly categories = computed(() => this.productService.categories().filter((c) => !c.isDeleted && c.isActive));
  readonly customers = computed(() => this.customerService.customers().filter((c) => !c.isDeleted && c.isActive));

  readonly filteredCustomers = computed(() => {
    const term = this.customerSearchTerm().trim().toLowerCase();
    const all = this.customers();
    if (!term) return all;
    return all.filter((c) => {
      const matchName = c.name.toLowerCase().includes(term);
      const matchPhone = c.phone ? c.phone.toLowerCase().includes(term) : false;
      const matchNational = c.phoneNational ? c.phoneNational.toLowerCase().includes(term) : false;
      const matchCompany = c.companyName ? c.companyName.toLowerCase().includes(term) : false;
      return matchName || matchPhone || matchNational || matchCompany;
    });
  });

  readonly activeCustomer = computed(() => {
    return this.customers().find((c) => c.id === this.selectedCustomerId()) ?? this.customerService.getWalkInCustomer();
  });

  readonly availableProducts = computed(() => {
    const term = this.searchTerm().toLowerCase();
    const cat = this.selectedCategory();
    return this.productService
      .products()
      .filter((p) => !p.isDeleted && !p.isArchived && p.isActive)
      .filter((p) => cat === 'ALL' || p.categoryId === cat)
      .filter((p) => !term || p.name.toLowerCase().includes(term) || p.sku.toLowerCase().includes(term) || (p.barcode && p.barcode.includes(term)));
  });

  readonly cartLines = computed<SaleLine[]>(() => {
    return this.cart().map((item) => {
      const qScaled = MathEngine.decimalToQuantityScaled(item.qty);
      return buildSaleLine({
        lineId: item.lineId,
        productId: item.product.id,
        productName: item.product.name,
        sku: item.product.sku,
        unitId: item.unitId,
        unitShortCode: item.unitShortCode,
        isBaseUnit: item.isBaseUnit,
        conversionNumerator: item.conversionNumerator,
        conversionDenominator: item.conversionDenominator,
        baseUnitShortCode: item.baseUnitShortCode,
        quantityScaled: qScaled,
        unitPriceMinor: item.unitPriceMinor,
        discountMinor: item.discountMinor,
        costMicros: item.product.movingAverageCostMicros
      });
    });
  });

  readonly totals = computed(() => {
    const business = this.businessService.currentBusiness();
    const taxPercent = business?.taxRatePercentScaled ?? 0;
    const invDiscountMinor = MathEngine.decimalToMinor(this.invoiceDiscountStr() || '0');
    const dummyPayment: SalePayment[] = [];
    return computeSaleTotals(this.cartLines(), invDiscountMinor, taxPercent, dummyPayment);
  });

  readonly checkoutTotals = computed(() => {
    const totalMinor = this.totals().totalMinor;
    const paidMinor = MathEngine.decimalToMinor(this.paidAmountStr() || '0');
    let changeMinor = 0;
    let dueMinor = 0;
    if (paidMinor >= totalMinor) {
      changeMinor = paidMinor - totalMinor;
    } else {
      dueMinor = totalMinor - paidMinor;
    }
    return { paidMinor, changeMinor, dueMinor };
  });

  constructor() {
    addIcons({
      cartOutline,
      searchOutline,
      addOutline,
      removeOutline,
      trashOutline,
      checkmarkCircleOutline,
      checkmarkCircle,
      closeOutline,
      personOutline,
      personAddOutline,
      chevronDownOutline,
      receiptOutline,
      walletOutline,
      cardOutline,
      phonePortraitOutline,
      cashOutline,
      printOutline,
      chevronBackOutline,
      chevronForwardOutline,
      arrowBackOutline,
      gridOutline,
      cloudUploadOutline
    });
  }

  goDashboard(): void {
    this.router.navigate(['/dashboard']);
  }

  async ngOnInit(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (business) {
      this.salesService.loadOutbox(business.id);
      this.salesService.syncPendingOutbox(business.id).catch(() => {});
      await Promise.all([
        this.productService.loadProducts(business.id),
        this.productService.loadCategories(business.id),
        this.customerService.loadCustomers(business.id)
      ]);
      const walkIn = this.customerService.getWalkInCustomer();
      if (walkIn) {
        this.selectedCustomerId.set(walkIn.id);
      }
    }
  }

  // ------------------------------------------------------------- Cart actions
  addToCart(product: Product): void {
    if (product.currentStockScaled <= 0) {
      this.toast(`"${product.name}" is out of stock!`, 'warning');
      return;
    }

    const currentCart = this.cart();
    const existingIndex = currentCart.findIndex((item) => item.product.id === product.id && item.unitId === product.baseUnitId);

    if (existingIndex > -1) {
      const existing = currentCart[existingIndex];
      const newQty = existing.qty + 1;
      const requiredScaled = MathEngine.decimalToQuantityScaled(newQty);
      if (requiredScaled > product.currentStockScaled) {
        this.toast(`Only ${MathEngine.scaledToQuantityString(product.currentStockScaled)} available in stock.`, 'warning');
        return;
      }
      this.cart.update((c) => c.map((it, idx) => (idx === existingIndex ? { ...it, qty: newQty } : it)));
    } else {
      const newItem: PosCartItem = {
        lineId: `line_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        product,
        unitId: product.baseUnitId,
        unitShortCode: product.baseUnitName || 'pcs',
        isBaseUnit: true,
        conversionNumerator: 1,
        conversionDenominator: 1,
        baseUnitShortCode: product.baseUnitName || 'pcs',
        qty: 1,
        unitPriceMinor: product.retailPriceMinor,
        priceInputStr: MathEngine.minorToDecimalString(product.retailPriceMinor),
        discountMinor: 0
      };
      this.cart.update((c) => [...c, newItem]);
    }
  }

  incrementQty(index: number): void {
    const item = this.cart()[index];
    if (!item) return;
    const newQty = Math.round((item.qty + 1) * 10000) / 10000;
    const requiredBaseScaled = MathEngine.convertToBaseQuantityScaled(
      MathEngine.decimalToQuantityScaled(newQty),
      item.conversionNumerator,
      item.conversionDenominator
    );
    if (requiredBaseScaled > item.product.currentStockScaled) {
      this.toast(`Cannot exceed available stock (${MathEngine.scaledToQuantityString(item.product.currentStockScaled)}).`, 'warning');
      return;
    }
    this.cart.update((c) => c.map((it, idx) => (idx === index ? { ...it, qty: newQty } : it)));
  }

  decrementQty(index: number): void {
    const item = this.cart()[index];
    if (!item) return;
    if (item.qty <= 1) {
      this.removeFromCart(index);
      return;
    }
    const newQty = Math.round((item.qty - 1) * 10000) / 10000;
    this.cart.update((c) => c.map((it, idx) => (idx === index ? { ...it, qty: newQty } : it)));
  }

  selectInput(event: FocusEvent): void {
    const input = event.target as HTMLInputElement | null;
    if (input) {
      input.select();
    }
  }

  onPriceInput(index: number, event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const item = this.cart()[index];
    if (!input || !item) return;

    const raw = input.value;
    const trimmed = raw.trim();
    if (trimmed === '') {
      // Allow clearing while typing; validated on blur
      this.cart.update((c) => c.map((it, idx) => (idx === index ? { ...it, priceInputStr: '' } : it)));
      return;
    }

    const parsed = parseFloat(trimmed);
    if (isNaN(parsed) || parsed < 0) {
      return;
    }

    const newUnitPriceMinor = MathEngine.decimalToMinor(parsed);
    this.cart.update((c) =>
      c.map((it, idx) =>
        idx === index
          ? { ...it, unitPriceMinor: newUnitPriceMinor, priceInputStr: raw }
          : it
      )
    );
  }

  onPriceBlur(index: number, event: FocusEvent): void {
    const input = event.target as HTMLInputElement | null;
    const item = this.cart()[index];
    if (!input || !item) return;

    const parsed = parseFloat(input.value.trim());
    const finalMinor = isNaN(parsed) || parsed < 0 ? item.unitPriceMinor : MathEngine.decimalToMinor(parsed);
    const formatted = MathEngine.minorToDecimalString(finalMinor);
    input.value = formatted;
    this.cart.update((c) =>
      c.map((it, idx) =>
        idx === index
          ? { ...it, unitPriceMinor: finalMinor, priceInputStr: formatted }
          : it
      )
    );
  }

  onQtyInput(index: number, event: Event): void {
    const input = event.target as HTMLInputElement | null;
    const item = this.cart()[index];
    if (!input || !item) return;

    const raw = input.value.trim();
    if (raw === '') {
      // Allow user to clear input while typing; validated on blur
      return;
    }

    const parsed = parseFloat(raw);
    if (isNaN(parsed) || parsed <= 0) {
      return;
    }

    const normalizedQty = Math.round(parsed * 10000) / 10000;
    const requiredBaseScaled = MathEngine.convertToBaseQuantityScaled(
      MathEngine.decimalToQuantityScaled(normalizedQty),
      item.conversionNumerator,
      item.conversionDenominator
    );

    if (requiredBaseScaled > item.product.currentStockScaled) {
      const maxBaseScaled = item.product.currentStockScaled;
      const maxUnitQty = Math.floor(
        (maxBaseScaled * item.conversionDenominator) / item.conversionNumerator
      ) / 10000;
      const clampedQty = Math.max(0.0001, Math.round(maxUnitQty * 10000) / 10000);
      input.value = String(clampedQty);
      this.cart.update((c) => c.map((it, idx) => (idx === index ? { ...it, qty: clampedQty } : it)));
      this.toast(`Cannot exceed available stock (${MathEngine.scaledToQuantityString(item.product.currentStockScaled)}).`, 'warning');
      return;
    }

    this.cart.update((c) => c.map((it, idx) => (idx === index ? { ...it, qty: normalizedQty } : it)));
  }

  onQtyBlur(index: number, event: FocusEvent): void {
    const input = event.target as HTMLInputElement | null;
    const item = this.cart()[index];
    if (!input || !item) return;

    const parsed = parseFloat(input.value.trim());
    if (isNaN(parsed) || parsed <= 0) {
      // Restore last valid quantity
      input.value = String(item.qty);
    } else {
      input.value = String(item.qty);
    }
  }

  removeFromCart(index: number): void {
    this.cart.update((c) => c.filter((_, idx) => idx !== index));
  }

  clearCart(): void {
    this.cart.set([]);
    this.invoiceDiscountStr.set('');
  }

  // ------------------------------------------------------------- Searchable Customer Dropdown
  openCustomerSearch(event: MouseEvent): void {
    this.customerSearchEvent = event;
    this.customerSearchTerm.set('');
    this.isCustomerSearchOpen.set(true);
  }

  selectCustomerFromSearch(c: Customer): void {
    this.selectedCustomerId.set(c.id);
    this.isCustomerSearchOpen.set(false);
  }

  openAddCustomerModalFromSearch(): void {
    this.isCustomerSearchOpen.set(false);
    this.openAddCustomerModal();
  }

  quickAddFromSearch(query: string): void {
    this.isCustomerSearchOpen.set(false);
    this.openAddCustomerModal();
    const clean = query.trim();
    const isDigits = /^\+?[0-9\s\-]+$/.test(clean);
    if (isDigits) {
      this.newCustomerPhoneNational.set(clean.replace(/[^0-9]/g, ''));
    } else {
      this.newCustomerName.set(clean);
    }
  }

  // ------------------------------------------------------------- Quick Add Customer
  openAddCustomerModal(): void {
    this.newCustomerName.set('');
    this.newCustomerCompany.set('');
    this.newCustomerPhoneNational.set('');
    this.newCustomerAddress.set('');
    const biz = this.businessService.currentBusiness();
    if (biz?.address?.country === 'India' || biz?.currencyCode === 'INR') {
      this.newCustomerPhoneCode.set('IN');
    } else {
      this.newCustomerPhoneCode.set('BD');
    }
    this.isAddCustomerOpen.set(true);
  }

  async saveNewCustomer(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    const name = this.newCustomerName().trim();
    if (!name) {
      await this.toast('Customer name is required.', 'warning');
      return;
    }

    this.isSavingCustomer.set(true);
    try {
      const dial = this.dialCodes.find((d) => d.code === this.newCustomerPhoneCode()) || this.dialCodes[0];
      const natPhone = this.newCustomerPhoneNational().trim();
      const fullPhone = natPhone ? `${dial.dialCode}${natPhone}` : undefined;

      const created = await this.customerService.createCustomer(business.id, {
        name,
        companyName: this.newCustomerCompany().trim() || undefined,
        phone: fullPhone,
        phoneCountryCode: dial.dialCode,
        phoneNational: natPhone || undefined,
        address: this.newCustomerAddress().trim() || undefined,
        openingReceivableMinor: 0,
        isActive: true
      });

      this.selectedCustomerId.set(created.id);
      this.isAddCustomerOpen.set(false);
      await this.toast(`Customer "${created.name}" added and selected.`, 'success');
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Failed to create customer.', 'danger');
    } finally {
      this.isSavingCustomer.set(false);
    }
  }

  // ------------------------------------------------------------- Checkout
  openCheckout(): void {
    if (this.cart().length === 0) {
      this.toast('Cart is empty.', 'warning');
      return;
    }
    this.paidAmountStr.set(MathEngine.minorToDecimalString(this.totals().totalMinor));
    this.selectedPaymentMethod = 'CASH';
    this.transactionRef = '';
    this.paymentNotes = '';
    this.isCheckoutOpen = true;
  }

  setExactAmount(): void {
    this.paidAmountStr.set(MathEngine.minorToDecimalString(this.totals().totalMinor));
    this.selectedPaymentMethod = 'CASH';
  }

  setZeroAmount(): void {
    this.paidAmountStr.set('0.00');
    this.selectedPaymentMethod = 'DUE';
  }

  async processSale(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;

    const customer = this.activeCustomer();
    if (!customer) {
      await this.toast('Select a customer.', 'warning');
      return;
    }

    const checkout = this.checkoutTotals();
    if (checkout.dueMinor > 0 && customer.isWalkIn) {
      await this.toast('Due / credit sales cannot be assigned to Walk-in Customer. Select or create a registered customer.', 'warning');
      return;
    }

    const payments: SalePayment[] = [];
    if (checkout.paidMinor > 0) {
      payments.push({
        paymentId: `pay_${Date.now()}`,
        method: this.selectedPaymentMethod,
        amountMinor: Math.min(checkout.paidMinor, this.totals().totalMinor),
        transactionRef: this.transactionRef.trim() || undefined,
        notes: this.paymentNotes.trim() || undefined,
        paidAt: new Date().toISOString()
      });
    }

    this.isProcessing.set(true);
    const clientSaleId = `sale_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    try {
      const today = new Date().toISOString().substring(0, 10);
      const sale = await this.salesService.confirmSale(business.id, {
        customerId: customer.id,
        customerName: customer.name,
        customerPhone: customer.phone,
        isWalkIn: customer.isWalkIn,
        saleDate: today,
        lines: this.cartLines(),
        invoiceDiscountMinor: MathEngine.decimalToMinor(this.invoiceDiscountStr() || '0'),
        taxPercentScaled: business.taxRatePercentScaled || 0,
        payments,
        branchId: business.defaultBranchId,
        warehouseId: business.defaultWarehouseId,
        clientSaleId,
        terminalId: this.salesService.getTerminalId()
      });

      // Apply immediate local stock deduction for offline responsiveness
      this.productService.applyStockDeductions(sale.lines);
      // Refresh product stock cache in background
      this.productService.loadProducts(business.id).catch(() => {});

      this.isCheckoutOpen = false;
      this.clearCart();

      const toast = await this.toastCtrl.create({
        message: `Invoice ${sale.invoiceNumber} completed successfully!`,
        duration: 5000,
        color: 'success',
        buttons: [
          {
            text: 'View Invoice',
            handler: () => {
              this.router.navigate(['/sales', sale.id]);
            }
          }
        ]
      });
      await toast.present();
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Failed to complete sale.', 'danger');
    } finally {
      this.isProcessing.set(false);
    }
  }

  format(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }

  stockLabel(p: Product): string {
    return MathEngine.scaledToQuantityString(p.currentStockScaled);
  }

  private async toast(message: string, color: string): Promise<void> {
    const t = await this.toastCtrl.create({ message, color, duration: 2500 });
    await t.present();
  }
}
