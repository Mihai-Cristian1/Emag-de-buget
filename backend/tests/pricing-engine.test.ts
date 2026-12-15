import { describe, expect, it, vi } from 'vitest';
import type { ListingPrice } from '../src/types/pricing';
import { PricingEngine, type RandomSource } from '../src/services/pricingEngine';
import { PricingScheduler } from '../src/services/pricingScheduler';

class FixedRandom implements RandomSource {
  value = 0.5;

  next(): number {
    return this.value;
  }
}

describe('PricingEngine', () => {
  it('computes luck factor from active seconds capped at 60 minutes', () => {
    const engine = new PricingEngine();
    expect(engine.luckFactor(0)).toBe(0);
    expect(engine.luckFactor(1800)).toBe(0.5);
    expect(engine.luckFactor(3600)).toBe(1);
    expect(engine.luckFactor(9999)).toBe(1);
  });

  it('computes price = base + 19% tax + margin with cent rounding and min 1 cent', () => {
    const engine = new PricingEngine();

    expect(engine.computePrice(5000, 0.2)).toEqual({
      taxCents: 950,
      marginCents: 1000,
      finalPriceCents: 6950,
    });
    expect(engine.computePrice(5000, -0.2)).toEqual({
      taxCents: 950,
      marginCents: -1000,
      finalPriceCents: 4950,
    });
    expect(engine.computePrice(999, 0.35)).toEqual({
      taxCents: 190,
      marginCents: 350,
      finalPriceCents: 1539,
    });
    expect(engine.computePrice(1, -0.2).finalPriceCents).toBeGreaterThanOrEqual(1);
    expect(() => engine.computePrice(0, 0.1)).toThrow(RangeError);
    expect(() => engine.computePrice(10.5, 0.1)).toThrow(RangeError);
  });

  it('uses base weights at luck 0', () => {
    const random = new FixedRandom();
    const engine = new PricingEngine({ rng: random });

    const cases: Array<[number, number]> = [
      [0.0, -0.2],
      [0.02, -0.1],
      [0.1, 0.0],
      [0.2, 0.1],
      [0.5, 0.2],
      [0.8, 0.35],
      [0.95, 0.5],
    ];

    for (const [value, expectedRate] of cases) {
      random.value = value;
      expect(engine.rollMargin(0, 0).marginRate).toBe(expectedRate);
    }
  });

  it('interpolates weights at luck 0.5', () => {
    const random = new FixedRandom();
    const engine = new PricingEngine({ rng: random });

    const cases: Array<[number, number]> = [
      [0.079, -0.2],
      [0.08, -0.1],
      [0.2, 0.0],
      [0.45, 0.1],
      [0.7, 0.2],
      [0.85, 0.35],
      [0.97, 0.5],
    ];

    for (const [value, expectedRate] of cases) {
      random.value = value;
      expect(engine.rollMargin(0.5, 0).marginRate).toBe(expectedRate);
    }
  });

  it('uses lucky weights at luck 1', () => {
    const random = new FixedRandom();
    const engine = new PricingEngine({ rng: random });

    const cases: Array<[number, number]> = [
      [0.1, -0.2],
      [0.2, -0.1],
      [0.4, 0.0],
      [0.6, 0.1],
      [0.8, 0.2],
      [0.9, 0.35],
      [0.97, 0.5],
    ];

    for (const [value, expectedRate] of cases) {
      random.value = value;
      expect(engine.rollMargin(1, 0).marginRate).toBe(expectedRate);
    }
  });

  it('increments pity on unfavorable rolls, resets on favorable rolls, and forces negative at threshold', () => {
    const random = new FixedRandom();
    const engine = new PricingEngine({ rng: random });

    random.value = 0.95; // +0.5 (unfavorable)
    expect(engine.rollMargin(0, 9)).toEqual({
      marginRate: 0.5,
      pityAfter: 10,
      forcedPity: false,
    });

    random.value = 0.1; // 0.0 (favorable)
    expect(engine.rollMargin(0, 5)).toEqual({
      marginRate: 0.0,
      pityAfter: 0,
      forcedPity: false,
    });

    random.value = 0.49;
    expect(engine.rollMargin(0, 10)).toEqual({
      marginRate: -0.2,
      pityAfter: 0,
      forcedPity: true,
    });

    random.value = 0.5;
    expect(engine.rollMargin(0, 12)).toEqual({
      marginRate: -0.1,
      pityAfter: 0,
      forcedPity: true,
    });
  });

  it('produces full price computations', () => {
    const random = new FixedRandom();
    const engine = new PricingEngine({ rng: random });

    random.value = 0.5;
    const unfavorable = engine.roll(5000, 0, 0);
    expect(unfavorable).toEqual({
      basePriceCents: 5000,
      taxCents: 950,
      marginRate: 0.2,
      marginCents: 1000,
      finalPriceCents: 6950,
      luckFactor: 0,
      pityBefore: 0,
      pityAfter: 1,
      forcedPity: false,
    });

    random.value = 0.1;
    const favorable = engine.roll(5000, 0, 3);
    expect(favorable).toMatchObject({
      marginRate: 0,
      marginCents: 0,
      finalPriceCents: 5950,
      pityBefore: 3,
      pityAfter: 0,
      forcedPity: false,
    });
  });
});

describe('PricingScheduler', () => {
  it('runs one timer per connected user with counted connections', () => {
    vi.useFakeTimers();
    try {
      const samplePrices: ListingPrice[] = [
        {
          listingId: 1,
          price: {
            basePriceCents: 1000,
            taxCents: 190,
            marginRate: 0.1,
            marginCents: 100,
            finalPriceCents: 1290,
            luckFactor: 0,
            pityCount: 1,
            rolledAt: '2026-12-15T10:00:00.000Z',
          },
        },
      ];
      const rollAllForUser = vi.fn(() => samplePrices);
      const onPrices = vi.fn();
      const scheduler = new PricingScheduler({
        refreshMs: 1000,
        rollAllForUser,
        onPrices,
        onError: vi.fn(),
      });

      scheduler.addConnection(7);
      scheduler.addConnection(7);
      expect(scheduler.activeUserCount()).toBe(1);

      vi.advanceTimersByTime(1000);
      expect(rollAllForUser).toHaveBeenCalledTimes(1);
      expect(rollAllForUser).toHaveBeenCalledWith(7);
      expect(onPrices).toHaveBeenCalledWith(7, samplePrices);

      scheduler.removeConnection(7);
      vi.advanceTimersByTime(1000);
      expect(rollAllForUser).toHaveBeenCalledTimes(2);

      scheduler.removeConnection(7);
      expect(scheduler.activeUserCount()).toBe(0);
      vi.advanceTimersByTime(3000);
      expect(rollAllForUser).toHaveBeenCalledTimes(2);

      scheduler.stopAll();
    } finally {
      vi.useRealTimers();
    }
  });
});
