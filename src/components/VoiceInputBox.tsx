import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, ShieldCheck } from 'lucide-react';
import { isWebSpeechSupported, startArabicSpeechRecognition, type SpeechCaptureHandle } from '../lib/speech';

interface VoiceInputBoxProps {
  placeholder: string;
  submitLabel: string;
  maxLength?: number;
  allowVoice?: boolean;
  onSubmit: (payload: { text: string; hesitationCount: number; durationSec: number }) => Promise<void> | void;
  disabled?: boolean;
  warningText?: string;
  onTextChange?: (val: string) => void;
}

export const VoiceInputBox: React.FC<VoiceInputBoxProps> = ({
  placeholder,
  submitLabel,
  maxLength = 350,
  allowVoice = true,
  onSubmit,
  disabled = false,
  warningText,
  onTextChange,
}) => {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [hesitations, setHesitations] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const captureRef = useRef<SpeechCaptureHandle | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const voiceSupported = allowVoice && isWebSpeechSupported();

  useEffect(() => {
    startedAtRef.current = Date.now();
    return () => {
      captureRef.current?.stop();
    };
  }, []);

  const updateText = (val: string) => {
    const clipped = val.slice(0, maxLength);
    setText(clipped);
    onTextChange?.(clipped);
  };

  const toggleMic = () => {
    if (listening) {
      captureRef.current?.stop();
      setListening(false);
      return;
    }
    setSpeechError(null);
    const handle = startArabicSpeechRecognition({
      onTranscript: (transcript, hCount) => {
        updateText(transcript);
        setHesitations(hCount);
      },
      onError: (msg) => {
        setSpeechError(msg);
        setListening(false);
      },
      onEnd: () => {
        setListening(false);
      },
    });
    if (handle) {
      captureRef.current = handle;
      setListening(true);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || disabled || submitting) return;
    if (listening) {
      captureRef.current?.stop();
      setListening(false);
    }
    setSubmitting(true);
    try {
      const durationSec = Math.max(2, Math.round((Date.now() - startedAtRef.current) / 1000));
      await onSubmit({ text: clean, hesitationCount: hesitations, durationSec });
      setText('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSend} className="space-y-3">
      {warningText && (
        <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2">
          {warningText}
        </p>
      )}

      <div className="relative">
        <textarea
          value={text}
          onChange={(e) => updateText(e.target.value)}
          placeholder={placeholder}
          disabled={disabled || submitting}
          rows={3}
          maxLength={maxLength}
          className="w-full rounded-2xl bg-[#0B0E14] border border-white/15 px-4 py-3 text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 resize-none"
        />
        <span className="absolute bottom-2.5 left-3 text-xs font-mono-num text-slate-500">
          {text.length}/{maxLength}
        </span>
      </div>

      {speechError && <p className="text-xs text-amber-300">{speechError}</p>}

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        {voiceSupported && (
          <button
            type="button"
            onClick={toggleMic}
            disabled={disabled || submitting}
            className={`min-h-[48px] px-4 rounded-xl border font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              listening
                ? 'bg-rose-500/20 border-rose-500 text-rose-200'
                : 'bg-[#1C2333] border-white/10 text-slate-200 hover:bg-white/10'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-amber-400" />}
            <span>{listening ? 'إيقاف الميكروفون' : 'تحدّث بالعربية'}</span>
          </button>
        )}

        <button
          type="submit"
          disabled={disabled || submitting || !text.trim()}
          className="flex-1 min-h-[48px] px-5 rounded-xl bg-amber-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 hover:bg-amber-400 disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap transition-colors"
        >
          <Send className="w-4 h-4" />
          <span>{submitting ? 'جاري الإرسال...' : submitLabel}</span>
        </button>
      </div>

      {allowVoice && (
        <p className="flex items-center gap-1.5 text-xs text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>لا يُخزَّن أي تسجيل صوتي؛ يُحوَّل الكلام لنص داخل متصفحك فقط.</span>
        </p>
      )}
    </form>
  );
};
