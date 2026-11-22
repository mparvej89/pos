import { MathEngine } from './math-engine';

describe('MathEngine Financial & Quantity Calculations', () => {
  describe('computeLineTotalMinor (deterministic Half-Up rounding)', () => {
    it('should correctly calculate integer line minor for exact integer values', () => {
      // 10 units (100,000 scaled) at $5.00 (5,000,000 micros)
      // 100,000 * 5,000,000 = 500,000,000,000
      // + 50,000,000 = 500,050,000,000 / 100,000,000 = 5000 minor ($50.00)
      const lineMinor = MathEngine.computeLineTotalMinor(100000, 5000000);
      expect(lineMinor).toBe(5000);
    });

    it('should correctly round half-up with fractional minor units', () => {
      // 3 items (30,000 scaled) at $0.333333 (333,333 micros)
      // 30,000 * 333,333 = 9,999,990,000
      // + 50,000,000 = 10,049,990,000 / 100,000,000 = 100 minor ($1.00)
      const lineMinor = MathEngine.computeLineTotalMinor(30000, 333333);
      expect(lineMinor).toBe(100);
    });
  });

  describe('computeNewMacMicros (Moving Average Cost)', () => {
    it('should calculate new MAC when current stock is zero', () => {
      // 0 current stock, receive 10 units at $12.50 (12,500,000 micros)
      const newMac = MathEngine.computeNewMacMicros(0, 0, 100000, 12500000);
      expect(newMac).toBe(12500000);
    });

    it('should correctly weight existing stock and received stock', () => {
      // Existing: 10 units at $10.00 (10,000,000 micros)
      // Received: 20 units at $25.00 (25,000,000 micros)
      // Total value: (10 * 10) + (20 * 25) = 100 + 500 = 600
      // Total qty: 30
      // New MAC: 600 / 30 = $20.00 (20,000,000 micros)
      const currentQtyScaled = 100000; // 10 units
      const currentMacMicros = 10000000; // $10.00
      const receivedQtyScaled = 200000; // 20 units
      const receivedCostMicros = 25000000; // $25.00

      const newMac = MathEngine.computeNewMacMicros(
        currentQtyScaled,
        currentMacMicros,
        receivedQtyScaled,
        receivedCostMicros
      );
      expect(newMac).toBe(20000000);
    });
  });

  describe('Unit Conversions (rational pair)', () => {
    it('should convert derived unit quantity to base unit quantity', () => {
      // 2 Boxes, where 1 Box = 12 Pieces (num = 12, den = 1)
      // Base qty = 2 * 12 = 24 Pieces
      const qtyBoxesScaled = 20000; // 2.0000 boxes
      const baseQtyScaled = MathEngine.convertToBaseQuantityScaled(qtyBoxesScaled, 12, 1);
      expect(baseQtyScaled).toBe(240000); // 24.0000 pieces
    });
  });

  describe('Formatting & Parsing', () => {
    it('should convert decimal currency to minor units and back', () => {
      expect(MathEngine.decimalToMinor(12.5)).toBe(1250);
      expect(MathEngine.decimalToMinor(0.99)).toBe(99);
      expect(MathEngine.minorToDecimalString(1250)).toBe('12.50');
      expect(MathEngine.minorToDecimalString(99)).toBe('0.99');
    });

    it('should convert decimal quantity to scaled quantity and back', () => {
      expect(MathEngine.decimalToQuantityScaled(5.5)).toBe(55000);
      expect(MathEngine.scaledToQuantityString(55000)).toBe('5.5');
      expect(MathEngine.scaledToQuantityString(50000)).toBe('5');
    });

    it('should convert minor currency to cost micros', () => {
      // $12.50 = 1250 minor -> 12,500,000 micros
      expect(MathEngine.minorToCostMicros(1250)).toBe(12500000);
    });
  });
});
