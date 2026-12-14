import type { ExtractSlipResponse, HandwritingTerm, TrainingPhoto } from '../types';

export interface PreparedImage {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

export async function prepareSlipImageFromFile(file: File): Promise<PreparedImage> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await compressImageFromUrl(objectUrl, 1600, 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareTrainingPhotoFromFile(file: File): Promise<PreparedImage> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await compressImageFromUrl(objectUrl, 760, 0.76);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function prepareTrainingPhotoFromDataUrl(dataUrl: string): Promise<PreparedImage> {
  return compressImageFromUrl(dataUrl, 760, 0.76);
}

function compressImageFromUrl(srcUrl: string, maxDim: number, quality: number): Promise<PreparedImage> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not prepare image canvas.'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const mimeType = 'image/jpeg';
      const dataUrl = canvas.toDataURL(mimeType, quality);
      const base64 = dataUrl.split(',')[1] || '';
      resolve({ dataUrl, base64, mimeType });
    };
    img.onerror = () => reject(new Error('Failed to load image.'));
    img.src = srcUrl;
  });
}

export async function extractHandwrittenSlip(params: {
  imageBase64: string;
  mimeType: string;
  dictionaryEntries: HandwritingTerm[];
  trainingPhotos: TrainingPhoto[];
  pageNumber: number;
  userHint?: string;
}): Promise<ExtractSlipResponse> {
  const response = await fetch('/api/extract-slip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      dictionaryEntries: params.dictionaryEntries.map((d) => ({
        rawText: d.rawText,
        normalizedValue: d.normalizedValue,
        fieldType: d.fieldType,
        notes: d.notes,
      })),
      trainingPhotos: params.trainingPhotos.slice(0, 6).map((p) => ({
        imageBase64: p.imageDataUrl,
        mimeType: p.mimeType,
        label: p.label,
      })),
      pageNumber: params.pageNumber,
      userHint: params.userHint || '',
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Could not read handwritten slip.');
  }
  return data as ExtractSlipResponse;
}

export async function recheckSlipField(params: {
  imageBase64: string;
  mimeType: string;
  rowSerial: number;
  field: string;
  currentGuess: string;
  userNote: string;
  dictionaryEntries: HandwritingTerm[];
}): Promise<{
  revisedValue: string;
  numericValue: number;
  confidence: 'high' | 'medium' | 'low';
  explanation: string;
  suggestedDictionaryRaw: string;
}> {
  const response = await fetch('/api/recheck-field', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      rowSerial: params.rowSerial,
      field: params.field,
      currentGuess: params.currentGuess,
      userNote: params.userNote,
      dictionaryEntries: params.dictionaryEntries.map((d) => ({
        rawText: d.rawText,
        normalizedValue: d.normalizedValue,
        fieldType: d.fieldType,
      })),
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Could not re-check field.');
  }
  return data;
}
