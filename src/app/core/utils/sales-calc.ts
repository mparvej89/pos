import { MathEngine } from './math-engine';
import { SaleLine, SalePayment, PaymentMethod } from '../models/sale.model';

export interface SaleLineInput {
  lineId: string;
  productId: string;
  productName: string;
  sku: string;
  unitId: string;
  unitShortCode: string;
  isBaseUnit: boolean;
  conversionNumerator: number;
  conversionDenominator: number;
  baseUnitShortCode: string;
  quantityScaled: number;
  unitPriceMinor: number;
  discountMinor: number;
  costMicros: number;
  batchId?: string;
  batchNumber?: string;
}

export interface SaleTotals {
  subtotalMinor: number;
  invoiceDiscountMinor: number;
  taxPercentScaled: number;
  taxMinor: number;
  totalMinor: number;
  paidAmountMinor: number;
  dueAmountMinor: number;
  changeMinor: number;
}

/**
 * Builds an immutable, validated sale line.
 */
export function buildSaleLine(input: SaleLineInput): SaleLine {
  if (input.quantityScaled <= 0) {
    throw new Error(`Quantity must be greater than zero for "${input.productName}".`);
  }
  if (input.unitPriceMinor < 0) {
    throw new Error(`Unit price cannot be negative for "${input.productName}".`);
  }
  if (input.discountMinor < 0) {
    throw new Error(`Discount cannot be negative for "${input.productName}".`);
  }

  const num = input.isBaseUnit ? 1 : input.conversionNumerator;
  const den = input.isBaseUnit ? 1 : input.conversionDenominator;

  const grossMinor = MathEngine.computeLineGrossMinor(input.quantityScaled, input.unitPriceMinor);
  if (input.discountMinor > grossMinor) {
    throw new Error(`Discount exceeds line value for "${input.productName}".`);
  }
  const lineTotalMinor = grossMinor - input.discountMinor;
  const baseQuantityScaled = MathEngine.convertToBaseQuantityScaled(input.quantityScaled, num, den);
  if (baseQuantityScaled <= 0) {
    throw new Error(`Base quantity must be greater than zero for "${input.productName}".`);
  }

  return {
    lineId: input.lineId,
    productId: input.productId,
    productName: input.productName,
    sku: input.sku,
    unitId: input.unitId,
    unitShortCode: input.unitShortCode,
    isBaseUnit: input.isBaseUnit,
    conversionNumerator: num,
    conversionDenominator: den,
    baseUnitShortCode: input.baseUnitShortCode,
    quantityScaled: input.quantityScaled,
    baseQuantityScaled,
    unitPriceMinor: input.unitPriceMinor,
    discountMinor: input.discountMinor,
    lineTotalMinor,
    costMicros: input.costMicros,
    batchId: input.batchId,
    batchNumber: input.batchNumber
  };
}

/**
 * Deterministically computes invoice financial totals with integer Half-Up rounding for tax.
 */
export function computeSaleTotals(
  lines: SaleLine[],
  invoiceDiscountMinor: number,
  taxPercentScaled: number, // Scale 4 (e.g. 50000 for 5%)
  payments: SalePayment[]
): SaleTotals {
  const subtotalMinor = lines.reduce((sum, l) => sum + l.lineTotalMinor, 0);

  const safeDiscountMinor = Math.min(subtotalMinor, Math.max(0, Math.round(invoiceDiscountMinor)));
  const taxableSubtotal = subtotalMinor - safeDiscountMinor;

  // Tax Minor = floor((taxableSubtotal * taxPercentScaled + 50000) / 100000)
  // taxPercentScaled is Scale 4, so 5% = 50,000 / 1,000,000 = 0.05
  // numerator = taxableSubtotal * taxPercentScaled + 500,000
  // denominator = 1,000,000
  let taxMinor = 0;
  if (taxPercentScaled > 0 && taxableSubtotal > 0) {
    const t = BigInt(taxableSubtotal);
    const p = BigInt(taxPercentScaled);
    taxMinor = Number((t * p + 500000n) / 1000000n);
  }

  const totalMinor = taxableSubtotal + taxMinor;

  const paidAmountMinor = payments.reduce((sum, p) => sum + p.amountMinor, 0);

  let dueAmountMinor = 0;
  let changeMinor = 0;

  if (paidAmountMinor >= totalMinor) {
    changeMinor = paidAmountMinor - totalMinor;
  } else {
    dueAmountMinor = totalMinor - paidAmountMinor;
  }

  return {
    subtotalMinor,
    invoiceDiscountMinor: safeDiscountMinor,
    taxPercentScaled,
    taxMinor,
    totalMinor,
    paidAmountMinor,
    dueAmountMinor,
    changeMinor
  };
}
