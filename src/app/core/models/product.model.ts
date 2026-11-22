export interface Category {
  id: string;
  businessId: string;
  name: string;
  nameBn?: string;
  description?: string;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Brand {
  id: string;
  businessId: string;
  name: string;
  description?: string;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UnitConversion {
  unitId: string;
  unitName: string;
  shortCode: string;
  isBaseUnit: boolean;
  rationalNumerator: number; // e.g. 12 for 1 Box = 12 Pieces
  rationalDenominator: number; // e.g. 1
  conversionFactorScaled: number; // Scale 4 representation
}

export interface Unit {
  id: string;
  businessId: string;
  name: string;
  nameBn?: string;
  shortCode: string;
  isBaseUnit: boolean;
  baseUnitId?: string | null;
  rationalNumerator: number;
  rationalDenominator: number;
  conversionFactorScaled: number;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  productId: string;
  businessId: string;
  name: string;
  nameBn?: string;
  sku: string;
  barcode?: string;
  categoryId: string;
  categoryName?: string;
  brandId?: string;
  brandName?: string;
  baseUnitId: string;
  baseUnitName?: string;
  purchasePriceMinor: number; // Scale 2
  retailPriceMinor: number; // Scale 2
  wholesalePriceMinor?: number; // Scale 2
  minStockAlertScaled: number; // Scale 4
  locationRack?: string;
  hasBatchExpiry: boolean;
  isExpiryTracked?: boolean;
  expiryAlertDays?: number;
  currentStockScaled: number; // Scale 4 (Authoritative product stock)
  movingAverageCostMicros: number; // Scale 6 (Authoritative product MAC)
  totalValuationMinor: number; // Scale 2
  secondaryUnits?: UnitConversion[];
  isActive: boolean;
  isArchived: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductBatch {
  id: string;
  batchId: string;
  businessId: string;
  productId: string;
  productName: string;
  batchNumber: string;
  expiryDate?: string | null; // ISO Date YYYY-MM-DD
  currentStockScaled: number; // Scale 4
  purchaseCostMicros: number; // Scale 6 (Informational batch lot cost)
  branchId?: string;
  warehouseId?: string;
  isExpired?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType =
  | 'OPENING_STOCK'
  | 'PURCHASE_RECEIPT'
  | 'SALES_ISSUE'
  | 'PURCHASE_RETURN'
  | 'SALES_RETURN'
  | 'STOCK_ADJUSTMENT_IN'
  | 'STOCK_ADJUSTMENT_OUT';

export interface StockLedgerEntry {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  movementType: StockMovementType;
  quantityScaled: number; // Scale 4 (+ for inflow, - for outflow)
  balanceAfterScaled: number; // Scale 4
  unitCostMicros: number; // Scale 6
  totalMovementValueMinor: number; // Scale 2
  batchId?: string;
  batchNumber?: string;
  referenceId: string; // e.g. "OPENING", PO id, Invoice id
  notes?: string;
  branchId: string;
  warehouseId: string;
  createdAt: string;
}
