import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { generateHostSpeechWav, generateStructuredAI } from './src/server/aiService';
import type { AiRequestType, DialectId } from './src/server/prompts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_TYPES = new Set<AiRequestType>([
  'host_comment',
  'liar_setup',
  'liar_analyze',
  'traitor_setup',
  'traitor_clues',
  'trial_setup',
  'trial_verdict',
  'spy_setup',
  'forbidden_setup',
  'meme_setup',
]);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/ai/generate', async (req, res) => {
    try {
      const body = req.body as { type?: unknown; context?: unknown };
      const type = body?.type;
      if (typeof type !== 'string' || !ALLOWED_TYPES.has(type as AiRequestType)) {
        res.status(400).json({ error: 'نوع طلب الذكاء الاصطناعي غير صالح.' });
        return;
      }

      const context =
        body?.context && typeof body.context === 'object' && !Array.isArray(body.context)
          ? (body.context as Record<string, unknown>)
          : {};

      const data = await generateStructuredAI(type as AiRequestType, context);
      res.json({ ok: true, data });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI_ERROR';
      console.error('[/api/ai/generate]', msg);
      const status = msg.includes('GEMINI_API_KEY_MISSING') ? 503 : 500;
      res.status(status).json({
        ok: false,
        error:
          status === 503
            ? 'مفتاح GEMINI_API_KEY غير متوفر على الخادم.'
            : 'تعذّر توليد رد المقدّم الذكي حالياً، حاول مرة أخرى.',
      });
    }
  });

  app.post('/api/ai/tts', async (req, res) => {
    try {
      const body = req.body as { text?: unknown; dialect?: unknown };
      const text = typeof body?.text === 'string' ? body.text.trim() : '';
      const dialect =
        typeof body?.dialect === 'string' &&
        ['khaliji', 'shami', 'egyptian', 'msa'].includes(body.dialect)
          ? (body.dialect as DialectId)
          : 'khaliji';

      if (!text) {
        res.status(400).json({ error: 'النص مطلوب.' });
        return;
      }

      const audioBase64 = await generateHostSpeechWav(text, dialect);
      if (!audioBase64) {
        res.status(503).json({ error: 'خدمة الصوت غير متاحة حالياً.' });
        return;
      }
      res.json({ ok: true, audioBase64, mimeType: 'audio/wav' });
    } catch (err) {
      console.error('[/api/ai/tts]', err);
      res.status(500).json({ ok: false, error: 'تعذّر توليد صوت المقدّم.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        if (url.startsWith('/api/')) {
          next();
          return;
        }
        const indexHtml = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(url, indexHtml);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Ghurfa server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
