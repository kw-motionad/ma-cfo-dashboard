const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export const $ = (v: number | null | undefined) => (v == null ? '—' : usd.format(v));
export const $0 = (v: number | null | undefined) => (v == null ? '—' : usd0.format(v));
export const signed0 = (v: number) => `${v >= 0 ? '+' : '−'}${usd0.format(Math.abs(v))}`;
export const pct = (v: number | null | undefined, digits = 1) => (v == null ? '—' : `${v.toFixed(digits)}%`);
export const months = (v: number | null) => (v == null ? '—' : v >= 36 ? '36+ mo' : `${v.toFixed(1)} mo`);

export const CAT = { teal: 'var(--teal)', ink: 'var(--card-ink)', grey: 'var(--grey)', red: 'var(--red)', mist: 'var(--mist)', green: '#6f9e8f' };
export const PALETTE = ['#4a7a6d', '#2a2e32', '#8fb3a8', '#5f6a72', '#c9d4d0', '#aab4ba', '#1d4e43', '#d9dfe2'];
