export type BusinessType =
  | 'RETAIL'
  | 'WHOLESALE'
  | 'DISTRIBUTOR'
  | 'GROCERY'
  | 'ELECTRONICS'
  | 'GARMENTS'
  | 'PHARMACY'
  | 'COSMETICS'
  | 'HARDWARE'
  | 'FURNITURE'
  | 'STATIONERY'
  | 'BUILDING_MATERIALS'
  | 'GENERAL';

export interface CurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  minorUnitFactor: number; // 100 for Scale 2
}

export const SUPPORTED_CURRENCIES: CurrencyConfig[] = [
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka (BDT)', minorUnitFactor: 100 },
  { code: 'USD', symbol: '$', name: 'US Dollar (USD)', minorUnitFactor: 100 },
  { code: 'EUR', symbol: '€', name: 'Euro (EUR)', minorUnitFactor: 100 },
  { code: 'GBP', symbol: '£', name: 'British Pound (GBP)', minorUnitFactor: 100 },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee (INR)', minorUnitFactor: 100 },
  { code: 'SAR', symbol: '﷼', name: 'Saudi Riyal (SAR)', minorUnitFactor: 100 },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham (AED)', minorUnitFactor: 100 }
];

export interface BusinessAddress {
  street?: string;
  city?: string;
  postalCode?: string;
  country?: string;
}

export interface Business {
  id: string;
  name: string;
  businessType: BusinessType;
  ownerUid: string;
  phone: string;
  email: string;
  address?: BusinessAddress;
  currencyCode: string;
  currencySymbol: string;
  currencyDecimals: number;
  taxRatePercentScaled: number; // Scale 4: 5.0000% = 50000
  taxRegistrationNumber?: string;
  invoicePrefix: string;
  invoiceNextNumber: number;
  defaultBranchId: string;
  defaultBranchName: string;
  defaultWarehouseId: string;
  defaultWarehouseName: string;
  status: 'ACTIVE' | 'DEACTIVATED';
  createdAt: string;
  updatedAt: string;
}

export interface BusinessMember {
  userId: string;
  businessId: string;
  role: 'OWNER' | 'ADMIN' | 'STAFF';
  status: 'ACTIVE' | 'INACTIVE';
  email: string;
  displayName: string | null;
  joinedAt: string;
}
