/**
 * Canonical Mathematical Precision Engine
 * Enforces integer minor currency units (Scale 2), scaled quantities (Scale 4),
 * micro-currency unit costs (Scale 6), and rational unit conversion arithmetic.
 */
export class MathEngine {
  // Scale factors
  static readonly CURRENCY_SCALE = 100n; // Scale 2
  static readonly QUANTITY_SCALE = 10000n; // Scale 4
  static readonly COST_MICROS_SCALE = 1000000n; // Scale 6

  /**
   * Deterministic line-item Half-Up rounding:
   * Line Minor = floor((quantityScaled * costMicros + 50_000_000) / 100_000_000)
   */
  static computeLineTotalMinor(quantityScaled: number, costMicros: number): number {
    const q = BigInt(Math.round(quantityScaled));
    const c = BigInt(Math.round(costMicros));
    const numerator = q * c + 50000000n;
    const denominator = 100000000n;
    return Number(numerator / denominator);
  }

  /**
   * Compute new Moving Average Cost (MAC) in micros (Scale 6) upon stock receiving:
   * New MAC = floor(((CurrentQty * CurrentMAC) + (ReceivedQty * ReceivedCost)) / TotalQty)
   */
  static computeNewMacMicros(
    currentStockScaled: number,
    currentMacMicros: number,
    receivedStockScaled: number,
    receivedCostMicros: number
  ): number {
    const qCurrent = BigInt(Math.max(0, Math.round(currentStockScaled)));
    const cCurrent = BigInt(Math.max(0, Math.round(currentMacMicros)));
    const qReceived = BigInt(Math.max(0, Math.round(receivedStockScaled)));
    const cReceived = BigInt(Math.max(0, Math.round(receivedCostMicros)));

    const totalQty = qCurrent + qReceived;
    if (totalQty === 0n) {
      return Number(receivedCostMicros);
    }

    const currentTotalValue = qCurrent * cCurrent;
    const receivedTotalValue = qReceived * cReceived;
    const combinedNumerator = currentTotalValue + receivedTotalValue + totalQty / 2n;

    return Number(combinedNumerator / totalQty);
  }

  /**
   * Convert secondary unit quantity to base unit quantity using rational fraction:
   * BaseQtyScaled = floor((UnitQtyScaled * rationalNumerator + (denominator / 2)) / rationalDenominator)
   */
  static convertToBaseQuantityScaled(
    unitQtyScaled: number,
    rationalNumerator: number,
    rationalDenominator: number
  ): number {
    if (rationalDenominator <= 0) {
      throw new Error('Rational denominator must be strictly positive');
    }
    const q = BigInt(Math.round(unitQtyScaled));
    const num = BigInt(Math.round(rationalNumerator));
    const den = BigInt(Math.round(rationalDenominator));

    const result = (q * num + den / 2n) / den;
    return Number(result);
  }

  /**
   * Helper: Parse user decimal input to minor units (e.g. 150.50 -> 15050)
   */
  static decimalToMinor(decimalAmount: number | string): number {
    const num = typeof decimalAmount === 'string' ? parseFloat(decimalAmount) : decimalAmount;
    if (isNaN(num)) return 0;
    return Math.round(num * 100);
  }

  /**
   * Helper: Minor units to display decimal string (e.g. 15050 -> "150.50")
   */
  static minorToDecimalString(minorAmount: number): string {
    const isNegative = minorAmount < 0;
    const absVal = Math.abs(Math.round(minorAmount));
    const whole = Math.floor(absVal / 100);
    const frac = absVal % 100;
    const sign = isNegative ? '-' : '';
    return `${sign}${whole}.${frac < 10 ? '0' : ''}${frac}`;
  }

  /**
   * Helper: Parse user quantity decimal input to scaled units (e.g. 2.5 -> 25000)
   */
  static decimalToQuantityScaled(decimalQuantity: number | string): number {
    const num = typeof decimalQuantity === 'string' ? parseFloat(decimalQuantity) : decimalQuantity;
    if (isNaN(num)) return 0;
    return Math.round(num * 10000);
  }

  /**
   * Helper: Scaled quantity to display decimal string (e.g. 25000 -> "2.5")
   */
  static scaledToQuantityString(quantityScaled: number): string {
    const val = Math.round(quantityScaled) / 10000;
    return val.toString();
  }

  /**
   * Helper: Minor currency to micro-cost (e.g. 120 minor (1.20) -> 1200000 micros)
   */
  static minorToCostMicros(minorAmount: number): number {
    return Math.round(minorAmount * 10000);
  }

  /**
   * Effective cost per BASE unit in micros (Scale 6) for a line whose net value
   * (after discount) is `lineNetMinor` (Scale 2) covering `baseQuantityScaled` (Scale 4).
   *
   * costMicros = round((lineNetMinor × 10_000 × 10_000) / baseQuantityScaled)
   *   – first ×10_000 converts minor → micros
   *   – second ×10_000 cancels the Scale 4 of the quantity divisor
   */
  static computeBaseUnitCostMicros(lineNetMinor: number, baseQuantityScaled: number): number {
    const q = BigInt(Math.round(baseQuantityScaled));
    if (q <= 0n) return 0;
    const net = BigInt(Math.max(0, Math.round(lineNetMinor)));
    const numerator = net * 100000000n + q / 2n;
    return Number(numerator / q);
  }

  /**
   * Line gross value in minor units: quantity (Scale 4) × unit price (minor), Half-Up.
   */
  static computeLineGrossMinor(quantityScaled: number, unitPriceMinor: number): number {
    const q = BigInt(Math.max(0, Math.round(quantityScaled)));
    const p = BigInt(Math.max(0, Math.round(unitPriceMinor)));
    return Number((q * p + 5000n) / 10000n);
  }
}
