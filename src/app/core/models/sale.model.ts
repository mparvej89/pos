/**
 * Sales status lifecycle:
 * DRAFT -> CONFIRMED -> VOIDED
 * Only CONFIRMED sales issue stock and affect receivables.
 */
export type SaleStatus = 'DRAFT' | 'CONFIRMED' | 'VOIDED';

export type SyncStatus = 'SYNCED' | 'PENDING' | 'FAILED';

export type PaymentMethod = 'CASH' | 'CARD' | 'MFS' | 'BANK' | 'DUE';

export interface SalePayment {
  paymentId: string;
  method: PaymentMethod;
  amountMinor: number; // Scale 2
  transactionRef?: string; // e.g. bKash TrxID, Card last 4, etc.
  notes?: string;
  paidAt: string;
}

export interface SaleLine {
  lineId: string;
  productId: string;
  productName: string;
  sku: string;
  // Sale unit (base or secondary)
  unitId: string;
  unitShortCode: string;
  isBaseUnit: boolean;
  conversionNumerator: number;
  conversionDenominator: number;
  baseUnitShortCode: string;
  quantityScaled: number; // Scale 4, in sale unit
  baseQuantityScaled: number; // Scale 4, in base unit
  unitPriceMinor: number; // Scale 2, selling price per sale unit
  discountMinor: number; // Scale 2, line discount
  lineTotalMinor: number; // Scale 2, gross - discount
  costMicros: number; // Scale 6, snapshot of product Moving Average Cost (MAC) at sale time for COGS
  batchId?: string;
  batchNumber?: string;
}

export interface Sale {
  id: string;
  businessId: string;
  invoiceNumber: string; // e.g. INV-000001
  customerId: string;
  customerName: string;
  customerPhone?: string;
  isWalkIn: boolean;
  saleDate: string; // YYYY-MM-DD
  status: SaleStatus;
  lines: SaleLine[];
  subtotalMinor: number; // Scale 2, sum of line totals
  invoiceDiscountMinor: number; // Scale 2, additional invoice-level discount
  taxPercentScaled: number; // Scale 4: 5.0000% = 50000
  taxMinor: number; // Scale 2
  totalMinor: number; // Scale 2, subtotal - discount + tax
  paidAmountMinor: number; // Scale 2, sum of payments
  dueAmountMinor: number; // Scale 2, max(0, totalMinor - paidAmountMinor)
  changeMinor: number; // Scale 2, cash change given if paid > total
  payments: SalePayment[];
  notes?: string;
  branchId: string;
  warehouseId: string;
  confirmedAt?: string;
  voidedAt?: string;
  voidReason?: string;
  syncStatus?: SyncStatus;
  offlineCreated?: boolean;
  clientSaleId?: string;
  terminalId?: string;
  createdAt: string;
  updatedAt: string;
}
