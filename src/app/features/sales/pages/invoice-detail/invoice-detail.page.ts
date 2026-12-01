import { Component, inject, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonButton,
  IonButtons,
  IonIcon,
  IonProgressBar,
  IonModal,
  IonSegment,
  IonSegmentButton,
  IonLabel,
  IonItem,
  IonInput,
  ToastController,
  AlertController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  printOutline,
  closeCircleOutline,
  chevronBackOutline,
  logoWhatsapp,
  downloadOutline,
  walletOutline,
  cashOutline,
  cardOutline,
  phonePortraitOutline,
  businessOutline,
  checkmarkCircleOutline,
  closeOutline
} from 'ionicons/icons';
import { SalesService } from '../../../../core/services/sales.service';
import { BusinessService } from '../../../../core/services/business.service';
import { ProductService } from '../../../../core/services/product.service';
import { Sale, PaymentMethod } from '../../../../core/models/sale.model';
import { MathEngine } from '../../../../core/utils/math-engine';
import { generateGstInvoicePdf } from '../../../../core/utils/gst-invoice-pdf';

export type ThermalPaperWidth = '80mm' | '58mm';

const THERMAL_WIDTH_KEY = 'ubm_thermal_paper_width';

@Component({
  selector: 'app-invoice-detail',
  templateUrl: './invoice-detail.page.html',
  styleUrls: ['./invoice-detail.page.scss'],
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
    IonProgressBar,
    IonModal,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonItem,
    IonInput
  ]
})
export class InvoiceDetailPage implements OnInit {
  private salesService = inject(SalesService);
  private businessService = inject(BusinessService);
  private productService = inject(ProductService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toastCtrl = inject(ToastController);
  private alertCtrl = inject(AlertController);

  private saleId = '';
  private saleIdSignal = signal('');
  isLoading = signal(true);
  isWorking = signal(false);

  paperWidth = signal<ThermalPaperWidth>(this.loadSavedPaperWidth());

  readonly sale = computed<Sale | undefined>(() =>
    this.salesService.sales().find((s) => s.id === this.saleIdSignal())
  );
  readonly currentBusiness = computed(() => this.businessService.currentBusiness());
  readonly currency = computed(() => this.businessService.currentBusiness()?.currencySymbol ?? '₹');

  readonly canVoid = computed(() => this.sale()?.status === 'CONFIRMED');
  readonly canCollectDue = computed(() => {
    const s = this.sale();
    return Boolean(s && s.status === 'CONFIRMED' && s.dueAmountMinor > 0);
  });

  // Collect Due Payment modal state
  isCollectModalOpen = signal(false);
  collectAmountStr = signal('');
  collectMethod: PaymentMethod = 'CASH';
  collectRef = '';
  collectNotes = '';

  readonly gstBreakdown = computed(() => {
    const s = this.sale();
    if (!s) {
      return {
        taxableMinor: 0,
        gstRatePercent: 0,
        halfRatePercent: 0,
        cgstMinor: 0,
        sgstMinor: 0,
        totalGstMinor: 0
      };
    }
    const taxableMinor = Math.max(0, s.subtotalMinor - s.invoiceDiscountMinor);
    const gstRatePercent = Math.round((s.taxPercentScaled / 10000) * 100) / 100;
    const halfRatePercent = Math.round((gstRatePercent / 2) * 100) / 100;
    const cgstMinor = Math.floor(s.taxMinor / 2);
    const sgstMinor = s.taxMinor - cgstMinor;
    return {
      taxableMinor,
      gstRatePercent,
      halfRatePercent,
      cgstMinor,
      sgstMinor,
      totalGstMinor: s.taxMinor
    };
  });

  readonly totalItemQty = computed(() => {
    const s = this.sale();
    if (!s) return '0';
    const totalScaled = s.lines.reduce((sum, l) => sum + l.quantityScaled, 0);
    return MathEngine.scaledToQuantityString(totalScaled);
  });

  readonly businessAddressLine = computed(() => {
    const addr = this.currentBusiness()?.address;
    if (!addr) return '';
    return [addr.street, addr.city, addr.postalCode, addr.country].filter(Boolean).join(', ');
  });

  readonly paymentSummaryLabel = computed(() => {
    const s = this.sale();
    if (!s || !s.payments || s.payments.length === 0) {
      return s && s.dueAmountMinor > 0 ? 'CREDIT / DUE' : 'CASH';
    }
    return s.payments
      .map((p) => (p.transactionRef ? `${p.method} (${p.transactionRef})` : p.method))
      .join(', ');
  });

  readonly formattedTime = computed(() => {
    const s = this.sale();
    const iso = s?.confirmedAt || s?.createdAt;
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  });

  constructor() {
    addIcons({
      printOutline,
      closeCircleOutline,
      chevronBackOutline,
      logoWhatsapp,
      downloadOutline,
      walletOutline,
      cashOutline,
      cardOutline,
      phonePortraitOutline,
      businessOutline,
      checkmarkCircleOutline,
      closeOutline
    });
  }

  private loadSavedPaperWidth(): ThermalPaperWidth {
    try {
      const saved = localStorage.getItem(THERMAL_WIDTH_KEY);
      if (saved === '58mm' || saved === '80mm') return saved;
    } catch {
      // ignore storage error
    }
    return '80mm';
  }

  setPaperWidth(width: ThermalPaperWidth): void {
    this.paperWidth.set(width);
    try {
      localStorage.setItem(THERMAL_WIDTH_KEY, width);
    } catch {
      // ignore storage error
    }
  }

  goSales(): void {
    this.router.navigate(['/sales']);
  }

  async ngOnInit(): Promise<void> {
    this.saleId = this.route.snapshot.paramMap.get('id') ?? '';
    this.saleIdSignal.set(this.saleId);
    await this.reload();
  }

  private async reload(): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;
    try {
      const s = await this.salesService.getSale(business.id, this.saleId);
      if (!s) {
        await this.toast('Invoice not found.', 'danger');
      }
    } catch {
      await this.toast('Failed to load invoice.', 'danger');
    } finally {
      this.isLoading.set(false);
    }
  }

  format(minor: number): string {
    return MathEngine.minorToDecimalString(minor);
  }

  qty(scaled: number): string {
    return MathEngine.scaledToQuantityString(scaled);
  }

  /**
   * Prints a dedicated thermal-formatted GST invoice using a hidden iframe
   * so Ionic's fixed viewport and navigation chrome never clip or distort
   * 58mm / 80mm thermal receipts.
   */
  printInvoice(): void {
    const s = this.sale();
    if (!s) return;

    const html = this.buildThermalPrintHtml(s);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const win = iframe.contentWindow;
    const cleanup = () => {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1000);
    };

    win.onafterprint = cleanup;
    setTimeout(() => {
      win.focus();
      win.print();
      cleanup();
    }, 200);
  }

  private escapeHtml(value: string | undefined | null): string {
    if (!value) return '';
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private buildThermalPrintHtml(s: Sale): string {
    const biz = this.currentBusiness();
    const width = this.paperWidth();
    const is58 = width === '58mm';
    const fontSize = is58 ? '10px' : '12px';
    const titleSize = is58 ? '13px' : '15px';
    const cur = this.escapeHtml(this.currency());
    const gst = this.gstBreakdown();
    const addr = this.escapeHtml(this.businessAddressLine());
    const timeStr = this.formattedTime();

    const itemRows = s.lines
      .map(
        (line) => `
          <tr>
            <td class="col-item">
              <div class="item-name">${this.escapeHtml(line.productName)}</div>
              ${line.sku ? `<div class="item-sku">${this.escapeHtml(line.sku)}</div>` : ''}
            </td>
            <td class="col-qty">${this.qty(line.quantityScaled)} ${this.escapeHtml(line.unitShortCode)}</td>
            <td class="col-rate">${this.format(line.unitPriceMinor)}</td>
            <td class="col-amt">${this.format(line.lineTotalMinor)}</td>
          </tr>`
      )
      .join('');

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>GST Invoice ${this.escapeHtml(s.invoiceNumber)}</title>
  <style>
    @page {
      size: ${width} auto;
      margin: 0mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: ${width};
      background: #ffffff;
      color: #000000;
      font-family: 'Courier New', Courier, monospace;
      font-size: ${fontSize};
      line-height: 1.35;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .ticket {
      width: ${width};
      padding: ${is58 ? '3mm 2mm' : '4mm 3mm'};
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .tax-badge {
      font-size: ${is58 ? '11px' : '12px'};
      font-weight: 700;
      letter-spacing: 0.06em;
      border-top: 1px dashed #000;
      border-bottom: 1px dashed #000;
      padding: 2px 0;
      margin-bottom: 4px;
    }
    .store-name {
      font-size: ${titleSize};
      font-weight: 800;
      margin: 2px 0;
      text-transform: uppercase;
    }
    .store-meta {
      font-size: ${is58 ? '9px' : '10.5px'};
    }
    .gstin-line {
      font-weight: 700;
      margin-top: 2px;
      font-size: ${is58 ? '10px' : '11px'};
    }
    .sep-solid {
      border-top: 1px solid #000;
      margin: 5px 0;
    }
    .sep-dashed {
      border-top: 1px dashed #000;
      margin: 5px 0;
    }
    .meta-row {
      display: flex;
      justify-content: space-between;
      gap: 4px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 4px 0;
    }
    th {
      border-top: 1px dashed #000;
      border-bottom: 1px dashed #000;
      padding: 3px 1px;
      font-weight: 700;
      text-align: left;
    }
    td {
      padding: 3px 1px;
      vertical-align: top;
    }
    .col-item { width: 42%; word-break: break-word; }
    .col-qty { width: 18%; text-align: center; white-space: nowrap; }
    .col-rate { width: 18%; text-align: right; white-space: nowrap; }
    .col-amt { width: 22%; text-align: right; font-weight: 700; white-space: nowrap; }
    .item-name { font-weight: 700; }
    .item-sku { font-size: ${is58 ? '8.5px' : '9.5px'}; }
    .tot-row {
      display: flex;
      justify-content: space-between;
      padding: 1.5px 0;
    }
    .grand-total {
      font-size: ${is58 ? '12px' : '14px'};
      font-weight: 800;
      padding: 3px 0;
    }
    .gst-box {
      border-top: 1px dashed #000;
      border-bottom: 1px dashed #000;
      padding: 3px 0;
      margin: 4px 0;
    }
    .gst-title {
      font-weight: 700;
      text-align: center;
      margin-bottom: 2px;
      font-size: ${is58 ? '9.5px' : '11px'};
    }
    .void-stamp {
      font-size: ${is58 ? '12px' : '14px'};
      font-weight: 800;
      margin: 4px 0;
    }
    .footer {
      text-align: center;
      margin-top: 6px;
      font-size: ${is58 ? '9px' : '10px'};
    }
  </style>
</head>
<body>
  <div class="ticket">
    <div class="center">
      <div class="tax-badge">TAX INVOICE (GST)</div>
      <div class="store-name">${this.escapeHtml(biz?.name || 'Store')}</div>
      ${addr ? `<div class="store-meta">${addr}</div>` : ''}
      ${biz?.phone ? `<div class="store-meta">Ph: ${this.escapeHtml(biz.phone)}</div>` : ''}
      ${biz?.email ? `<div class="store-meta">${this.escapeHtml(biz.email)}</div>` : ''}
      ${biz?.taxRegistrationNumber ? `<div class="gstin-line">GSTIN: ${this.escapeHtml(biz.taxRegistrationNumber)}</div>` : ''}
    </div>

    <div class="sep-solid"></div>

    <div class="meta-row">
      <span><strong>Inv No:</strong> ${this.escapeHtml(s.invoiceNumber)}</span>
      <span>${this.escapeHtml(s.saleDate)}${timeStr ? ' ' + this.escapeHtml(timeStr) : ''}</span>
    </div>
    <div class="meta-row">
      <span><strong>Customer:</strong> ${this.escapeHtml(s.customerName)}</span>
    </div>
    ${s.customerPhone ? `<div class="meta-row"><span><strong>Phone:</strong> ${this.escapeHtml(s.customerPhone)}</span></div>` : ''}
    <div class="meta-row">
      <span><strong>Pay Mode:</strong> ${this.escapeHtml(this.paymentSummaryLabel())}</span>
    </div>

    <table>
      <thead>
        <tr>
          <th class="col-item">Item</th>
          <th class="col-qty">Qty</th>
          <th class="col-rate">Rate</th>
          <th class="col-amt">Amt</th>
        </tr>
      </thead>
      <tbody>
        ${itemRows}
      </tbody>
    </table>

    <div class="sep-dashed"></div>
    <div class="tot-row">
      <span>Items: ${s.lines.length} | Qty: ${this.totalItemQty()}</span>
      <span>${cur} ${this.format(s.subtotalMinor)}</span>
    </div>

    ${s.invoiceDiscountMinor > 0 ? `
    <div class="tot-row">
      <span>Discount:</span>
      <span>- ${cur} ${this.format(s.invoiceDiscountMinor)}</span>
    </div>` : ''}

    <div class="gst-box">
      <div class="gst-title">GST SUMMARY (${gst.gstRatePercent}%)</div>
      <div class="tot-row">
        <span>Taxable Value:</span>
        <span>${cur} ${this.format(gst.taxableMinor)}</span>
      </div>
      <div class="tot-row">
        <span>CGST @ ${gst.halfRatePercent}%:</span>
        <span>${cur} ${this.format(gst.cgstMinor)}</span>
      </div>
      <div class="tot-row">
        <span>SGST @ ${gst.halfRatePercent}%:</span>
        <span>${cur} ${this.format(gst.sgstMinor)}</span>
      </div>
      <div class="tot-row bold">
        <span>Total GST:</span>
        <span>${cur} ${this.format(gst.totalGstMinor)}</span>
      </div>
    </div>

    <div class="tot-row grand-total">
      <span>GRAND TOTAL:</span>
      <span>${cur} ${this.format(s.totalMinor)}</span>
    </div>

    <div class="sep-dashed"></div>

    <div class="tot-row">
      <span>Paid:</span>
      <span>${cur} ${this.format(s.paidAmountMinor)}</span>
    </div>
    ${s.changeMinor > 0 ? `
    <div class="tot-row">
      <span>Change:</span>
      <span>${cur} ${this.format(s.changeMinor)}</span>
    </div>` : ''}
    ${s.dueAmountMinor > 0 ? `
    <div class="tot-row bold">
      <span>Balance Due:</span>
      <span>${cur} ${this.format(s.dueAmountMinor)}</span>
    </div>` : ''}

    <div class="sep-solid"></div>

    <div class="footer">
      ${s.status === 'VOIDED'
        ? `<div class="void-stamp">*** INVOICE VOIDED ***</div><div>Reason: ${this.escapeHtml(s.voidReason)}</div>`
        : `<div class="bold">Thank you for your business!</div><div>Computer Generated GST Invoice</div>`
      }
    </div>
  </div>
</body>
</html>`;
  }

  async downloadPdf(): Promise<void> {
    const s = this.sale();
    if (!s) return;

    this.isWorking.set(true);
    try {
      const pdf = await generateGstInvoicePdf(s, this.currentBusiness());
      this.triggerBlobDownload(pdf.blob, pdf.fileName);
      await this.toast(`Downloaded ${pdf.fileName}`, 'success');
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Failed to generate PDF.', 'danger');
    } finally {
      this.isWorking.set(false);
    }
  }

  private triggerBlobDownload(blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async shareViaWhatsApp(): Promise<void> {
    const s = this.sale();
    if (!s) return;

    const message = this.buildWhatsAppMessage(s);

    // Open WhatsApp directly without downloading any file to this device
    const existingPhone = this.normalizeWhatsAppPhone(s.customerPhone);
    if (existingPhone) {
      this.openWhatsAppUrl(existingPhone, message);
      return;
    }

    const defaultDial = this.getDefaultDialDigits();
    const alert = await this.alertCtrl.create({
      header: 'Send via WhatsApp',
      message: 'Enter customer WhatsApp number (with country code), or tap Pick in WhatsApp.',
      inputs: [
        {
          name: 'phone',
          type: 'tel',
          placeholder: `e.g. +${defaultDial}9876543210`
        }
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Pick in WhatsApp',
          handler: () => {
            this.openWhatsAppUrl('', message);
            return true;
          }
        },
        {
          text: 'Open WhatsApp',
          handler: (data) => {
            const digits = this.normalizeWhatsAppPhone(data?.phone);
            this.openWhatsAppUrl(digits, message);
            return true;
          }
        }
      ]
    });
    await alert.present();
  }

  private buildWhatsAppMessage(s: Sale): string {
    const biz = this.currentBusiness();
    const cur = this.currency();
    const gst = this.gstBreakdown();
    const addr = this.businessAddressLine();
    const timeStr = this.formattedTime();

    const lines: string[] = [];
    lines.push('*TAX INVOICE (GST)*');
    lines.push(`*${biz?.name || 'Store'}*`);
    if (addr) lines.push(addr);
    if (biz?.phone) lines.push(`Ph: ${biz.phone}`);
    if (biz?.taxRegistrationNumber) lines.push(`*GSTIN:* ${biz.taxRegistrationNumber}`);
    lines.push('------------------------');
    lines.push(`*Invoice No:* ${s.invoiceNumber}`);
    lines.push(`*Date:* ${s.saleDate}${timeStr ? ' ' + timeStr : ''}`);
    lines.push(`*Customer:* ${s.customerName}`);
    if (s.customerPhone) lines.push(`*Phone:* ${s.customerPhone}`);
    lines.push(`*Pay Mode:* ${this.paymentSummaryLabel()}`);
    lines.push('------------------------');
    lines.push('*Items:*');

    s.lines.forEach((line, i) => {
      lines.push(`${i + 1}. ${line.productName}`);
      lines.push(
        `   ${this.qty(line.quantityScaled)} ${line.unitShortCode} x ${cur}${this.format(line.unitPriceMinor)} = *${cur}${this.format(line.lineTotalMinor)}*`
      );
    });

    lines.push('------------------------');
    lines.push(`Items: ${s.lines.length} | Qty: ${this.totalItemQty()}`);
    lines.push(`Subtotal: ${cur}${this.format(s.subtotalMinor)}`);
    if (s.invoiceDiscountMinor > 0) {
      lines.push(`Discount: -${cur}${this.format(s.invoiceDiscountMinor)}`);
    }
    lines.push('');
    lines.push(`*GST Summary (${gst.gstRatePercent}%):*`);
    lines.push(`Taxable Value: ${cur}${this.format(gst.taxableMinor)}`);
    lines.push(`CGST @ ${gst.halfRatePercent}%: ${cur}${this.format(gst.cgstMinor)}`);
    lines.push(`SGST @ ${gst.halfRatePercent}%: ${cur}${this.format(gst.sgstMinor)}`);
    lines.push(`Total GST: ${cur}${this.format(gst.totalGstMinor)}`);
    lines.push('------------------------');
    lines.push(`*GRAND TOTAL: ${cur}${this.format(s.totalMinor)}*`);
    lines.push(`Paid: ${cur}${this.format(s.paidAmountMinor)}`);
    if (s.changeMinor > 0) {
      lines.push(`Change: ${cur}${this.format(s.changeMinor)}`);
    }
    if (s.dueAmountMinor > 0) {
      lines.push(`*Balance Due: ${cur}${this.format(s.dueAmountMinor)}*`);
    }
    lines.push('------------------------');

    if (s.status === 'VOIDED') {
      lines.push('*INVOICE VOIDED*');
      if (s.voidReason) lines.push(`Reason: ${s.voidReason}`);
    } else {
      lines.push('Thank you for your business!');
      lines.push('_Computer Generated GST Invoice_');
    }

    return lines.join('\n');
  }

  private getDefaultDialDigits(): string {
    const biz = this.currentBusiness();
    const raw = biz?.phoneCountryCode?.replace(/\D/g, '');
    if (raw) return raw;
    if (biz?.currencyCode === 'INR' || biz?.address?.country === 'India') return '91';
    if (biz?.currencyCode === 'BDT') return '880';
    return '91';
  }

  private normalizeWhatsAppPhone(phone?: string | null): string {
    if (!phone) return '';
    let digits = phone.replace(/\D/g, '');
    if (!digits) return '';
    // Strip leading zeros
    digits = digits.replace(/^0+/, '');
    // Prepend default country dial code if local 10-digit number
    if (digits.length === 10) {
      digits = this.getDefaultDialDigits() + digits;
    }
    return digits;
  }

  private openWhatsAppUrl(phoneDigits: string, message: string): void {
    const encoded = encodeURIComponent(message);
    const url = phoneDigits
      ? `https://wa.me/${phoneDigits}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  openCollectModal(): void {
    const s = this.sale();
    if (!s || s.dueAmountMinor <= 0) return;
    this.collectAmountStr.set(MathEngine.minorToDecimalString(s.dueAmountMinor));
    this.collectMethod = 'CASH';
    this.collectRef = '';
    this.collectNotes = '';
    this.isCollectModalOpen.set(true);
  }

  setFullDueAmount(): void {
    const s = this.sale();
    if (!s) return;
    this.collectAmountStr.set(MathEngine.minorToDecimalString(s.dueAmountMinor));
  }

  async submitDueCollection(): Promise<void> {
    const business = this.businessService.currentBusiness();
    const s = this.sale();
    if (!business || !s) return;

    const amountMinor = MathEngine.decimalToMinor(this.collectAmountStr() || '0');
    if (amountMinor <= 0) {
      await this.toast('Enter a payment amount greater than zero.', 'warning');
      return;
    }
    if (amountMinor > s.dueAmountMinor) {
      await this.toast(
        `Amount cannot exceed remaining due (${this.currency()} ${this.format(s.dueAmountMinor)}).`,
        'warning'
      );
      return;
    }

    this.isWorking.set(true);
    try {
      const updated = await this.salesService.collectDuePayment(business.id, s.id, {
        amountMinor,
        method: this.collectMethod,
        transactionRef: this.collectRef,
        notes: this.collectNotes
      });
      this.isCollectModalOpen.set(false);
      if (updated.dueAmountMinor === 0) {
        await this.toast(`Invoice ${updated.invoiceNumber} is now fully PAID!`, 'success');
      } else {
        await this.toast(
          `Collected ${this.currency()} ${this.format(amountMinor)}. Remaining due: ${this.currency()} ${this.format(updated.dueAmountMinor)}.`,
          'success'
        );
      }
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Failed to record payment.', 'danger');
    } finally {
      this.isWorking.set(false);
    }
  }

  async voidInvoice(): Promise<void> {
    const s = this.sale();
    if (!s) return;

    const alert = await this.alertCtrl.create({
      header: 'Void Invoice',
      message: `Void invoice ${s.invoiceNumber}? This will return ${s.lines.length} item(s) back into stock and reverse any recorded customer dues.`,
      inputs: [
        {
          name: 'reason',
          type: 'text',
          placeholder: 'Reason for voiding (required)'
        }
      ],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Confirm Void',
          role: 'destructive',
          handler: (data) => {
            const reason = (data.reason || '').trim();
            if (!reason) {
              this.toast('Reason is required to void an invoice.', 'warning');
              return false;
            }
            this.doVoid(reason);
            return true;
          }
        }
      ]
    });
    await alert.present();
  }

  private async doVoid(reason: string): Promise<void> {
    const business = this.businessService.currentBusiness();
    if (!business) return;

    this.isWorking.set(true);
    try {
      await this.salesService.voidSale(business.id, this.saleId, reason);
      // Refresh product stock cache
      await this.productService.loadProducts(business.id);
      await this.toast('Invoice voided and inventory restored.', 'success');
    } catch (err) {
      await this.toast(err instanceof Error ? err.message : 'Failed to void invoice.', 'danger');
    } finally {
      this.isWorking.set(false);
    }
  }

  private async toast(message: string, color: string): Promise<void> {
    const t = await this.toastCtrl.create({ message, color, duration: 2800 });
    await t.present();
  }
}
