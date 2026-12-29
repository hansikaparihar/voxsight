import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  buildAnalysisPrompt,
  buildFollowUpPrompt,
  buildLiveFramePrompt,
  isValidVisionMode,
  splitTextIntoAudioChunks,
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

// Dedicated v1beta client for Gemini 3.8 TTS (gemini-3.8-flash-lite-tts) — required on SDK 3.0+.
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ALLOWED_NEURAL_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
const LIVE_FAST_MODEL = 'gemini-3.5-flash-lite';
const DEEP_REASONING_MODEL = 'gemini-helium';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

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
        'Plain-language description meant to be read aloud. No markdown, asterisks, or bullet symbols.',
    },
    detailedDescription: {
      type: 'string',
      description: 'Detailed accessible description in short, clear sentences.',
    },
    confidenceNote: {
      type: 'string',
      description:
        'Honest note on image sharpness, lighting, glare, cropping, or uncertainty. Explicitly state if text, price, or currency denomination could not be verified.',
    },
    warnings: {
      type: 'array',
      items: { type: 'string' },
      description: 'Important allergen matches, medicine reminders, or uncertainty cautions.',
    },
    detectedItems: {
      type: 'array',
      items: { type: 'string' },
      description: 'Concise list of key objects, clothing items, products, or denominations visible.',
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
      description: 'Extracted facts such as Brand, Price, Expiry Date, Dosage, Colours, Denomination, Barcode.',
    },
    textChunks: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Short listenable sections of extracted text or key details so the user can step through and repeat one section at a time.',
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
    'textChunks',
  ],
};

const FOLLOWUP_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    answer: {
      type: 'string',
      description: 'Clear grounded answer based strictly on the attached image. No markdown.',
    },
    supportedByImage: {
      type: 'boolean',
      description: 'True only if the attached image clearly shows enough evidence to answer.',
    },
    confidenceNote: {
      type: 'string',
      description: 'Short note about any uncertainty, blur, or missing view in the image.',
    },
  },
  required: ['answer', 'supportedByImage', 'confidenceNote'],
};

const LIVE_FRAME_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    sceneSummary: {
      type: 'string',
      description: 'Concise audio-ready summary of what is clearly visible in this frame. No markdown.',
    },
    detectedItems: {
      type: 'array',
      items: { type: 'string' },
      description: 'Short names of clearly visible objects, text labels, or garments.',
    },
    hasMeaningfulChange: {
      type: 'boolean',
      description: 'True only if a noticeable real-world change occurred compared to the previous summary.',
    },
    changeDescription: {
      type: 'string',
      description: 'Short spoken description of only changes supported by visual evidence, or empty string.',
    },
    confidenceNote: {
      type: 'string',
      description: 'Brief note if lighting, blur, or angle limits visibility.',
    },
    warnings: {
      type: 'array',
      items: { type: 'string' },
      description: 'Any visible caution or medicine/currency uncertainty note.',
    },
  },
  required: [
    'sceneSummary',
    'detectedItems',
    'hasMeaningfulChange',
    'changeDescription',
    'confidenceNote',
    'warnings',
  ],
};

function sanitizePreferences(raw: unknown): AnalysisPreferencesInput {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const language = input.language === 'hi' ? 'hi' : 'en';
  const verbosity = input.verbosity === 'concise' ? 'concise' : 'detailed';
  const readingPriority =
    input.readingPriority === 'safety' ||
    input.readingPriority === 'text' ||
    input.readingPriority === 'objects'
      ? input.readingPriority
      : 'safety';
  const cleanStringList = (val: unknown, maxLen: number) =>
    Array.isArray(val)
      ? val
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim().slice(0, maxLen))
          .slice(0, 20)
      : [];

  const detectionMode =
    input.detectionMode === 'quick' || input.detectionMode === 'detailed'
      ? input.detectionMode
      : 'balanced';

  return {
    language,
    verbosity,
    readingPriority,
    allergenAlerts: cleanStringList(input.allergenAlerts, 40),
    favoriteBrands: cleanStringList(input.favoriteBrands, 40),
    favoriteCategories: cleanStringList(input.favoriteCategories, 40),
    budgetRange: typeof input.budgetRange === 'string' ? input.budgetRange.trim().slice(0, 60) : '',
    describeColors: typeof input.describeColors === 'boolean' ? input.describeColors : true,
    nightMode: Boolean(input.nightMode),
    lowLightHint: Boolean(input.lowLightHint),
    detectionMode,
  };
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const statusCode =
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

  if (statusCode === 429) {
    return {
      status: 429,
      message: 'The vision service reached its request limit. Please wait a moment and try again.',
    };
  }
  if (statusCode === 403 || statusCode === 401 || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Server vision key is invalid or unauthorized. Check Settings > Secrets in AI Studio.',
    };
  }
  if (statusCode === 400) {
    return {
      status: 400,
      message: 'The image could not be processed. Try a clearer JPEG, PNG, or WebP photo.',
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
    const aiConfigured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
    res.json({
      ok: true,
      aiConfigured,
      model: DEEP_REASONING_MODEL,
      liveModel: LIVE_FAST_MODEL,
      ttsModel: TTS_MODEL,
      ttsAvailable: aiConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        res.status(503).json({
          error:
            'Server visual analysis is not configured because GEMINI_API_KEY is missing. Add it in Settings > Secrets.',
        });
        return;
      }

      const body = req.body ?? {};
      const { mode, imageBase64, mimeType, question, barcodeValue, preferences } = body;

      if (!isValidVisionMode(mode)) {
        res.status(400).json({ error: 'Invalid visual assistant mode requested.' });
        return;
      }

      const imageCheck = validateImagePayload(imageBase64, mimeType);
      if (!imageCheck.valid) {
        res.status(400).json({ error: imageCheck.error });
        return;
      }

      const cleanQuestion = typeof question === 'string' ? question.trim().slice(0, 500) : undefined;
      const cleanBarcode =
        typeof barcodeValue === 'string' ? barcodeValue.trim().slice(0, 128) : undefined;
      const safePrefs = sanitizePreferences(preferences);

      const promptText = buildAnalysisPrompt(mode, safePrefs, {
        customQuestion: cleanQuestion,
        barcodeValue: cleanBarcode,
      });

      const systemInstruction = [
        'You are Pip, a calm, warm, reassuring, and honest visual companion for people who are blind or have low vision.',
        'Speak naturally in short, conversational sentences ready to be read aloud — never use robotic prefixes like "Object detected." or "Analysis complete.", excessive enthusiasm, or formal AI jargon.',
        'Never invent, guess, or hallucinate text, prices, medicine dosages, expiry dates, or Indian currency denominations.',
        'Never claim ordinary camera photos measure exact distance or provide real-time obstacle avoidance or continuous navigation.',
        'Communicate visual uncertainty clearly whenever blur, glare, folds, shadows, or cropping limit confidence.',
        safePrefs.nightMode
          ? 'NIGHT MODE ACTIVE: The user is in low light or nighttime conditions. Be extra cautious, concise, and calm. Mention poor lighting when it affects clarity, separate confidently identified objects from unclear shapes, avoid guessing, and never claim hazard detection or safe navigation.'
          : '',
        'Return only valid JSON conforming to the requested schema with no markdown symbols in spokenSummary or textChunks.',
      ]
        .filter(Boolean)
        .join(' ');

      const useFastModel =
        (mode === 'everyday' || mode === 'clothing') && safePrefs.detectionMode !== 'detailed';
      const selectedModel = useFastModel ? LIVE_FAST_MODEL : DEEP_REASONING_MODEL;
      const tGeminiStart = performance.now();

      const interaction = await ai.interactions.create({
        model: selectedModel,
        system_instruction: systemInstruction,
        ...(selectedModel === DEEP_REASONING_MODEL ? { generation_config: { thinking_level: 'low' as const } } : {}),
        input: [
          { type: 'image', mime_type: mimeType, data: imageBase64 },
          { type: 'text', text: promptText },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANALYSIS_RESPONSE_SCHEMA,
        },
        store: false,
      });
      const geminiMs = Math.round(performance.now() - tGeminiStart);

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Vision model returned an empty response. Please try again.' });
        return;
      }

      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        res.status(502).json({ error: 'Unexpected response format from visual analysis service.' });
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

      const spokenSummary =
        typeof parsed.spokenSummary === 'string' ? parsed.spokenSummary.trim() : '';
      const detailedDescription =
        typeof parsed.detailedDescription === 'string' ? parsed.detailedDescription.trim() : '';

      const rawChunks = Array.isArray(parsed.textChunks)
        ? parsed.textChunks
            .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
            .map((c) => c.trim())
        : [];

      const textChunks =
        rawChunks.length > 0
          ? rawChunks
          : splitTextIntoAudioChunks(detailedDescription || spokenSummary);

      res.json({
        mode,
        language: safePrefs.language,
        model: selectedModel,
        analyzedAt: new Date().toISOString(),
        title: typeof parsed.title === 'string' ? parsed.title.trim() : 'Visual analysis complete',
        spokenSummary,
        detailedDescription,
        confidenceNote:
          typeof parsed.confidenceNote === 'string' ? parsed.confidenceNote.trim() : '',
        warnings: Array.isArray(parsed.warnings)
          ? parsed.warnings.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
          : [],
        detectedItems: Array.isArray(parsed.detectedItems)
          ? parsed.detectedItems.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          : [],
        structuredFields,
        textChunks,
        barcodeValue: cleanBarcode,
        serverTiming: { geminiMs, model: selectedModel },
      });
    } catch (err) {
      console.error('VOXSIGHT /api/analyze error:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/followup', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        res.status(503).json({
          error: 'Follow-up Q&A requires GEMINI_API_KEY configured on the server.',
        });
        return;
      }

      const body = req.body ?? {};
      const { imageBase64, mimeType, question, history, preferences } = body;

      const imageCheck = validateImagePayload(imageBase64, mimeType);
      if (!imageCheck.valid) {
        res.status(400).json({ error: imageCheck.error });
        return;
      }

      const cleanQuestion = typeof question === 'string' ? question.trim().slice(0, 500) : '';
      if (!cleanQuestion) {
        res.status(400).json({ error: 'Please provide a follow-up question.' });
        return;
      }

      const safeHistory = Array.isArray(history)
        ? history
            .filter(
              (m): m is { role: 'user' | 'assistant'; text: string } =>
                Boolean(m) &&
                typeof m === 'object' &&
                (m.role === 'user' || m.role === 'assistant') &&
                typeof m.text === 'string'
            )
            .map((m) => ({ role: m.role, text: m.text.slice(0, 800) }))
            .slice(-6)
        : [];

      const safePrefs = sanitizePreferences(preferences);
      const promptText = buildFollowUpPrompt(cleanQuestion, safePrefs, safeHistory);

      const interaction = await ai.interactions.create({
        model: LIVE_FAST_MODEL,
        system_instruction: safePrefs.nightMode
          ? 'You are Pip, a calm, warm visual companion answering a follow-up question in Night Mode (low-light caution). Be concise, conversational, and honest. State gently when dim light or blur limits visibility, and never guess or claim exact distances or safe navigation.'
          : 'You are Pip, a calm, warm visual companion answering a follow-up question about the single attached image. Speak naturally and concisely. Only state facts supported by the image. If something is unclear, say so gently and offer to take a closer look if helpful.',
        input: [
          { type: 'image', mime_type: mimeType, data: imageBase64 },
          { type: 'text', text: promptText },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: FOLLOWUP_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'No response received for your follow-up question.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        answer?: unknown;
        supportedByImage?: unknown;
        confidenceNote?: unknown;
      };

      res.json({
        answer: typeof parsed.answer === 'string' ? parsed.answer.trim() : '',
        supportedByImage: Boolean(parsed.supportedByImage),
        confidenceNote:
          typeof parsed.confidenceNote === 'string' ? parsed.confidenceNote.trim() : '',
      });
    } catch (err) {
      console.error('VOXSIGHT /api/followup error:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/live-analyze', async (req, res) => {
    const tRequestStart = performance.now();
    let clientDisconnected = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
      }
    });

    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        res.status(503).json({
          error: 'Live visual analysis requires GEMINI_API_KEY configured on the server.',
        });
        return;
      }

      const body = req.body ?? {};
      const {
        mode,
        imageBase64,
        mimeType,
        previousSceneSummary,
        previousDetectedItems,
        localDetections,
        recentHistory,
        question,
        preferences,
      } = body;

      if (!isValidVisionMode(mode)) {
        res.status(400).json({ error: 'Invalid visual mode for live frame analysis.' });
        return;
      }

      const imageCheck = validateImagePayload(imageBase64, mimeType);
      if (!imageCheck.valid) {
        res.status(400).json({ error: imageCheck.error });
        return;
      }

      const safePrefs = sanitizePreferences(preferences);
      const prevSummary =
        typeof previousSceneSummary === 'string'
          ? previousSceneSummary.trim().slice(0, 360)
          : undefined;
      const prevItems = Array.isArray(previousDetectedItems)
        ? previousDetectedItems
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim().slice(0, 40))
            .slice(0, 14)
        : undefined;
      const safeLocalDetections = Array.isArray(localDetections)
        ? localDetections
            .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            .map((item) => item.trim().slice(0, 40))
            .slice(0, 8)
        : undefined;
      const safeHistory =
        typeof recentHistory === 'string' ? recentHistory.trim().slice(0, 700) : undefined;
      const cleanQuestion =
        typeof question === 'string' ? question.trim().slice(0, 360) : undefined;

      const promptText = buildLiveFramePrompt({
        mode,
        prefs: safePrefs,
        previousSceneSummary: prevSummary,
        previousDetectedItems: prevItems,
        localDetections: safeLocalDetections,
        recentHistory: safeHistory,
        question: cleanQuestion,
      });

      // Use fast minimal-thinking gemini-3.5-flash-lite for real-time responsiveness.
      const liveModel = LIVE_FAST_MODEL;
      const tGeminiStart = performance.now();

      const interaction = await ai.interactions.create({
        model: liveModel,
        system_instruction: safePrefs.nightMode
          ? 'You are Pip, a calm, warm visual companion analysing a single frame in Night Mode (low-light caution). Use natural, reassuring language without robotic prefixes. Mention poor lighting whenever it affects clarity, separate confidently identified items from unclear shapes, avoid guessing, and never claim exact distance or collision avoidance.'
          : 'You are Pip, a calm, warm, reassuring visual companion analysing a single camera frame. Speak naturally and concisely like a thoughtful assistant — never use robotic phrases like "Object detected." or "Analysis complete." Never invent items, text, colours, prices, or exact distances.',
        input: [
          { type: 'image', mime_type: mimeType, data: imageBase64 },
          { type: 'text', text: promptText },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: LIVE_FRAME_RESPONSE_SCHEMA,
        },
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });
      const geminiMs = Math.round(performance.now() - tGeminiStart);

      if (clientDisconnected || res.writableEnded) {
        return;
      }

      const tParseStart = performance.now();
      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty response from live frame analysis service.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        sceneSummary?: unknown;
        detectedItems?: unknown;
        hasMeaningfulChange?: unknown;
        changeDescription?: unknown;
        confidenceNote?: unknown;
        warnings?: unknown;
      };
      const parseMs = Math.round(performance.now() - tParseStart);
      const totalServerMs = Math.round(performance.now() - tRequestStart);

      const isFirstSnapshot = !prevSummary;
      const hasMeaningfulChange = isFirstSnapshot || Boolean(parsed.hasMeaningfulChange);
      const shouldSpeak = Boolean(cleanQuestion) || isFirstSnapshot || hasMeaningfulChange;

      res.json({
        mode,
        model: liveModel,
        analyzedAt: new Date().toISOString(),
        sceneSummary:
          typeof parsed.sceneSummary === 'string' ? parsed.sceneSummary.trim() : '',
        detectedItems: Array.isArray(parsed.detectedItems)
          ? parsed.detectedItems.filter((i): i is string => typeof i === 'string' && i.trim().length > 0)
          : [],
        hasMeaningfulChange,
        changeDescription:
          typeof parsed.changeDescription === 'string' ? parsed.changeDescription.trim() : '',
        confidenceNote:
          typeof parsed.confidenceNote === 'string' ? parsed.confidenceNote.trim() : '',
        warnings: Array.isArray(parsed.warnings)
          ? parsed.warnings.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
          : [],
        shouldSpeak,
        serverTiming: { geminiMs, parseMs, totalServerMs, model: liveModel },
      });
    } catch (err) {
      if (clientDisconnected || res.writableEnded) {
        return;
      }
      console.error('VOXSIGHT /api/live-analyze error:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Optional Neural AI Text-to-Speech via Gemini 3.8 Flash Lite TTS (v1beta).
  // Client keeps browser SpeechSynthesis as automatic fallback on any error or offline state.
  app.post('/api/tts', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) {
        res.status(503).json({ error: 'Neural AI voice requires GEMINI_API_KEY on the server.' });
        return;
      }

      const body = req.body ?? {};
      const rawText = typeof body.text === 'string' ? body.text.trim() : '';
      if (!rawText) {
        res.status(400).json({ error: 'Missing text for speech synthesis.' });
        return;
      }
      const cleanText = rawText.slice(0, 750);
      const language = body.language === 'hi' ? 'hi-IN' : 'en-US';
      const voice =
        typeof body.voice === 'string' && ALLOWED_NEURAL_VOICES.has(body.voice)
          ? body.voice
          : 'Kore';
      const nightMode = Boolean(body.nightMode);
      const styleContext =
        body.styleContext === 'reading' ||
        body.styleContext === 'night' ||
        body.styleContext === 'shopping' ||
        body.styleContext === 'alert'
          ? body.styleContext
          : 'conversation';
      const paceHint =
        typeof body.speechRate === 'number' && body.speechRate < 0.85
          ? ' Speak slightly slower and extra clearly.'
          : typeof body.speechRate === 'number' && body.speechRate > 1.2
            ? ' Keep the delivery crisp and smoothly paced.'
            : '';

      const contextualStyle = nightMode || styleContext === 'night'
        ? 'Calm, soft, reassuring, unhurried companion speaking gently in low light.'
        : styleContext === 'reading'
          ? 'Clear, steady, natural reading voice with gentle pauses between sentences and numbers.'
          : styleContext === 'shopping'
            ? 'Helpful, concise, natural conversational voice emphasizing product names and prices clearly.'
            : styleContext === 'alert'
              ? 'Calm, attentive, steady voice delivering an important notice without sounding alarming.'
              : 'Warm, calm, natural, conversational personal assistant. Gentle pacing, never robotic or overly excited.';

      const stylePrompt =
        typeof body.style === 'string' && body.style.trim()
          ? body.style.trim().slice(0, 140)
          : `${contextualStyle}${paceHint}`.slice(0, 180);

      const t0 = performance.now();
      const interaction = await audioAi.interactions.create({
        model: TTS_MODEL,
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style: stylePrompt,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language,
              voice,
            },
          ],
        },
        store: false,
      });
      const ttsMs = Math.round(performance.now() - t0);

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'Neural TTS returned no audio data.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        model: TTS_MODEL,
        voice,
        ttsMs,
      });
    } catch (err) {
      console.error('VOXSIGHT /api/tts error:', err);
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
