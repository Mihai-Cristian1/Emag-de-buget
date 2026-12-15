export function formatRemaining(targetIso: string, nowMs: number = Date.now()): string {
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) {
    return '0s';
  }
  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return '0s';
  }
  const totalSeconds = Math.ceil(diff / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

export function isPast(targetIso: string, nowMs: number = Date.now()): boolean {
  const targetMs = Date.parse(targetIso);
  return !Number.isFinite(targetMs) || targetMs <= nowMs;
}
