import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB

const VALID_CATEGORIES = new Set(['Cards', 'Official IDs', 'Insurance', 'Academic']);
const VALID_CONFIDENCE = new Set(['high', 'medium', 'low']);

interface OcrPayload {
  mimeType?: string;
  data?: string;
  fileName?: string;
}

interface NormalizedOcrResult {
  documentName: string;
  category: 'Cards' | 'Official IDs' | 'Insurance' | 'Academic';
  expiryDate: string | null;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeIsoDate(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'none') {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1950 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }
  return trimmed;
}

function parseOcrResult(rawText: string): NormalizedOcrResult {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    const start = rawText.indexOf('{');
    const end = rawText.lastIndexOf('}');
    if (start >= 0 && end > start) {
      parsed = JSON.parse(rawText.slice(start, end + 1));
    } else {
      throw new Error('Model returned non-JSON OCR response.');
    }
  }

  const documentName =
    typeof parsed.documentName === 'string' && parsed.documentName.trim()
      ? parsed.documentName.trim().slice(0, 120)
      : '';

  const rawCategory = typeof parsed.category === 'string' ? parsed.category.trim() : '';
  const category: NormalizedOcrResult['category'] = VALID_CATEGORIES.has(rawCategory)
    ? (rawCategory as NormalizedOcrResult['category'])
    : 'Official IDs';

  const expiryDate = normalizeIsoDate(parsed.expiryDate);

  const rawConf =
    typeof parsed.confidence === 'string' ? parsed.confidence.trim().toLowerCase() : 'low';
  let confidence: NormalizedOcrResult['confidence'] = VALID_CONFIDENCE.has(rawConf)
    ? (rawConf as NormalizedOcrResult['confidence'])
    : 'low';

  let reason =
    typeof parsed.reason === 'string' && parsed.reason.trim()
      ? parsed.reason.trim().slice(0, 260)
      : '';

  if (!expiryDate) {
    confidence = 'low';
    if (!reason) {
      reason = 'No readable expiry date was found on this document.';
    }
  } else if (!reason) {
    reason =
      confidence === 'high'
        ? 'Document name and expiry date were read clearly.'
        : 'Please double-check the extracted date against your document.';
  }

  return {
    documentName,
    category,
    expiryDate,
    confidence,
    reason,
  };
}

function extractRetryableStatus(err: unknown): number {
  if (!err || typeof err !== 'object') return 500;
  const e = err as { status?: number; statusCode?: number; code?: number };
  if (typeof e.status === 'number') return e.status;
  if (typeof e.statusCode === 'number') return e.statusCode;
  if (typeof e.code === 'number') return e.code;
  return 500;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', hasGeminiKey: Boolean(getGeminiClient()) });
  });

  app.post('/api/ocr', async (req, res) => {
    const body = (req.body ?? {}) as OcrPayload;
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const base64Data = typeof body.data === 'string' ? body.data.trim() : '';

    if (!mimeType || !ALLOWED_MIME_TYPES.has(mimeType)) {
      res.status(400).json({
        error: 'Unsupported file format. Upload a JPG, PNG, WebP, HEIC image, or PDF document.',
        code: 'INVALID_FILE_TYPE',
      });
      return;
    }

    if (!base64Data) {
      res.status(400).json({
        error: 'No file data received. Please select a document image or PDF.',
        code: 'MISSING_DATA',
      });
      return;
    }

    const estimatedBytes = Math.floor((base64Data.length * 3) / 4);
    if (estimatedBytes > MAX_FILE_BYTES) {
      res.status(413).json({
        error: 'File is too large (over 8 MB). Upload a smaller photo or compressed PDF.',
        code: 'FILE_TOO_LARGE',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Document scanning service is not configured yet. Please check your Gemini API key in Settings > Secrets, or enter details manually.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const isPdf = mimeType === 'application/pdf';

    const prompt = `Analyze this uploaded Indian document, card, receipt, or PDF for a personal document expiry tracker.
Today's date is ${today}.

Extract:
1. documentName: A concise, clear title (e.g., "Indian Passport", "Driving Licence", "Kolkata Metro Smart Card", "HDFC Health Insurance", "College ID Card", "PAN Card"). If the photo is not a document/card or is completely unreadable, return "".
2. category: Exactly one of "Cards", "Official IDs", "Insurance", "Academic".
   - Transit smart cards, metro cards, club/library/debit/credit cards -> "Cards"
   - Passport, Driving Licence, Voter ID, Aadhaar, Visa, PAN, RC book -> "Official IDs"
   - Health, motor/vehicle, life, or travel insurance -> "Insurance"
   - University/school ID, student pass, exam admit card, scholarship -> "Academic"
3. expiryDate: Look carefully for "Valid Thru", "Valid Upto", "Valid Until", "Date of Expiry", "Expiry", "DOE", "NT Validity", "Policy End Date", "Renewal Date", or "Valid till". Format strictly as "YYYY-MM-DD".
   - IMPORTANT: Never guess or fabricate a date! If the card has no expiry date (like Aadhaar or PAN), or the image is blurry, heavily glared, cropped, dark, rotated unreadably, or unrelated to documents, return "" (empty string).
   - If only MM/YY or MM/YYYY is visible (e.g. "08/28"), interpret 2-digit years as 20YY and use the last calendar day of that month (e.g. "2028-08-31").
4. confidence:
   - "high": expiry date is clearly visible and unambiguous.
   - "medium": expiry date is readable but slightly faded/small, or category/name needed slight inference.
   - "low": image is blurry, glared, cropped, unrelated, missing an expiry date, or you are unsure.
5. reason: One brief, plain-English sentence explaining the result (for example, why confidence is low: glare over expiry date, motion blur, missing validity field, or photo is not a document).`;

    try {
      const contentBlock = isPdf
        ? {
            type: 'document' as const,
            mime_type: mimeType,
            data: base64Data,
          }
        : {
            type: 'image' as const,
            mime_type: mimeType,
            data: base64Data,
          };

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        system_instruction:
          'You are a precise document OCR extractor for Indian identity cards, transit passes, insurance policies, and academic IDs. Return strictly valid JSON matching the schema. Never invent an expiry date when it cannot be read reliably.',
        input: [
          contentBlock,
          {
            type: 'text',
            text: prompt,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              documentName: {
                type: 'string',
                description: 'Concise document title, or empty string if unreadable/unrelated.',
              },
              category: {
                type: 'string',
                enum: ['Cards', 'Official IDs', 'Insurance', 'Academic'],
                description: 'Best matching vault category.',
              },
              expiryDate: {
                type: 'string',
                description: 'Expiry date as YYYY-MM-DD, or empty string if missing or unreadable.',
              },
              confidence: {
                type: 'string',
                enum: ['high', 'medium', 'low'],
                description: 'Extraction confidence level.',
              },
              reason: {
                type: 'string',
                description: 'Brief plain-English note explaining the read or why review is needed.',
              },
            },
            required: ['documentName', 'category', 'expiryDate', 'confidence', 'reason'],
          },
        },
      });

      const outputText = interaction.output_text?.trim();
      if (!outputText) {
        res.status(502).json({
          error: 'Could not read a response from the scanner. Please try again or enter details manually.',
          code: 'EMPTY_OCR_RESPONSE',
        });
        return;
      }

      const result = parseOcrResult(outputText);
      res.json(result);
    } catch (err: unknown) {
      const status = extractRetryableStatus(err);
      const message = err instanceof Error ? err.message : 'Unexpected scanning error.';
      console.error('[OCR Error]', status, message);

      if (status === 401 || status === 403) {
        res.status(status).json({
          error:
            'API key authorization failed. Please verify GEMINI_API_KEY in Settings > Secrets, or enter details manually.',
          code: 'API_AUTH_ERROR',
        });
        return;
      }

      if (status === 429) {
        res.status(429).json({
          error:
            'Scanning quota limit reached. Wait a moment and try again, or enter details manually.',
          code: 'RATE_LIMIT',
        });
        return;
      }

      res.status(502).json({
        error: 'Unable to scan this document right now. You can continue with manual entry below.',
        code: 'OCR_FAILED',
      });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DocuTrack Vault server running at http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
