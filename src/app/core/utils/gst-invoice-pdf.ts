import { Business } from '../models/business.model';
import { Sale } from '../models/sale.model';
import { MathEngine } from './math-engine';

export interface GeneratedPdfInvoice {
  blob: Blob;
  file: File;
  fileName: string;
}

/**
 * Built-in jsPDF Helvetica font supports Latin-1 characters only.
 * Map non-Latin currency symbols (like ₹, ৳, ﷼) to clean ASCII labels
 * so amounts always render crisply without garbled glyphs.
 */
function pdfCurrencyPrefix(business: Business | null | undefined): string {
  const code = business?.currencyCode?.toUpperCase();
  switch (code) {
    case 'INR':
      return 'Rs.';
    case 'BDT':
      return 'BDT';
    case 'USD':
      return '$';
    case 'EUR':
      return 'EUR';
    case 'GBP':
      return 'GBP';
    case 'SAR':
      return 'SAR';
    case 'AED':
      return 'AED';
    default:
      return code || 'Rs.';
  }
}

function currencyUnitNames(business: Business | null | undefined): { major: string; minor: string } {
  switch (business?.currencyCode?.toUpperCase()) {
    case 'INR':
      return { major: 'Rupees', minor: 'Paise' };
    case 'BDT':
      return { major: 'Taka', minor: 'Paisa' };
    case 'USD':
      return { major: 'Dollars', minor: 'Cents' };
    case 'EUR':
      return { major: 'Euros', minor: 'Cents' };
    case 'GBP':
      return { major: 'Pounds', minor: 'Pence' };
    default:
      return { major: business?.currencyCode || 'Units', minor: 'Subunits' };
  }
}

function numberToWords(n: number): string {
  if (n === 0) return 'Zero';
  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (num: number): string => {
    if (num < 20) return ones[num];
    return tens[Math.floor(num / 10)] + (num % 10 ? ' ' + ones[num % 10] : '');
  };

  const threeDigits = (num: number): string => {
    const h = Math.floor(num / 100);
    const rem = num % 100;
    return (h ? ones[h] + ' Hundred' + (rem ? ' ' : '') : '') + (rem ? twoDigits(rem) : '');
  };

  // Indian / South-Asian numbering (Crore, Lakh, Thousand, Hundred)
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;

  if (crore) parts.push(`${threeDigits(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (n) parts.push(threeDigits(n));

  return parts.join(' ').trim();
}

function amountInWords(totalMinor: number, business: Business | null | undefined): string {
  const absMinor = Math.abs(Math.round(totalMinor));
  const major = Math.floor(absMinor / 100);
  const minor = absMinor % 100;
  const names = currencyUnitNames(business);

  if (major === 0 && minor === 0) {
    return `${names.major} Zero Only`;
  }
  const majorPart = major > 0 ? `${names.major} ${numberToWords(major)}` : '';
  const minorPart = minor > 0 ? `${major > 0 ? ' and ' : ''}${numberToWords(minor)} ${names.minor}` : '';
  return `${majorPart}${minorPart} Only`;
}

/**
 * Generates a Vyapar-style A4 GST Tax Invoice PDF completely client-side (works offline).
 */
export async function generateGstInvoicePdf(
  sale: Sale,
  business: Business | null | undefined
): Promise<GeneratedPdfInvoice> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  const cur = pdfCurrencyPrefix(business);
  const fmt = (minor: number) => MathEngine.minorToDecimalString(minor);
  const qtyFmt = (scaled: number) => MathEngine.scaledToQuantityString(scaled);

  // Colors
  const primaryBlue: [number, number, number] = [30, 58, 138]; // #1e3a8a
  const accentBlue: [number, number, number] = [37, 99, 235]; // #2563eb
  const lightTint: [number, number, number] = [239, 246, 255]; // #eff6ff
  const rowAlt: [number, number, number] = [248, 250, 252]; // #f8fafc
  const borderGray: [number, number, number] = [203, 213, 225]; // #cbd5e1
  const darkText: [number, number, number] = [15, 23, 42]; // #0f172a
  const mutedText: [number, number, number] = [100, 116, 139]; // #64748b
  const dangerRed: [number, number, number] = [220, 38, 38]; // #dc2626

  let y = margin;

  // ── 1. Top Title Band ──────────────────────────────────────
  doc.setFillColor(...primaryBlue);
  doc.rect(margin, y, contentWidth, 11, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('TAX INVOICE (GST)', pageWidth / 2, y + 7.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('ORIGINAL FOR RECIPIENT', pageWidth - margin - 3, y + 7, { align: 'right' });
  y += 11;

  // ── 2. Seller & Invoice Details Box ────────────────────────
  const halfW = contentWidth / 2;
  const headerBoxTop = y;

  // Left: Business info
  let leftY = y + 6;
  doc.setTextColor(...darkText);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  const bizNameLines = doc.splitTextToSize((business?.name || 'Business Name').toUpperCase(), halfW - 6);
  doc.text(bizNameLines, margin + 3, leftY);
  leftY += bizNameLines.length * 5.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...mutedText);

  const addr = business?.address
    ? [business.address.street, business.address.city, business.address.postalCode, business.address.country]
        .filter(Boolean)
        .join(', ')
    : '';
  if (addr) {
    const addrLines = doc.splitTextToSize(addr, halfW - 6);
    doc.text(addrLines, margin + 3, leftY);
    leftY += addrLines.length * 4;
  }
  if (business?.phone) {
    doc.text(`Phone: ${business.phone}`, margin + 3, leftY);
    leftY += 4;
  }
  if (business?.email) {
    doc.text(`Email: ${business.email}`, margin + 3, leftY);
    leftY += 4;
  }
  if (business?.taxRegistrationNumber) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...darkText);
    doc.text(`GSTIN: ${business.taxRegistrationNumber}`, margin + 3, leftY + 0.5);
    leftY += 4.8;
  }

  // Right: Invoice metadata
  let rightY = y + 6;
  const rx = margin + halfW + 3;
  const timeStr = (() => {
    const iso = sale.confirmedAt || sale.createdAt;
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  })();
  const payMode =
    sale.payments && sale.payments.length > 0
      ? sale.payments.map((p) => (p.transactionRef ? `${p.method} (${p.transactionRef})` : p.method)).join(', ')
      : sale.dueAmountMinor > 0
      ? 'CREDIT / DUE'
      : 'CASH';

  const metaPairs: [string, string][] = [
    ['Invoice No:', sale.invoiceNumber],
    ['Date:', `${sale.saleDate}${timeStr ? '  ' + timeStr : ''}`],
    ['Pay Mode:', payMode],
    ['Status:', sale.status]
  ];
  doc.setFontSize(8.5);
  for (const [label, val] of metaPairs) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...mutedText);
    doc.text(label, rx, rightY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...(label === 'Status:' && val === 'VOIDED' ? dangerRed : darkText));
    const valLines = doc.splitTextToSize(val, halfW - 28);
    doc.text(valLines, rx + 23, rightY);
    rightY += Math.max(4.5, valLines.length * 4.2);
  }

  const headerBoxHeight = Math.max(leftY, rightY) - headerBoxTop + 2.5;
  doc.setDrawColor(...borderGray);
  doc.setLineWidth(0.3);
  doc.rect(margin, headerBoxTop, contentWidth, headerBoxHeight);
  doc.line(margin + halfW, headerBoxTop, margin + halfW, headerBoxTop + headerBoxHeight);
  y = headerBoxTop + headerBoxHeight;

  // ── 3. Bill To Box ─────────────────────────────────────────
  const billTop = y;
  doc.setFillColor(...rowAlt);
  doc.rect(margin, billTop, contentWidth, 6, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...primaryBlue);
  doc.text('BILL TO', margin + 3, billTop + 4.2);

  let billY = billTop + 10.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...darkText);
  doc.text(sale.customerName || 'Walk-in Customer', margin + 3, billY);
  if (sale.customerPhone) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...mutedText);
    doc.text(`Phone: ${sale.customerPhone}`, margin + halfW + 3, billY);
  }
  const billHeight = 13.5;
  doc.setDrawColor(...borderGray);
  doc.rect(margin, billTop, contentWidth, billHeight);
  y = billTop + billHeight + 3;

  // ── 4. Itemized Table ──────────────────────────────────────
  // Columns: # (10), Item (86), Qty (20), Unit (18), Rate (24), Amount (28) = 186mm
  const cols = {
    idx: { x: margin, w: 10 },
    item: { x: margin + 10, w: 86 },
    qty: { x: margin + 96, w: 20 },
    unit: { x: margin + 116, w: 18 },
    rate: { x: margin + 134, w: 24 },
    amt: { x: margin + 158, w: 28 }
  };

  const drawTableHeader = () => {
    doc.setFillColor(...lightTint);
    doc.rect(margin, y, contentWidth, 7.5, 'F');
    doc.setDrawColor(...borderGray);
    doc.rect(margin, y, contentWidth, 7.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...primaryBlue);
    doc.text('#', cols.idx.x + 5, y + 5, { align: 'center' });
    doc.text('Item Name / SKU', cols.item.x + 2, y + 5);
    doc.text('Qty', cols.qty.x + cols.qty.w - 2, y + 5, { align: 'right' });
    doc.text('Unit', cols.unit.x + cols.unit.w / 2, y + 5, { align: 'center' });
    doc.text(`Rate (${cur})`, cols.rate.x + cols.rate.w - 2, y + 5, { align: 'right' });
    doc.text(`Amount (${cur})`, cols.amt.x + cols.amt.w - 2, y + 5, { align: 'right' });
    y += 7.5;
  };

  drawTableHeader();

  let totalQtyScaled = 0;
  sale.lines.forEach((line, i) => {
    totalQtyScaled += line.quantityScaled;
    const nameLines = doc.splitTextToSize(line.productName, cols.item.w - 4);
    const hasSku = Boolean(line.sku);
    const rowH = Math.max(7, nameLines.length * 4 + (hasSku ? 3.5 : 1) + 2);

    // Page break if near bottom
    if (y + rowH > pageHeight - 75) {
      doc.addPage();
      y = margin;
      drawTableHeader();
    }

    if (i % 2 === 1) {
      doc.setFillColor(...rowAlt);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }

    doc.setDrawColor(...borderGray);
    doc.rect(margin, y, contentWidth, rowH);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...darkText);
    doc.text(String(i + 1), cols.idx.x + 5, y + 4.8, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.text(nameLines, cols.item.x + 2, y + 4.5);
    if (hasSku) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...mutedText);
      doc.text(`SKU: ${line.sku}`, cols.item.x + 2, y + 4.5 + nameLines.length * 4);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...darkText);
    doc.text(qtyFmt(line.quantityScaled), cols.qty.x + cols.qty.w - 2, y + 4.8, { align: 'right' });
    doc.text(line.unitShortCode || '', cols.unit.x + cols.unit.w / 2, y + 4.8, { align: 'center' });
    doc.text(fmt(line.unitPriceMinor), cols.rate.x + cols.rate.w - 2, y + 4.8, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.text(fmt(line.lineTotalMinor), cols.amt.x + cols.amt.w - 2, y + 4.8, { align: 'right' });

    y += rowH;
  });

  // Total Qty / Items Footer Row
  doc.setFillColor(...lightTint);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setDrawColor(...borderGray);
  doc.rect(margin, y, contentWidth, 7);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...darkText);
  doc.text(`Total (${sale.lines.length} item${sale.lines.length === 1 ? '' : 's'})`, cols.item.x + 2, y + 4.8);
  doc.text(qtyFmt(totalQtyScaled), cols.qty.x + cols.qty.w - 2, y + 4.8, { align: 'right' });
  doc.text(`${cur} ${fmt(sale.subtotalMinor)}`, cols.amt.x + cols.amt.w - 2, y + 4.8, { align: 'right' });
  y += 10;

  // ── 5. Bottom Summary: Words/Terms (Left) + GST Totals (Right) ─
  if (y > pageHeight - 75) {
    doc.addPage();
    y = margin;
  }

  const taxableMinor = Math.max(0, sale.subtotalMinor - sale.invoiceDiscountMinor);
  const gstRatePercent = Math.round((sale.taxPercentScaled / 10000) * 100) / 100;
  const halfRatePercent = Math.round((gstRatePercent / 2) * 100) / 100;
  const cgstMinor = Math.floor(sale.taxMinor / 2);
  const sgstMinor = sale.taxMinor - cgstMinor;

  const summaryTop = y;
  const leftBoxW = 104;
  const rightBoxX = margin + leftBoxW + 4;
  const rightBoxW = contentWidth - leftBoxW - 4;

  // Left Box: Amount in Words + Terms
  let lY = summaryTop + 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...primaryBlue);
  doc.text('INVOICE AMOUNT IN WORDS', margin + 3, lY);
  lY += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...darkText);
  const wordsLines = doc.splitTextToSize(amountInWords(sale.totalMinor, business), leftBoxW - 6);
  doc.text(wordsLines, margin + 3, lY);
  lY += wordsLines.length * 4.2 + 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...primaryBlue);
  doc.text('TERMS & CONDITIONS', margin + 3, lY);
  lY += 4.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...mutedText);
  doc.text('1. Goods once sold will not be taken back or exchanged.', margin + 3, lY);
  lY += 3.8;
  doc.text('2. Thank you for doing business with us!', margin + 3, lY);
  lY += 3.8;
  doc.text('3. This is a computer generated GST invoice.', margin + 3, lY);
  lY += 4;

  if (sale.status === 'VOIDED') {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...dangerRed);
    doc.text('*** INVOICE VOIDED ***', margin + 3, lY + 2);
    lY += 6;
  }

  // Right Box: Financial & GST Breakdown
  let rY = summaryTop + 5;
  const drawRightRow = (label: string, value: string, bold = false, color: [number, number, number] = darkText) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...color);
    doc.text(label, rightBoxX + 3, rY);
    doc.text(value, rightBoxX + rightBoxW - 3, rY, { align: 'right' });
    rY += 5;
  };

  drawRightRow('Subtotal', `${cur} ${fmt(sale.subtotalMinor)}`);
  if (sale.invoiceDiscountMinor > 0) {
    drawRightRow('Discount', `- ${cur} ${fmt(sale.invoiceDiscountMinor)}`);
  }
  drawRightRow('Taxable Value', `${cur} ${fmt(taxableMinor)}`);
  drawRightRow(`CGST @ ${halfRatePercent}%`, `${cur} ${fmt(cgstMinor)}`);
  drawRightRow(`SGST @ ${halfRatePercent}%`, `${cur} ${fmt(sgstMinor)}`);
  drawRightRow(`Total GST (${gstRatePercent}%)`, `${cur} ${fmt(sale.taxMinor)}`, true);

  // Highlighted Grand Total bar
  rY += 1;
  doc.setFillColor(...accentBlue);
  doc.rect(rightBoxX, rY - 4.2, rightBoxW, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('GRAND TOTAL', rightBoxX + 3, rY + 1.2);
  doc.text(`${cur} ${fmt(sale.totalMinor)}`, rightBoxX + rightBoxW - 3, rY + 1.2, { align: 'right' });
  rY += 8;

  drawRightRow('Received / Paid', `${cur} ${fmt(sale.paidAmountMinor)}`);
  if (sale.changeMinor > 0) {
    drawRightRow('Change Returned', `${cur} ${fmt(sale.changeMinor)}`);
  }
  if (sale.dueAmountMinor > 0) {
    drawRightRow('Balance Due', `${cur} ${fmt(sale.dueAmountMinor)}`, true, dangerRed);
  }

  const summaryHeight = Math.max(lY, rY) - summaryTop + 2;
  doc.setDrawColor(...borderGray);
  doc.rect(margin, summaryTop, leftBoxW, summaryHeight);
  doc.rect(rightBoxX, summaryTop, rightBoxW, summaryHeight);
  y = summaryTop + summaryHeight + 12;

  // ── 6. Authorized Signatory Footer ─────────────────────────
  if (y < pageHeight - 15) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...darkText);
    doc.text(`For ${business?.name || 'Business'}`, pageWidth - margin, y, { align: 'right' });
    doc.setDrawColor(...borderGray);
    doc.line(pageWidth - margin - 45, y + 11, pageWidth - margin, y + 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...mutedText);
    doc.text('Authorized Signatory', pageWidth - margin, y + 15, { align: 'right' });
  }

  const safeInv = (sale.invoiceNumber || 'Invoice').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `GST_${safeInv}.pdf`;
  const blob = doc.output('blob');
  const file = new File([blob], fileName, { type: 'application/pdf' });

  return { blob, file, fileName };
}

interface CompactSharePayload {
  b: {
    n: string;
    a?: string;
    p?: string;
    e?: string;
    g?: string;
    cc: string;
    cs: string;
  };
  s: {
    inv: string;
    dt: string;
    tm?: string;
    st: Sale['status'];
    cn: string;
    cp?: string;
    pm?: string;
    sub: number;
    dis: number;
    tr: number;
    tx: number;
    tot: number;
    pd: number;
    du: number;
    ch: number;
    vr?: string;
    l: [string, string, number, string, number, number][];
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes a minimal snapshot of a GST invoice into a URL-safe base64url token
 * so customers can open and download the PDF directly without logging in.
 */
export function encodeInvoiceSharePayload(sale: Sale, business: Business | null | undefined): string {
  const addr = business?.address
    ? [business.address.street, business.address.city, business.address.postalCode, business.address.country]
        .filter(Boolean)
        .join(', ')
    : undefined;

  const payMode =
    sale.payments && sale.payments.length > 0
      ? sale.payments.map((p) => (p.transactionRef ? `${p.method} (${p.transactionRef})` : p.method)).join(', ')
      : sale.dueAmountMinor > 0
      ? 'CREDIT / DUE'
      : 'CASH';

  const payload: CompactSharePayload = {
    b: {
      n: business?.name || 'Store',
      a: addr || undefined,
      p: business?.phone || undefined,
      e: business?.email || undefined,
      g: business?.taxRegistrationNumber || undefined,
      cc: business?.currencyCode || 'INR',
      cs: business?.currencySymbol || '₹'
    },
    s: {
      inv: sale.invoiceNumber,
      dt: sale.saleDate,
      tm: sale.confirmedAt || sale.createdAt,
      st: sale.status,
      cn: sale.customerName,
      cp: sale.customerPhone || undefined,
      pm: payMode,
      sub: sale.subtotalMinor,
      dis: sale.invoiceDiscountMinor,
      tr: sale.taxPercentScaled,
      tx: sale.taxMinor,
      tot: sale.totalMinor,
      pd: sale.paidAmountMinor,
      du: sale.dueAmountMinor,
      ch: sale.changeMinor,
      vr: sale.voidReason || undefined,
      l: sale.lines.map((line) => [
        line.productName,
        line.sku || '',
        line.quantityScaled,
        line.unitShortCode || '',
        line.unitPriceMinor,
        line.lineTotalMinor
      ])
    }
  };

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

/**
 * Decodes a shared GST invoice token back into Sale + Business snapshots for PDF rendering.
 */
export function decodeInvoiceSharePayload(token: string): { sale: Sale; business: Business } | null {
  try {
    const bytes = base64UrlToBytes(token);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as CompactSharePayload;
    if (!parsed?.b || !parsed?.s || !Array.isArray(parsed.s.l)) {
      return null;
    }

    const business: Business = {
      id: '',
      name: parsed.b.n,
      businessType: 'GENERAL',
      ownerUid: '',
      phone: parsed.b.p || '',
      email: parsed.b.e || '',
      address: parsed.b.a ? { street: parsed.b.a } : undefined,
      currencyCode: parsed.b.cc || 'INR',
      currencySymbol: parsed.b.cs || '₹',
      currencyDecimals: 2,
      taxRatePercentScaled: parsed.s.tr || 0,
      taxRegistrationNumber: parsed.b.g,
      invoicePrefix: 'INV',
      invoiceNextNumber: 1,
      defaultBranchId: '',
      defaultBranchName: '',
      defaultWarehouseId: '',
      defaultWarehouseName: '',
      status: 'ACTIVE',
      createdAt: '',
      updatedAt: ''
    };

    const sale: Sale = {
      id: '',
      businessId: '',
      invoiceNumber: parsed.s.inv,
      customerId: '',
      customerName: parsed.s.cn,
      customerPhone: parsed.s.cp,
      isWalkIn: false,
      saleDate: parsed.s.dt,
      status: parsed.s.st || 'CONFIRMED',
      lines: parsed.s.l.map((row, idx) => ({
        lineId: `l_${idx}`,
        productId: '',
        productName: row[0],
        sku: row[1],
        unitId: '',
        unitShortCode: row[3],
        isBaseUnit: true,
        conversionNumerator: 1,
        conversionDenominator: 1,
        baseUnitShortCode: row[3],
        quantityScaled: row[2],
        baseQuantityScaled: row[2],
        unitPriceMinor: row[4],
        discountMinor: 0,
        lineTotalMinor: row[5],
        costMicros: 0
      })),
      subtotalMinor: parsed.s.sub,
      invoiceDiscountMinor: parsed.s.dis,
      taxPercentScaled: parsed.s.tr,
      taxMinor: parsed.s.tx,
      totalMinor: parsed.s.tot,
      paidAmountMinor: parsed.s.pd,
      dueAmountMinor: parsed.s.du,
      changeMinor: parsed.s.ch,
      payments: parsed.s.pm
        ? [
            {
              paymentId: 'p0',
              method: 'CASH',
              amountMinor: parsed.s.pd,
              transactionRef: parsed.s.pm === 'CASH' ? undefined : parsed.s.pm,
              paidAt: parsed.s.tm || ''
            }
          ]
        : [],
      branchId: '',
      warehouseId: '',
      confirmedAt: parsed.s.tm,
      voidReason: parsed.s.vr,
      createdAt: parsed.s.tm || '',
      updatedAt: parsed.s.tm || ''
    };

    return { sale, business };
  } catch {
    return null;
  }
}
