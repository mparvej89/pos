import { MathEngine } from './math-engine';
import { PurchaseLine } from '../models/purchase.model';

export interface PurchaseLineInput {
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
  hasBatchExpiry: boolean;
  isExpiryTracked: boolean;
  receivedBaseQuantityScaled?: number;
}

/**
 * Builds a fully-computed purchase line using integer arithmetic only.
 * Throws when the input breaks a business rule.
 */
export function buildPurchaseLine(input: PurchaseLineInput): PurchaseLine {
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
    throw new Error(`Converted base quantity is zero for "${input.productName}".`);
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
    baseUnitCostMicros: MathEngine.computeBaseUnitCostMicros(lineTotalMinor, baseQuantityScaled),
    receivedBaseQuantityScaled: input.receivedBaseQuantityScaled ?? 0,
    hasBatchExpiry: input.hasBatchExpiry,
    isExpiryTracked: input.isExpiryTracked
  };
}

export function computePurchaseTotals(lines: PurchaseLine[]): { subtotalMinor: number; totalMinor: number } {
  const subtotalMinor = lines.reduce((sum, l) => sum + l.lineTotalMinor, 0);
  return { subtotalMinor, totalMinor: subtotalMinor };
}

export function remainingBaseQuantity(line: PurchaseLine): number {
  return Math.max(0, line.baseQuantityScaled - line.receivedBaseQuantityScaled);
}
