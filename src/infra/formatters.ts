import type { DisplayCurrencyCode } from '../types/anchorProject';

export function formatInrCrore(amountInr: number): string {
  const abs = Math.abs(amountInr);
  const sign = amountInr < 0 ? '-' : '';
  if (abs >= 1e7) {
    return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  }
  if (abs >= 1e5) {
    return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

export function resolveFxRateInrPerUnit(
  currency: DisplayCurrencyCode,
  catalogFxRates?: Record<string, number>,
  customFxRate?: number | null
): number {
  if (currency === 'INR') return 1;
  if (customFxRate && customFxRate > 0) return customFxRate;
  if (currency === 'USD') return catalogFxRates?.USD_TO_INR || 85.0;
  if (currency === 'EUR') return catalogFxRates?.EUR_TO_INR || 92.0;
  return 1;
}

export function formatMoneyInCurrency(
  amountInr: number,
  currency: DisplayCurrencyCode = 'INR',
  fxRateInrPerUnit = 1
): string {
  if (currency === 'INR') {
    return formatInrCrore(amountInr);
  }
  const rate = fxRateInrPerUnit > 0 ? fxRateInrPerUnit : currency === 'EUR' ? 92 : 85;
  const converted = amountInr / rate;
  const abs = Math.abs(converted);
  const sign = converted < 0 ? '-' : '';
  const sym = currency === 'EUR' ? '€' : '$';

  if (abs >= 1e6) {
    return `${sign}${sym}${(abs / 1e6).toFixed(2)}M`;
  }
  if (abs >= 1e3) {
    return `${sign}${sym}${(abs / 1e3).toFixed(1)}K`;
  }
  return `${sign}${sym}${abs.toFixed(0)}`;
}

export function formatUnitMoneyInCurrency(
  amountInr: number,
  currency: DisplayCurrencyCode = 'INR',
  fxRateInrPerUnit = 1,
  decimals = 2
): string {
  if (currency === 'INR') {
    return `₹${amountInr.toFixed(decimals)}`;
  }
  const rate = fxRateInrPerUnit > 0 ? fxRateInrPerUnit : currency === 'EUR' ? 92 : 85;
  const converted = amountInr / rate;
  const sym = currency === 'EUR' ? '€' : '$';
  return `${sym}${converted.toFixed(decimals)}`;
}
