import { PurchaseStatus } from '../../core/models/purchase.model';

export const PURCHASE_STATUS_LABEL: Record<PurchaseStatus, string> = {
  DRAFT: 'Draft',
  CONFIRMED: 'Confirmed',
  PARTIALLY_RECEIVED: 'Partially Received',
  RECEIVED: 'Received',
  CANCELLED: 'Cancelled'
};

export const PURCHASE_STATUS_COLOR: Record<PurchaseStatus, string> = {
  DRAFT: 'medium',
  CONFIRMED: 'primary',
  PARTIALLY_RECEIVED: 'warning',
  RECEIVED: 'success',
  CANCELLED: 'danger'
};
