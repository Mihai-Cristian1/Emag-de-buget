import { PRICING } from '../config/pricing';

export function computeLuckFactor(accumulatedActiveSeconds: number): number {
  if (!Number.isFinite(accumulatedActiveSeconds) || accumulatedActiveSeconds <= 0) {
    return 0;
  }
  return Math.min(1, accumulatedActiveSeconds / PRICING.LUCK_MAX_SECONDS);
}
