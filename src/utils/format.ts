import type { CurrencyPair } from '../services/api';

export function formatCurrency(value: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatSignedCurrency(value: number, currency = 'USD'): string {
  const abs = formatCurrency(Math.abs(value), currency);
  if (value > 0) return `+${abs}`;
  if (value < 0) return `-${abs}`;
  return abs;
}

export function formatSignedPercent(value: number, decimals = 2): string {
  const formatted = Math.abs(value).toFixed(decimals);
  if (value > 0) return `+${formatted}%`;
  if (value < 0) return `-${formatted}%`;
  return `${formatted}%`;
}

export function formatSignedPips(value: number): string {
  const formatted = Math.abs(value).toFixed(1);
  if (value > 0) return `+${formatted}`;
  if (value < 0) return `-${formatted}`;
  return formatted;
}

export function formatPrice(price: number, pair: CurrencyPair): string {
  const decimals = pair === 'USD_JPY' ? 3 : 5;
  return price.toFixed(decimals);
}

export function formatUnits(units: number): string {
  return new Intl.NumberFormat('en-US').format(units);
}
