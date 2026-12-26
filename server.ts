import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  buildAnalysisPrompt,
  isValidVisionMode,
  validateImagePayload,
  type AnalysisPreferencesInput,
  type StructuredField,
} from './src/utils/voxsightLogic.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ANALYSIS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Short clear headline summarizing what was detected (4-8 words).',
    },
    spokenSummary: {
      type: 'string',
      description:
        'Plain-language description meant to be read aloud by a screen reader or speech synthesizer. No markdown, asterisks, or bullet symbols.',
    },
    detailedDescription: {
      type: 'string',
      description:
        'Thorough accessible visual breakdown organized into short clear sentences for blind and low-vision users.',
    },
    confidenceNote: {
      type: 'string',
      description:
        'Honest note on visibility, blur, lighting, glare, or uncertainty. Explicitly state if any text or label could not be read reliably.',
    },
    warnings: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Important safety hazards, obstacle cautions, allergen matches, or medicine warning reminders.',
    },
    detectedItems: {
      type: 'array',
      items: { type: 'string' },
      description: 'Concise list of key objects, products, bills, or colors identified.',
    },
    structuredFields: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          value: { type: 'string' },
        },
        required: ['label', 'value'],
      },
      description:
        'Key extracted facts (e.g., Brand, Price, Expiry Date, Dosage, Active Ingredient, Denomination, Primary Color).',
    },
  },
  required: [
    'title',
    'spokenSummary',
    'detailedDescription',
    'confidenceNote',
    'warnings',
    'detectedItems',
    'structuredFields',
  ],
};

function sanitizePreferences(raw: unknown): AnalysisPreferencesInput {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const verbosity =
    input.verbosity === 'concise' || input.verbosity === 'balanced' || input.verbosity === 'detailed'
      ? input.verbosity
      : 'balanced';
  const readingPriority =
    input.readingPriority === 'safety' ||
    input.readingPriority === 'text' ||
    input.readingPriority === 'objects'
      ? input.readingPriority
      : 'safety';
  const preferredCurrency =
    typeof input.preferredCurrency === 'string' && input.preferredCurrency.trim().length <= 10
      ? input.preferredCurrency.trim().toUpperCase()
      : 'USD';
  const allergenAlerts = Array.isArray(input.allergenAlerts)
    ? input.allergenAlerts
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim().slice(0, 40))
        .slice(0, 20)
    : [];
  const describeColors = typeof input.describeColors === 'boolean' ? input.describeColors : true;

  return {
    verbosity,
    readingPriority,
    preferredCurrency,
    allergenAlerts,
    describeColors,
  };
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const statusMatch =
    (err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 0) ||
    (rawMessage.includes('429') || rawMessage.includes('RESOURCE_EXHAUSTED')
      ? 429
      : rawMessage.includes('403') || rawMessage.includes('PERMISSION_DENIED')
        ? 403
        : rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('400')
          ? 400
          : 500);

  if (statusMatch === 429) {
    return {
      status: 429,
      message: 'The vision service reached its request limit. Please wait a moment and try again.',
    };
  }
  if (statusMatch === 403 || statusMatch === 401 || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'The server vision key is invalid or unauthorized. Please check Settings > Secrets in AI Studio.',
    };
  }
  if (statusMatch === 400) {
    return {
      status: 400,
      message: 'The image could not be processed. Please try a clearer JPEG, PNG, or WebP photo.',
    };
  }
  return {
    status: 502,
    message: 'Unable to reach the visual analysis service right now. Please try again.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
      model: 'gemini-helium',
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        res.status(503).json({
          error:
            'Server visual analysis is not configured because GEMINI_API_KEY is missing. Add it in Settings > Secrets to enable live AI recognition.',
        });
        return;
      }

      const body = req.body ?? {};
      const { mode, imageBase64, mimeType, question, preferences } = body;

      if (!isValidVisionMode(mode)) {
        res.status(400).json({ error: 'Invalid visual assistant mode requested.' });
        return;
      }

      const imageCheck = validateImagePayload(imageBase64, mimeType);
      if (!imageCheck.valid) {
        res.status(400).json({ error: imageCheck.error });
        return;
      }

      const cleanQuestion =
        typeof question === 'string' ? question.trim().slice(0, 500) : undefined;
      const safePrefs = sanitizePreferences(preferences);
      const promptText = buildAnalysisPrompt(mode, safePrefs, cleanQuestion);

      const systemInstruction = [
        'You are VOXSIGHT, an honest, calm, precise visual assistant for blind and low-vision users.',
        'Never invent, guess, or hallucinate text, prices, medicine dosages, expiry dates, or currency denominations.',
        'If an image is blurry, dark, cropped, or unreadable, state that plainly in confidenceNote and spokenSummary.',
        'Use spatial clock-face or left/center/right guidance when describing surroundings.',
        'For medicine labels, always include a brief safety reminder to verify critical dosage with a pharmacist or prescriber.',
        'Return only valid JSON conforming to the requested schema. Do not include markdown syntax in spokenSummary.',
      ].join(' ');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'low',
        },
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: imageBase64,
          },
          {
            type: 'text',
            text: promptText,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANALYSIS_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'The vision model returned an empty response. Please capture the image again.',
        });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({
          error: 'Received an unexpected format from the visual analysis service. Please retry.',
        });
        return;
      }

      const structuredFields: StructuredField[] = Array.isArray(parsed.structuredFields)
        ? parsed.structuredFields
            .filter(
              (f): f is { label: string; value: string } =>
                Boolean(f) &&
                typeof f === 'object' &&
                typeof (f as { label?: unknown }).label === 'string' &&
                typeof (f as { value?: unknown }).value === 'string'
            )
            .map((f) => ({ label: f.label.trim(), value: f.value.trim() }))
            .filter((f) => f.label && f.value)
        : [];

      res.json({
        mode,
        model: 'gemini-helium',
        analyzedAt: new Date().toISOString(),
        title: typeof parsed.title === 'string' ? parsed.title.trim() : 'Visual analysis complete',
        spokenSummary:
          typeof parsed.spokenSummary === 'string'
            ? parsed.spokenSummary.trim()
            : 'Analysis completed, though no summary text was returned.',
        detailedDescription:
          typeof parsed.detailedDescription === 'string' ? parsed.detailedDescription.trim() : '',
        confidenceNote:
          typeof parsed.confidenceNote === 'string' ? parsed.confidenceNote.trim() : '',
        warnings: Array.isArray(parsed.warnings)
          ? parsed.warnings.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
          : [],
        detectedItems: Array.isArray(parsed.detectedItems)
          ? parsed.detectedItems.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          : [],
        structuredFields,
      });
    } catch (err) {
      console.error('VOXSIGHT /api/analyze error:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname);
    const publicDir = fs.existsSync(path.join(distPath, 'index.html'))
      ? distPath
      : path.resolve(__dirname, 'dist');
    app.use(express.static(publicDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(publicDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VOXSIGHT server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VOXSIGHT server:', err);
  process.exit(1);
});
