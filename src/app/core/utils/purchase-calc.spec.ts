import { buildPurchaseLine, computePurchaseTotals, remainingBaseQuantity } from './purchase-calc';
import { MathEngine } from './math-engine';

describe('Purchase Calculations & Integer Precision Rules', () => {
  describe('buildPurchaseLine', () => {
    it('computes line total and base cost accurately for base unit items', () => {
      // 5 units at ৳120.00 each, no discount
      // quantityScaled = 50,000 (Scale 4)
      // unitPriceMinor = 12,000 (Scale 2)
      const line = buildPurchaseLine({
        lineId: 'line-1',
        productId: 'prod-1',
        productName: 'Soap',
        sku: 'SOAP-01',
        unitId: 'unit-pcs',
        unitShortCode: 'PCS',
        isBaseUnit: true,
        conversionNumerator: 1,
        conversionDenominator: 1,
        baseUnitShortCode: 'PCS',
        quantityScaled: 50000,
        unitPriceMinor: 12000,
        discountMinor: 0,
        hasBatchExpiry: false,
        isExpiryTracked: false
      });

      // 5 * 120.00 = 600.00 -> 60000 minor
      expect(line.lineTotalMinor).toBe(60000);
      expect(line.baseQuantityScaled).toBe(50000);
      // Cost per base unit = 120.00 -> 120,000,000 micros
      expect(line.baseUnitCostMicros).toBe(120000000);
    });

    it('computes line total with discount and derives discounted base cost', () => {
      // 10 units at ৳100.00 = ৳1000.00 gross (100,000 minor)
      // Discount = ৳100.00 (10,000 minor)
      // Net = ৳900.00 (90,000 minor)
      // Base quantity = 10 (100,000 scaled)
      // Effective cost per base unit = ৳90.00 -> 90,000,000 micros
      const line = buildPurchaseLine({
        lineId: 'line-2',
        productId: 'prod-2',
        productName: 'Shampoo',
        sku: 'SHAM-01',
        unitId: 'unit-pcs',
        unitShortCode: 'PCS',
        isBaseUnit: true,
        conversionNumerator: 1,
        conversionDenominator: 1,
        baseUnitShortCode: 'PCS',
        quantityScaled: 100000,
        unitPriceMinor: 10000,
        discountMinor: 10000,
        hasBatchExpiry: false,
        isExpiryTracked: false
      });

      expect(line.lineTotalMinor).toBe(90000);
      expect(line.baseUnitCostMicros).toBe(90000000);
    });

    it('handles secondary unit conversions (e.g. 1 Box = 12 Pieces)', () => {
      // Purchase 2 Boxes at ৳1200.00 per Box (120,000 minor)
      // 1 Box = 12 Pieces (num = 12, den = 1)
      // Gross = 2 * 1200.00 = ৳2400.00 (240,000 minor)
      // Base quantity = 24 Pieces (240,000 scaled)
      // Cost per Piece = 2400 / 24 = ৳100.00 -> 100,000,000 micros
      const line = buildPurchaseLine({
        lineId: 'line-3',
        productId: 'prod-3',
        productName: 'Biscuits',
        sku: 'BISC-01',
        unitId: 'unit-box',
        unitShortCode: 'BOX',
        isBaseUnit: false,
        conversionNumerator: 12,
        conversionDenominator: 1,
        baseUnitShortCode: 'PCS',
        quantityScaled: 20000, // 2 Boxes
        unitPriceMinor: 120000, // ৳1200.00
        discountMinor: 0,
        hasBatchExpiry: true,
        isExpiryTracked: true
      });

      expect(line.lineTotalMinor).toBe(240000);
      expect(line.baseQuantityScaled).toBe(240000);
      expect(line.baseUnitCostMicros).toBe(100000000);
    });

    it('rejects invalid inputs', () => {
      expect(() =>
        buildPurchaseLine({
          lineId: 'err-1',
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
          hasBatchExpiry: false,
          isExpiryTracked: false
        })
      ).toThrowError(/Quantity must be greater than zero/);

      expect(() =>
        buildPurchaseLine({
          lineId: 'err-2',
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
          discountMinor: 2000, // discount > gross
          hasBatchExpiry: false,
          isExpiryTracked: false
        })
      ).toThrowError(/Discount exceeds line value/);
    });
  });

  describe('remainingBaseQuantity', () => {
    it('returns remaining unreceived base quantity', () => {
      const line = buildPurchaseLine({
        lineId: 'rem-1',
        productId: 'p',
        productName: 'P',
        sku: 'S',
        unitId: 'u',
        unitShortCode: 'PCS',
        isBaseUnit: true,
        conversionNumerator: 1,
        conversionDenominator: 1,
        baseUnitShortCode: 'PCS',
        quantityScaled: 50000,
        unitPriceMinor: 1000,
        discountMinor: 0,
        hasBatchExpiry: false,
        isExpiryTracked: false,
        receivedBaseQuantityScaled: 20000
      });

      expect(remainingBaseQuantity(line)).toBe(30000);
    });
  });

  describe('computePurchaseTotals', () => {
    it('sums line totals into subtotal and total', () => {
      const line1 = buildPurchaseLine({
        lineId: '1',
        productId: 'p1',
        productName: 'P1',
        sku: 'S1',
        unitId: 'u',
        unitShortCode: 'PCS',
        isBaseUnit: true,
        conversionNumerator: 1,
        conversionDenominator: 1,
        baseUnitShortCode: 'PCS',
        quantityScaled: 10000,
        unitPriceMinor: 5000,
        discountMinor: 0,
        hasBatchExpiry: false,
        isExpiryTracked: false
      });
      const line2 = buildPurchaseLine({
        lineId: '2',
        productId: 'p2',
        productName: 'P2',
        sku: 'S2',
        unitId: 'u',
        unitShortCode: 'PCS',
        isBaseUnit: true,
        conversionNumerator: 1,
        conversionDenominator: 1,
        baseUnitShortCode: 'PCS',
        quantityScaled: 20000,
        unitPriceMinor: 3000,
        discountMinor: 500,
        hasBatchExpiry: false,
        isExpiryTracked: false
      });

      const totals = computePurchaseTotals([line1, line2]);
      // line1: 5000, line2: (2 * 3000) - 500 = 5500. Total = 10500.
      expect(totals.subtotalMinor).toBe(10500);
      expect(totals.totalMinor).toBe(10500);
    });
  });
});
