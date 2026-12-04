export interface SpeechCaptureHandle {
  stop: () => void;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

export function isWebSpeechSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startArabicSpeechRecognition(callbacks: {
  onTranscript: (text: string, hesitationCount: number) => void;
  onError?: (reason: string) => void;
  onEnd?: () => void;
}): SpeechCaptureHandle | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    callbacks.onError?.('متصفحك لا يدعم التحويل الصوتي الفوري — يمكنك الكتابة مباشرة.');
    return null;
  }

  const rec = new Ctor();
  rec.lang = 'ar-SA';
  rec.continuous = true;
  rec.interimResults = true;

  let lastResultAt = Date.now();
  let hesitationCount = 0;

  rec.onresult = (ev) => {
    const now = Date.now();
    if (now - lastResultAt > 2400) {
      hesitationCount += 1;
    }
    lastResultAt = now;

    const parts: string[] = [];
    for (let i = 0; i < ev.results.length; i++) {
      const item = ev.results[i];
      if (item && item[0]?.transcript) {
        parts.push(item[0].transcript.trim());
      }
    }
    callbacks.onTranscript(parts.join(' ').trim(), hesitationCount);
  };

  rec.onerror = (ev) => {
    callbacks.onError?.(
      ev.error === 'not-allowed'
        ? 'تم رفض إذن الميكروفون. فعّله من المتصفح أو اكتب نصياً.'
        : 'تعذر التقاط الصوت، يمكنك الإكمال كتابةً.',
    );
  };

  rec.onend = () => {
    callbacks.onEnd?.();
  };

  rec.start();

  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        // ignore if already stopped
      }
    },
  };
}
