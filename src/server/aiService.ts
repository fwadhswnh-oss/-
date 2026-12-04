import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  AI_TEMPLATES,
  DIALECT_PERSONAS,
  type AiRequestType,
  type DialectId,
} from './prompts';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const UNSAFE_PATTERNS: RegExp[] = [
  /كفر|إلحاد|عنصري|قبيح الشكل|غبي|أحمق|تافه/i,
];

const STRICT_FAMILY_PATTERNS: RegExp[] = [
  ...UNSAFE_PATTERNS,
  /شتيمة|سب|مخدرات|خمر|قمار/i,
];

function passesSafetyFilter(payload: unknown, familyMode: boolean): boolean {
  const serialized = JSON.stringify(payload);
  const patterns = familyMode ? STRICT_FAMILY_PATTERNS : UNSAFE_PATTERNS;
  return !patterns.some((rx) => rx.test(serialized));
}

export interface GenerateContext {
  dialect?: DialectId;
  familyMode?: boolean;
  roundMemory?: string[];
  [key: string]: unknown;
}

export async function generateStructuredAI<T = Record<string, unknown>>(
  type: AiRequestType,
  context: GenerateContext,
): Promise<T> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }

  const template = AI_TEMPLATES[type];
  if (!template) {
    throw new Error(`UNKNOWN_AI_TEMPLATE: ${type}`);
  }

  const dialect: DialectId = context.dialect && DIALECT_PERSONAS[context.dialect]
    ? context.dialect
    : 'khaliji';
  const familyMode = Boolean(context.familyMode);

  const systemInstruction = [
    DIALECT_PERSONAS[dialect],
    'أنت تعمل داخل منصة ألعاب جماعية عائلية وودية اسمها "غرفة".',
    'قواعد صارمة: لا تسخر أبداً من الدين أو العرق أو الجنسية أو المظهر أو الأسماء الشخصية. السخرية لطيفة وموجهة للأداء والمواقف فقط.',
    familyMode
      ? 'الوضع العائلي مفعّل: التزم بمحتوى نظيف 100% مناسب للأطفال والعائلات المحافظة.'
      : 'اجعل المزاح ذكياً ومهذباً وممتعاً للأصدقاء.',
    'التزم حرفياً بصيغة JSON المطلوبة في responseSchema.',
  ].join('\n');

  const prompt = template.buildPrompt(context);
  const maxAttempts = 3; // 1 initial attempt + 2 retries
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents:
          attempt === 1
            ? prompt
            : `${prompt}\nتنبيه: المحاولة السابقة لم تطابق البنية المطلوبة. التزم بكل الحقول الإلزامية في JSON بدقة.`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: template.schema,
          thinkingConfig: {
            thinkingLevel: template.useStrongReasoning
              ? ThinkingLevel.HIGH
              : ThinkingLevel.LOW,
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText);

      if (!template.validate(parsed)) {
        throw new Error(`SCHEMA_VALIDATION_FAILED on ${type}`);
      }

      if (!passesSafetyFilter(parsed, familyMode)) {
        throw new Error(`SAFETY_FILTER_TRIGGERED on ${type}`);
      }

      return parsed as T;
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 250 * attempt));
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('AI_GENERATION_FAILED_AFTER_RETRIES');
}

export async function generateHostSpeechWav(
  text: string,
  dialect: DialectId,
): Promise<string | null> {
  if (!process.env.GEMINI_API_KEY) {
    return null;
  }
  const clean = text.trim().slice(0, 320);
  if (!clean) return null;

  const styleMap: Record<DialectId, string> = {
    khaliji: 'Cheerful, energetic Gulf Arabic game show host',
    shami: 'Warm, witty Levantine Arabic game show host',
    egyptian: 'Playful, expressive Egyptian Arabic game show host',
    msa: 'Clear, upbeat Modern Standard Arabic presenter',
  };

  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: clean,
            speechMetadata: {
              style: styleMap[dialect] || styleMap.khaliji,
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Puck' },
        },
      },
    },
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  return base64Audio ?? null;
}
