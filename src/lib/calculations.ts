import type { SlipClarification, SlipLineItem, SlipPage } from '../types';

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

/**
 * Parses wholesale quantities like "P6", "P12-", "P24", "18 pcs", or plain numbers "12".
 */
export function parseQuantityNotation(input: string | number): {
  quantity: number;
  rawQuantity: string;
} {
  if (typeof input === 'number') {
    const qty = Math.max(0, Math.round(input));
    return { quantity: qty, rawQuantity: qty > 0 ? String(qty) : '' };
  }
  const trimmed = input.trim();
  if (!trimmed) return { quantity: 0, rawQuantity: '' };

  const pMatch = trimmed.match(/p\s*[-:]?\s*(\d+)/i);
  if (pMatch) {
    const qty = Math.max(0, parseInt(pMatch[1], 10));
    return { quantity: qty, rawQuantity: String(qty) };
  }

  const numMatch = trimmed.match(/(\d+)/);
  if (numMatch) {
    const qty = Math.max(0, parseInt(numMatch[1], 10));
    return { quantity: qty, rawQuantity: String(qty) };
  }

  return { quantity: 0, rawQuantity: '' };
}

export function formatPNotation(qty: number): string {
  const safe = Math.max(0, Math.round(Number(qty) || 0));
  return String(safe);
}

export function recalculateItem(item: SlipLineItem): SlipLineItem {
  const rate = Math.max(0, round2(Number(item.rate) || 0));
  const quantity = Math.max(0, Math.round(Number(item.quantity) || 0));
  return {
    ...item,
    rate,
    quantity,
    rawQuantity: quantity > 0 ? String(quantity) : '',
    total: round2(rate * quantity),
  };
}

export function computePageTotals(items: SlipLineItem[]): {
  pageQuantity: number;
  pageAmount: number;
  pageRateSum: number;
} {
  let pageQuantity = 0;
  let pageAmount = 0;
  let pageRateSum = 0;

  for (const item of items) {
    const rate = Math.max(0, Number(item.rate) || 0);
    const qty = Math.max(0, Math.round(Number(item.quantity) || 0));
    pageQuantity += qty;
    pageRateSum += rate;
    pageAmount += rate * qty;
  }

  return {
    pageQuantity,
    pageAmount: round2(pageAmount),
    pageRateSum: round2(pageRateSum),
  };
}

export function computeBillTotals(pages: SlipPage[]): {
  pageCount: number;
  totalItems: number;
  totalQuantity: number;
  grandTotalAmount: number;
  totalRateSum: number;
  unresolvedClarifications: number;
} {
  let totalItems = 0;
  let totalQuantity = 0;
  let grandTotalAmount = 0;
  let totalRateSum = 0;
  let unresolvedClarifications = 0;

  for (const page of pages) {
    const pt = computePageTotals(page.items);
    totalItems += page.items.length;
    totalQuantity += pt.pageQuantity;
    grandTotalAmount += pt.pageAmount;
    totalRateSum += pt.pageRateSum;
    unresolvedClarifications += page.clarifications.filter((c) => !c.resolved).length;
  }

  return {
    pageCount: pages.length,
    totalItems,
    totalQuantity,
    grandTotalAmount: round2(grandTotalAmount),
    totalRateSum: round2(totalRateSum),
    unresolvedClarifications,
  };
}

export function formatMoney(amount: number, currencySymbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return `${currencySymbol}${formatted}`;
}

export function formatNumber(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 2,
  }).format(safe);
}

export function countUnresolved(clarifications: SlipClarification[]): number {
  return clarifications.filter((c) => !c.resolved).length;
}
