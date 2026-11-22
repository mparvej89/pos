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

export interface CountryDialCode {
  code: string;
  dialCode: string;
  name: string;
  flag: string;
  pattern: RegExp;
  example: string;
  minDigits: number;
  maxDigits: number;
}

export const SUPPORTED_DIAL_CODES: CountryDialCode[] = [
  {
    code: 'BD',
    dialCode: '+880',
    name: 'Bangladesh (+880)',
    flag: '🇧🇩',
    pattern: /^1[3-9]\d{8}$/,
    example: '1712345678',
    minDigits: 10,
    maxDigits: 10
  },
  {
    code: 'IN',
    dialCode: '+91',
    name: 'India (+91)',
    flag: '🇮🇳',
    pattern: /^[6-9]\d{9}$/,
    example: '9876543210',
    minDigits: 10,
    maxDigits: 10
  },
  {
    code: 'US',
    dialCode: '+1',
    name: 'United States (+1)',
    flag: '🇺🇸',
    pattern: /^[2-9]\d{9}$/,
    example: '2025550143',
    minDigits: 10,
    maxDigits: 10
  },
  {
    code: 'GB',
    dialCode: '+44',
    name: 'United Kingdom (+44)',
    flag: '🇬🇧',
    pattern: /^7\d{9}$/,
    example: '7911123456',
    minDigits: 10,
    maxDigits: 10
  },
  {
    code: 'SA',
    dialCode: '+966',
    name: 'Saudi Arabia (+966)',
    flag: '🇸🇦',
    pattern: /^5\d{8}$/,
    example: '512345678',
    minDigits: 9,
    maxDigits: 9
  },
  {
    code: 'AE',
    dialCode: '+971',
    name: 'UAE (+971)',
    flag: '🇦🇪',
    pattern: /^5\d{8}$/,
    example: '501234567',
    minDigits: 9,
    maxDigits: 9
  },
  {
    code: 'PK',
    dialCode: '+92',
    name: 'Pakistan (+92)',
    flag: '🇵🇰',
    pattern: /^3\d{9}$/,
    example: '3001234567',
    minDigits: 10,
    maxDigits: 10
  },
  {
    code: 'MY',
    dialCode: '+60',
    name: 'Malaysia (+60)',
    flag: '🇲🇾',
    pattern: /^1\d{8,9}$/,
    example: '123456789',
    minDigits: 9,
    maxDigits: 10
  },
  {
    code: 'SG',
    dialCode: '+65',
    name: 'Singapore (+65)',
    flag: '🇸🇬',
    pattern: /^[89]\d{7}$/,
    example: '81234567',
    minDigits: 8,
    maxDigits: 8
  },
  {
    code: 'CA',
    dialCode: '+1',
    name: 'Canada (+1)',
    flag: '🇨🇦',
    pattern: /^[2-9]\d{9}$/,
    example: '4165550143',
    minDigits: 10,
    maxDigits: 10
  }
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
  phoneCountryCode?: string;
  phoneNational?: string;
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
