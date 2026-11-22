export interface Supplier {
  id: string;
  businessId: string;
  name: string;
  companyName?: string;
  phone?: string; // E.164, e.g. +8801712345678
  phoneCountryCode?: string; // ISO code, e.g. BD
  phoneNational?: string;
  email?: string;
  address?: string;
  notes?: string;
  openingBalanceMinor: number; // Scale 2 — amount owed to supplier at onboarding
  payableBalanceMinor: number; // Scale 2 — current amount owed to supplier
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Purchase lifecycle:
 * DRAFT → CONFIRMED → PARTIALLY_RECEIVED → RECEIVED
 * DRAFT / CONFIRMED (nothing received) → CANCELLED
 *
 * Only physical receiving changes stock. Drafts never affect stock or payables.
 */
export type PurchaseStatus = 'DRAFT' | 'CONFIRMED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED';

export interface PurchaseLine {
  lineId: string;
  productId: string;
  productName: string;
  sku: string;
  // Purchase unit (base or secondary)
  unitId: string;
  unitShortCode: string;
  isBaseUnit: boolean;
  conversionNumerator: number; // 1 purchase unit = num/den base units
  conversionDenominator: number;
  baseUnitShortCode: string;
  quantityScaled: number; // Scale 4, in purchase unit
  baseQuantityScaled: number; // Scale 4, in base unit
  unitPriceMinor: number; // Scale 2, per purchase unit
  discountMinor: number; // Scale 2, line discount
  lineTotalMinor: number; // Scale 2, gross − discount
  baseUnitCostMicros: number; // Scale 6, effective cost per base unit
  receivedBaseQuantityScaled: number; // Scale 4
  hasBatchExpiry: boolean;
  isExpiryTracked: boolean;
}

export interface Purchase {
  id: string;
  businessId: string;
  purchaseNumber: string; // e.g. PUR-000001
  supplierId: string;
  supplierName: string;
  purchaseDate: string; // YYYY-MM-DD
  supplierReference?: string; // Supplier's invoice / bill number
  status: PurchaseStatus;
  lines: PurchaseLine[];
  subtotalMinor: number; // Σ lineTotalMinor
  totalMinor: number; // payable amount
  notes?: string;
  branchId: string;
  warehouseId: string;
  confirmedAt?: string;
  cancelledAt?: string;
  fullyReceivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GoodsReceiptLine {
  lineId: string;
  productId: string;
  productName: string;
  receivedBaseQuantityScaled: number;
  unitCostMicros: number;
  valueMinor: number;
  batchNumber?: string;
  expiryDate?: string;
}

export interface GoodsReceipt {
  id: string;
  businessId: string;
  purchaseId: string;
  purchaseNumber: string;
  supplierId: string;
  lines: GoodsReceiptLine[];
  totalValueMinor: number;
  notes?: string;
  branchId: string;
  warehouseId: string;
  createdAt: string;
}

/** Input from the receive screen, per purchase line. */
export interface ReceiveLineInput {
  lineId: string;
  receiveBaseQuantityScaled: number;
  batchNumber?: string;
  expiryDate?: string;
}
