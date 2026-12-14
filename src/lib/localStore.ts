import { computeBillTotals, computePageTotals, generateSafeId } from './calculations';
import type { HandwritingTerm, SlipPage, TrainingPhoto, WholesaleBill } from '../types';

const KEYS = {
  BILLS: 'ledgerslip_slips_v3',
  TERMS: 'ledgerslip_terms_v3',
  PHOTOS: 'ledgerslip_training_photos_v3',
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadDictionary(): HandwritingTerm[] {
  return safeRead<HandwritingTerm[]>(KEYS.TERMS, []);
}

export function saveDictionary(terms: HandwritingTerm[]): void {
  safeWrite(KEYS.TERMS, terms);
}

export function loadTrainingPhotos(): TrainingPhoto[] {
  return safeRead<TrainingPhoto[]>(KEYS.PHOTOS, []);
}

export function saveTrainingPhotos(photos: TrainingPhoto[]): boolean {
  const bounded = photos.slice(0, 16);
  if (safeWrite(KEYS.PHOTOS, bounded)) return true;
  return safeWrite(KEYS.PHOTOS, bounded.slice(0, 8));
}

export function loadBills(): WholesaleBill[] {
  return safeRead<WholesaleBill[]>(KEYS.BILLS, []);
}

export function saveBills(bills: WholesaleBill[]): void {
  const compactBills: WholesaleBill[] = bills.slice(0, 50).map((b) => ({
    ...b,
    pages: b.pages.map((p) => ({
      ...p,
      localImageUrl: undefined,
      localImageBase64: undefined,
      localImageMimeType: undefined,
    })),
  }));
  safeWrite(KEYS.BILLS, compactBills);
}

export function createBlankPage(pageNumber = 1): SlipPage {
  return {
    id: generateSafeId('page'),
    pageNumber,
    items: [],
    clarifications: [],
    pageQuantity: 0,
    pageAmount: 0,
    pageRateSum: 0,
  };
}

export function createBlankBill(): WholesaleBill {
  const now = new Date().toISOString();
  const firstPage = createBlankPage(1);
  return {
    id: generateSafeId('slip'),
    pages: [firstPage],
    pageCount: 1,
    totalItems: 0,
    totalQuantity: 0,
    grandTotalAmount: 0,
    totalRateSum: 0,
    unresolvedClarifications: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function recomputeBill(bill: WholesaleBill): WholesaleBill {
  const normalizedPages = bill.pages.map((p, idx) => {
    const pt = computePageTotals(p.items);
    return {
      ...p,
      pageNumber: idx + 1,
      pageQuantity: pt.pageQuantity,
      pageAmount: pt.pageAmount,
      pageRateSum: pt.pageRateSum,
    };
  });

  const totals = computeBillTotals(normalizedPages);
  return {
    ...bill,
    pages: normalizedPages,
    pageCount: totals.pageCount,
    totalItems: totals.totalItems,
    totalQuantity: totals.totalQuantity,
    grandTotalAmount: totals.grandTotalAmount,
    totalRateSum: totals.totalRateSum,
    unresolvedClarifications: totals.unresolvedClarifications,
    updatedAt: new Date().toISOString(),
  };
}

export function formatSlipTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}
