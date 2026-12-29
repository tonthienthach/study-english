import type { ConfigService } from '@nestjs/config';

/** Numeric env var. Missing or blank means the default; anything unusable stops the app at startup. */
export function nonNegativeNumber(
  config: Pick<ConfigService, 'get'>,
  key: string,
  fallback: number,
): number {
  const raw = config.get<string>(key);
  if (raw === undefined || String(raw).trim() === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${key} must be a number >= 0, got "${raw}"`);
  }
  return value;
}
