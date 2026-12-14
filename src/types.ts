export type FieldConfidence = 'high' | 'medium' | 'low';

export type DictionaryFieldType = 'description' | 'size' | 'rate' | 'quantity';

export interface HandwritingTerm {
  id: string;
  rawText: string;
  normalizedValue: string;
  fieldType: DictionaryFieldType;
  notes: string;
  createdAt: string;
}

export interface TrainingPhoto {
  id: string;
  imageDataUrl: string;
  mimeType: string;
  label: string;
  createdAt: string;
}

export interface SlipLineItem {
  id: string;
  serialNumber: number;
  rate: number;
  description: string;
  rawDescription: string;
  size: string;
  quantity: number;
  rawQuantity: string;
  total: number;
  confidence: FieldConfidence;
  uncertaintyNote: string;
  dittoFromPrevious?: boolean;
}

export interface SlipClarification {
  id: string;
  rowSerial: number;
  field: DictionaryFieldType;
  rawHandwriting: string;
  currentGuess: string;
  question: string;
  suggestions: string[];
  resolved: boolean;
  resolvedValue?: string;
  learnedTermSaved?: boolean;
}

export interface SlipPage {
  id: string;
  pageNumber: number;
  items: SlipLineItem[];
  clarifications: SlipClarification[];
  pageQuantity: number;
  pageAmount: number;
  pageRateSum: number;
  /** Client-only preview image during active session */
  localImageUrl?: string;
  localImageBase64?: string;
  localImageMimeType?: string;
}

export interface WholesaleBill {
  id: string;
  pages: SlipPage[];
  pageCount: number;
  totalItems: number;
  totalQuantity: number;
  grandTotalAmount: number;
  totalRateSum: number;
  unresolvedClarifications: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExtractSlipResponse {
  items: Omit<SlipLineItem, 'id' | 'total'>[];
  clarifications: Omit<SlipClarification, 'id' | 'resolved'>[];
  appliedLearnedTerms: string[];
}
