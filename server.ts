import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface DictionaryHint {
  rawText: string;
  normalizedValue: string;
  fieldType: string;
  notes?: string;
}

interface TrainingPhotoHint {
  imageBase64: string;
  mimeType?: string;
  label: string;
}

const SLIP_EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      description: 'Ordered list of line items read strictly from the numbered item rows. Completely ignore any top heading on the paper.',
      items: {
        type: Type.OBJECT,
        properties: {
          serialNumber: {
            type: Type.INTEGER,
            description: 'Row serial number (usually circled 1, 2, 3... on the left).',
          },
          rate: {
            type: Type.NUMBER,
            description: 'Unit price / rate per piece (numeric value only, e.g., 120, 225, 300).',
          },
          description: {
            type: Type.STRING,
            description: 'Literal item description as written on the slip (only map abbreviations if saved in the shop training memory). If a size is written on the row (e.g., 18x22, 22-26), write it right inside description after the item name (e.g., "Sweatshirt 18x22", "B Set 22-26"). Resolve ditto marks (—) by carrying down the previous row item name.',
          },
          rawDescription: {
            type: Type.STRING,
            description: 'Exact literal handwritten text seen on the row (e.g., "B Set", "Sweatshirt", "—" for ditto).',
          },
          size: {
            type: Type.STRING,
            description: 'Always leave empty string "" because any size written on the row must be placed inside description right after the item name.',
          },
          quantity: {
            type: Type.INTEGER,
            description: 'Numeric piece count parsed from P-notation (e.g., P6 -> 6, P12- -> 12, P24 -> 24).',
          },
          rawQuantity: {
            type: Type.STRING,
            description: 'Numeric quantity string without P prefix (e.g., "6", "12", "24").',
          },
          confidence: {
            type: Type.STRING,
            enum: ['high', 'medium', 'low'],
            description: 'Overall confidence reading this line item.',
          },
          uncertaintyNote: {
            type: Type.STRING,
            description: 'Short explanation if any digit or word on this row was hard to read, else empty string.',
          },
          dittoFromPrevious: {
            type: Type.BOOLEAN,
            description: 'True if the item name on this row was written as a ditto dash (—) copying the previous row.',
          },
        },
        required: [
          'serialNumber',
          'rate',
          'description',
          'rawDescription',
          'size',
          'quantity',
          'rawQuantity',
          'confidence',
          'uncertaintyNote',
          'dittoFromPrevious',
        ],
      },
    },
    clarifications: {
      type: Type.ARRAY,
      description: 'Targeted clarifying questions ONLY for numbered item rows where handwriting is ambiguous, blurry, or an unknown shorthand. NEVER ask about any top heading on the paper.',
      items: {
        type: Type.OBJECT,
        properties: {
          rowSerial: {
            type: Type.INTEGER,
            description: 'Serial number of the item row in question (must be >= 1).',
          },
          field: {
            type: Type.STRING,
            enum: ['description', 'rate', 'size', 'quantity'],
            description: 'Which item field on the slip needs confirmation.',
          },
          rawHandwriting: {
            type: Type.STRING,
            description: 'Literal handwritten snippet that looks ambiguous (e.g., "s/shor", "Brs", "275 vs 273").',
          },
          currentGuess: {
            type: Type.STRING,
            description: 'Your best current interpretation already placed in the table.',
          },
          question: {
            type: Type.STRING,
            description: 'Short, practical question asking the shopkeeper to confirm what the writer wrote.',
          },
          suggestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2 to 4 likely wholesale winter-wear interpretations or numeric candidates.',
          },
        },
        required: ['rowSerial', 'field', 'rawHandwriting', 'currentGuess', 'question', 'suggestions'],
      },
    },
    appliedLearnedTerms: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of learned shorthand words or visual photo references that matched while reading this slip.',
    },
  },
  required: ['items', 'clarifications', 'appliedLearnedTerms'],
};

const RECHECK_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    revisedValue: {
      type: Type.STRING,
      description: 'Revised reading of the target field after applying the shopkeeper hint.',
    },
    numericValue: {
      type: Type.NUMBER,
      description: 'Numeric value if the target field is rate or quantity, otherwise 0.',
    },
    confidence: {
      type: Type.STRING,
      enum: ['high', 'medium', 'low'],
    },
    explanation: {
      type: Type.STRING,
      description: 'Brief 1-sentence explanation of what was seen on the slip.',
    },
    suggestedDictionaryRaw: {
      type: Type.STRING,
      description: 'Raw handwritten shorthand suitable to save in the handwriting dictionary.',
    },
  },
  required: ['revisedValue', 'numericValue', 'confidence', 'explanation', 'suggestedDictionaryRaw'],
};

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (attempt < maxAttempts && (msg.includes('429') || msg.includes('503') || msg.includes('UNAVAILABLE'))) {
        await new Promise((r) => setTimeout(r, 900 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '35mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/extract-slip', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        dictionaryEntries = [],
        trainingPhotos = [],
        pageNumber = 1,
        userHint = '',
      } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        dictionaryEntries?: DictionaryHint[];
        trainingPhotos?: TrainingPhotoHint[];
        pageNumber?: number;
        userHint?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'A slip image is required.' });
        return;
      }

      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      const safeDict = Array.isArray(dictionaryEntries) ? dictionaryEntries.slice(0, 120) : [];
      const safePhotos = Array.isArray(trainingPhotos) ? trainingPhotos.slice(0, 6) : [];

      const dictionaryBlock =
        safeDict.length > 0
          ? safeDict
              .map(
                (entry) =>
                  `- "${entry.rawText}" => "${entry.normalizedValue}" [${entry.fieldType}]${
                    entry.notes ? ` — ${entry.notes}` : ''
                  }`
              )
              .join('\n')
          : 'No text shorthand rules saved yet.';

      const systemInstruction = `You are a precision handwriting reader for a wholesale winter-wear garment shop.
Your job is to convert photographed handwritten order slips into clean structured billing rows.

CRITICAL RULES:
1. DO NOT READ THE TOP HEADING: Completely ignore any name, title, date, or scribble written at the top of the paper above the first numbered line item. Do not include it in items and NEVER ask a clarification question about the top heading.
2. FOLLOW SLIP WORDING LITERALLY: Write the item description exactly as written on the slip (for example "B Set", "Sweatshirt", "Lds Cdg"). Do NOT invent or replace item names with unrelated guesses. ONLY expand or map an abbreviation if that exact mapping is saved in the shop's reference training photos or text shorthand dictionary below.
3. PUT SIZE INSIDE DESCRIPTION: Whenever a row includes a size (such as "18x22", "20x30", "22-26", "S-XL", "Free"), append the size right after the item name inside the "description" field (for example "Sweatshirt 18x22" or "B Set 22-26") and leave "size" as "".
4. UNIQUE ITEM PER LINE: Each numbered line represents ONE unique item entry, read left-to-right:
   - Serial Number (often circled: ①, ②, ③ ... ⑫)
   - Rate (unit price per piece, e.g., 120, 135, 140, 225, 275, 300)
   - Description + optional Size combined in "description"
   - Quantity: On paper it is written with a "P" prefix meaning Pieces (P6 = 6, P9- = 9, P12- = 12, P18- = 18, P21- = 21, P24- = 24). Trailing dashes after numbers (like "P12-" or "120-") are pen strokes, NOT minus signs. Output ONLY the plain integer in "quantity" (e.g., 6, 12, 24) and plain numeric string in "rawQuantity" (e.g., "6", "12", "24") with NO "P" prefix.
   - The Total column is blank on paper (the app computes Rate x Quantity).
5. DITTO MARKS: A long horizontal dash (— or ——) in the Description column means "same item name as the previous row". Carry down the base item name from the row directly above it (without copying an old size if the current row has its own size), and if the current row has a size (like "18x22"), combine them in description (e.g., "Sweatshirt 18x22"). Set rawDescription to "—" and dittoFromPrevious to true.
6. VISUAL + TEXT HANDWRITING LEARNING: Study any labeled reference handwriting photos provided right before the slip photo, plus the text shorthand dictionary below, and apply them faithfully when reading the new slip. Mention any matched photo labels or shorthand rules in appliedLearnedTerms.
7. CLARIFICATIONS: Whenever a word, size, or digit inside a numbered item row is blurry, messy, or ambiguous (and not already clarified in reference photos or dictionary), keep your best reading in the row, set confidence to "medium" or "low", and add a crisp question in "clarifications" with 2-4 realistic candidates.`;

      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

      if (safePhotos.length > 0) {
        parts.push({
          text: `REFERENCE HANDWRITING PHOTOS FROM THIS SHOP (Study the handwriting and labels to read the new slip accurately):`,
        });

        safePhotos.forEach((photo, idx) => {
          const cleanRefBase64 = photo.imageBase64.includes(',')
            ? photo.imageBase64.split(',')[1]
            : photo.imageBase64;
          if (!cleanRefBase64) return;
          parts.push({
            text: `Reference Photo ${idx + 1} — Confirmed Meaning: "${photo.label}"`,
          });
          parts.push({
            inlineData: {
              mimeType: photo.mimeType || 'image/jpeg',
              data: cleanRefBase64,
            },
          });
        });
      }

      parts.push({
        text: `NOW READ THIS HANDWRITTEN SLIP PHOTO (Page ${pageNumber}).
Remember: IGNORE any top heading above the numbered rows. Follow the literal wording written on the slip, put any size directly inside description right after the item name (e.g., "Sweatshirt 18x22"), and return plain numeric quantities without the P prefix.

SHOP TEXT SHORTHAND MEMORY:
${dictionaryBlock}
${userHint ? `\nSHOPKEEPER NOTE FOR THIS PAGE:\n${userHint}\n` : ''}
Extract every numbered row carefully (each row as its own unique item), resolve ditto marks (—), parse P-notation quantities into plain numbers (P6 -> 6, P12- -> 12, P24 -> 24), put sizes right inside description, and list clarifying questions only for genuinely ambiguous item rows.`,
      });

      parts.push({
        inlineData: {
          mimeType,
          data: cleanBase64,
        },
      });

      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: { parts },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: SLIP_EXTRACTION_SCHEMA,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.HIGH,
            },
          },
        })
      );

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to analyze slip image.';
      console.error('[/api/extract-slip] Error:', message);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/recheck-field', async (req, res) => {
    try {
      const {
        imageBase64,
        mimeType = 'image/jpeg',
        rowSerial,
        field,
        currentGuess,
        userNote,
        dictionaryEntries = [],
      } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        rowSerial?: number;
        field?: string;
        currentGuess?: string;
        userNote?: string;
        dictionaryEntries?: DictionaryHint[];
      };

      if (!imageBase64 || !field) {
        res.status(400).json({ error: 'imageBase64 and field are required.' });
        return;
      }

      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      const safeDict = Array.isArray(dictionaryEntries) ? dictionaryEntries.slice(0, 60) : [];
      const dictSummary = safeDict.map((d) => `"${d.rawText}" -> "${d.normalizedValue}"`).join('; ');

      const ai = getAiClient();
      const response = await withRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: {
            parts: [
              { inlineData: { mimeType, data: cleanBase64 } },
              {
                text: `Look closely at Row ${rowSerial ?? 1}, field "${field}" on this handwritten wholesale winter-wear slip.
Previous reading: "${currentGuess ?? ''}".
Shopkeeper note/question: "${userNote ?? 'Please double-check this handwriting carefully.'}".
Known shop shorthand: ${dictSummary || 'None'}.
Provide the most accurate revised reading and a brief explanation.`,
              },
            ],
          },
          config: {
            responseMimeType: 'application/json',
            responseSchema: RECHECK_SCHEMA,
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.HIGH,
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to re-check field.';
      console.error('[/api/recheck-field] Error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-hmr-client-ws',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs')) {
              return code.replace(
                /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);/,
                'let wsTransport = { async connect() {}, async disconnect() {}, send() {} };'
              );
            }
            return null;
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LedgerSlip server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
