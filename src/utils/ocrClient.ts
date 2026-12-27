import type { OcrApiResponse } from '../types';

export interface OcrCallError {
  message: string;
  code: string;
}

export async function analyzeDocumentWithGemini(params: {
  mimeType: string;
  base64Data: string;
  fileName: string;
}): Promise<OcrApiResponse> {
  const response = await fetch('/api/ocr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mimeType: params.mimeType,
      data: params.base64Data,
      fileName: params.fileName,
    }),
  });

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    throw new Error('Received an unreadable response from the scanning service.');
  }

  if (!response.ok) {
    const message =
      typeof payload.error === 'string' && payload.error.trim()
        ? payload.error
        : 'Could not scan this document. Please try manual entry.';
    throw new Error(message);
  }

  return {
    documentName: typeof payload.documentName === 'string' ? payload.documentName : '',
    category:
      payload.category === 'Cards' ||
      payload.category === 'Official IDs' ||
      payload.category === 'Insurance' ||
      payload.category === 'Academic'
        ? payload.category
        : 'Official IDs',
    expiryDate: typeof payload.expiryDate === 'string' ? payload.expiryDate : null,
    confidence:
      payload.confidence === 'high' ||
      payload.confidence === 'medium' ||
      payload.confidence === 'low'
        ? payload.confidence
        : 'low',
    reason:
      typeof payload.reason === 'string'
        ? payload.reason
        : 'Please review the extracted details before saving.',
  };
}
