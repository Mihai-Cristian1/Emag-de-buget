import { PRICING } from '../config/pricing';
import { computeLuckFactor } from '../utils/luck';

export interface RandomSource {
  next(): number;
}

export const defaultRandomSource: RandomSource = {
  next: () => Math.random(),
};

export interface PricingEngineOptions {
  rng?: RandomSource;
}

export interface MarginRollResult {
  marginRate: number;
  pityAfter: number;
  forcedPity: boolean;
}

export interface PriceComputation {
  basePriceCents: number;
  taxCents: number;
  marginRate: number;
  marginCents: number;
  finalPriceCents: number;
  luckFactor: number;
  pityBefore: number;
  pityAfter: number;
  forcedPity: boolean;
}

function pickWeightedRate(
  rates: readonly number[],
  weights: readonly number[],
  rngValue: number,
): number {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const target = Math.min(Math.max(rngValue, 0), 1) * total;

  let cumulative = 0;
  for (let index = 0; index < rates.length; index += 1) {
    const weight = weights[index] ?? 0;
    cumulative += weight;
    if (target < cumulative) {
      return rates[index] ?? 0;
    }
  }
  return rates[rates.length - 1] ?? 0;
}

export class PricingEngine {
  private readonly rng: RandomSource;

  constructor(options: PricingEngineOptions = {}) {
    this.rng = options.rng ?? defaultRandomSource;
  }

  luckFactor(accumulatedActiveSeconds: number): number {
    return computeLuckFactor(accumulatedActiveSeconds);
  }

  rollMargin(luckFactor: number, pityCount: number): MarginRollResult {
    const normalizedLuck = Math.min(1, Math.max(0, luckFactor));
    const normalizedPity = Math.max(0, Math.floor(pityCount));

    if (normalizedPity >= PRICING.PITY_THRESHOLD) {
      const negativeTiers = PRICING.MARGIN_TIERS.filter((tier) => tier.rate < 0);
      const rates = negativeTiers.map((tier) => tier.rate);
      const weights = negativeTiers.map(() => 1);
      const marginRate = pickWeightedRate(rates, weights, this.rng.next());
      return { marginRate, pityAfter: 0, forcedPity: true };
    }

    const rates = PRICING.MARGIN_TIERS.map((tier) => tier.rate);
    const weights = PRICING.MARGIN_TIERS.map(
      (tier) => tier.baseWeight + normalizedLuck * (tier.luckyWeight - tier.baseWeight),
    );
    const marginRate = pickWeightedRate(rates, weights, this.rng.next());
    const favorable = marginRate <= 0;

    return {
      marginRate,
      pityAfter: favorable ? 0 : normalizedPity + 1,
      forcedPity: false,
    };
  }

  computePrice(
    basePriceCents: number,
    marginRate: number,
  ): { taxCents: number; marginCents: number; finalPriceCents: number } {
    if (!Number.isInteger(basePriceCents) || basePriceCents <= 0) {
      throw new RangeError('Base price must be a positive integer number of cents.');
    }
    if (!Number.isFinite(marginRate)) {
      throw new RangeError('Margin rate must be a finite number.');
    }

    const taxCents = Math.round(basePriceCents * PRICING.TAX_RATE);
    const marginCents = Math.round(basePriceCents * marginRate);
    const finalPriceCents = Math.max(1, basePriceCents + taxCents + marginCents);

    return { taxCents, marginCents, finalPriceCents };
  }

  roll(
    basePriceCents: number,
    luckFactor: number,
    pityCount: number,
  ): PriceComputation {
    const normalizedLuck = Math.min(1, Math.max(0, luckFactor));
    const normalizedPity = Math.max(0, Math.floor(pityCount));
    const marginRoll = this.rollMargin(normalizedLuck, normalizedPity);
    const price = this.computePrice(basePriceCents, marginRoll.marginRate);

    return {
      basePriceCents,
      taxCents: price.taxCents,
      marginRate: marginRoll.marginRate,
      marginCents: price.marginCents,
      finalPriceCents: price.finalPriceCents,
      luckFactor: normalizedLuck,
      pityBefore: normalizedPity,
      pityAfter: marginRoll.pityAfter,
      forcedPity: marginRoll.forcedPity,
    };
  }
}
