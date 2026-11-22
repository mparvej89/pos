import { buildSaleLine, computeSaleTotals } from './sales-calc';
import { SalePayment } from '../models/sale.model';

describe('Sales & POS Calculations & Financial Accuracy', () => {
  describe('buildSaleLine', () => {
    it('computes line total and base quantity correctly for base unit items', () => {
      // 3 items at ৳150.00 each, discount ৳50.00
      // quantityScaled = 30,000 (Scale 4)
      // unitPriceMinor = 15,000 (Scale 2)
      // discountMinor = 5,000 (Scale 2)
      const line = buildSaleLine({
        lineId: 'line-1',
        productId: 'prod-1',
        productName: 'Toothpaste',
        sku: 'TP-01',
        unitId: 'unit-pcs',
        unitShortCode: 'PCS',
        isBaseUnit: true,
        conversionNumerator: 1,
        conversionDenominator: 1,
        baseUnitShortCode: 'PCS',
        quantityScaled: 30000,
        unitPriceMinor: 15000,
        discountMinor: 5000,
        costMicros: 80000000
      });

      // Gross: 3 * 150.00 = 450.00 -> 45000 minor
      // Net: 45000 - 5000 = 40000 minor (৳400.00)
      expect(line.lineTotalMinor).toBe(40000);
      expect(line.baseQuantityScaled).toBe(30000);
    });

    it('handles secondary unit selling conversions (e.g. 1 Box = 10 Pieces)', () => {
      // Sell 2 Boxes at ৳500.00 per Box
      // 1 Box = 10 Pieces
      // Gross = 2 * 500 = ৳1000.00 (100,000 minor)
      // Base quantity = 20 Pieces (200,000 scaled)
      const line = buildSaleLine({
        lineId: 'line-2',
        productId: 'prod-2',
        productName: 'Chocolates',
        sku: 'CHOC-01',
        unitId: 'unit-box',
        unitShortCode: 'BOX',
        isBaseUnit: false,
        conversionNumerator: 10,
        conversionDenominator: 1,
        baseUnitShortCode: 'PCS',
        quantityScaled: 20000,
        unitPriceMinor: 50000,
        discountMinor: 0,
        costMicros: 35000000
      });

      expect(line.lineTotalMinor).toBe(100000);
      expect(line.baseQuantityScaled).toBe(200000);
    });

    it('rejects invalid inputs', () => {
      expect(() =>
        buildSaleLine({
          lineId: 'e-1',
          productId: 'p',
          productName: 'P',
          sku: 'S',
          unitId: 'u',
          unitShortCode: 'PCS',
          isBaseUnit: true,
          conversionNumerator: 1,
          conversionDenominator: 1,
          baseUnitShortCode: 'PCS',
          quantityScaled: 0,
          unitPriceMinor: 1000,
          discountMinor: 0,
          costMicros: 500000
        })
      ).toThrowError(/Quantity must be greater than zero/);

      expect(() =>
        buildSaleLine({
          lineId: 'e-2',
          productId: 'p',
          productName: 'P',
          sku: 'S',
          unitId: 'u',
          unitShortCode: 'PCS',
          isBaseUnit: true,
          conversionNumerator: 1,
          conversionDenominator: 1,
          baseUnitShortCode: 'PCS',
          quantityScaled: 10000,
          unitPriceMinor: 1000,
          discountMinor: 1500, // discount > gross
          costMicros: 500000
        })
      ).toThrowError(/Discount exceeds line value/);
    });
  });

  describe('computeSaleTotals', () => {
    it('computes subtotal, tax with deterministic rounding, and full cash payment with change', () => {
      const line = buildSaleLine({
        lineId: '1',
        productId: 'p1',
        productName: 'Item 1',
        sku: 'S1',
        unitId: 'u',
        unitShortCode: 'PCS',
        isBaseUnit: true,
        conversionNumerator: 1,
        conversionDenominator: 1,
        baseUnitShortCode: 'PCS',
        quantityScaled: 20000,
        unitPriceMinor: 10000, // ৳100.00 each -> ৳200.00 subtotal (20,000 minor)
        discountMinor: 0,
        costMicros: 50000000
      });

      // 5% tax (50000 scaled): 5% of 20000 minor = 1000 minor (৳10.00)
      // Total = 21000 minor (৳210.00)
      // Customer pays ৳250.00 (25,000 minor) cash -> Change = ৳40.00 (4,000 minor)
      const payments: SalePayment[] = [
        {
          paymentId: 'pay-1',
          method: 'CASH',
          amountMinor: 25000,
          paidAt: new Date().toISOString()
        }
      ];

      const totals = computeSaleTotals([line], 0, 50000, payments);

      expect(totals.subtotalMinor).toBe(20000);
      expect(totals.taxMinor).toBe(1000);
      expect(totals.totalMinor).toBe(21000);
      expect(totals.paidAmountMinor).toBe(25000);
      expect(totals.changeMinor).toBe(4000);
      expect(totals.dueAmountMinor).toBe(0);
    });

    it('computes due amount accurately for partial credit / due payment', () => {
      const line = buildSaleLine({
        lineId: '1',
        productId: 'p1',
        productName: 'Item 1',
        sku: 'S1',
        unitId: 'u',
        unitShortCode: 'PCS',
        isBaseUnit: true,
        conversionNumerator: 1,
        conversionDenominator: 1,
        baseUnitShortCode: 'PCS',
        quantityScaled: 10000,
        unitPriceMinor: 50000, // ৳500.00 total
        discountMinor: 0,
        costMicros: 250000000
      });

      // Customer pays ৳200.00 (20000 minor) cash, ৳300.00 (30000 minor) is due
      const payments: SalePayment[] = [
        {
          paymentId: 'pay-2',
          method: 'CASH',
          amountMinor: 20000,
          paidAt: new Date().toISOString()
        }
      ];

      const totals = computeSaleTotals([line], 0, 0, payments);

      expect(totals.totalMinor).toBe(50000);
      expect(totals.paidAmountMinor).toBe(20000);
      expect(totals.dueAmountMinor).toBe(30000);
      expect(totals.changeMinor).toBe(0);
    });
  });
});
