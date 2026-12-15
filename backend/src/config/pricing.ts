export interface MarginTier {
  rate: number;
  baseWeight: number;
  luckyWeight: number;
}

export const PRICING = {
  TAX_RATE: 0.19,
  MARGIN_TIERS: [
    { rate: -0.2, baseWeight: 1, luckyWeight: 15 },
    { rate: -0.1, baseWeight: 4, luckyWeight: 20 },
    { rate: 0.0, baseWeight: 10, luckyWeight: 20 },
    { rate: 0.1, baseWeight: 25, luckyWeight: 20 },
    { rate: 0.2, baseWeight: 30, luckyWeight: 12 },
    { rate: 0.35, baseWeight: 20, luckyWeight: 8 },
    { rate: 0.5, baseWeight: 10, luckyWeight: 5 },
  ] as readonly MarginTier[],
  PRICE_REFRESH_MS: 60_000,
  LUCK_MAX_SECONDS: 3_600,
  HEARTBEAT_INTERVAL_MS: 15_000,
  HEARTBEAT_MAX_CREDIT_SECONDS: 30,
  PITY_THRESHOLD: 10,
  PITY_INACTIVITY_DAYS: 5,
  PRICE_LOCK_MS: 7_200_000,
  ORDER_DELIVERY_DELAY_SECONDS: 60,
  MAX_PRICE_HISTORY: 100,
} as const;

export type PricingConfig = typeof PRICING;
