export interface Customer {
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
  isWalkIn: boolean; // default walk-in customer flag
  openingReceivableMinor: number; // Scale 2 — dues from customer at onboarding
  receivableBalanceMinor: number; // Scale 2 — current total dues owed by customer
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}
