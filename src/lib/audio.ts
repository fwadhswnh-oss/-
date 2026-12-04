import type { DialectId } from '../engine/types';

let audioCtx: AudioContext | null = null;
let activeAudioEl: HTMLAudioElement | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      audioCtx = new Ctor();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function beep(freq: number, durationSec: number, type: OscillatorType = 'sine', gainVal = 0.08) {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  gain.gain.setValueAtTime(gainVal, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + durationSec);
}

export const soundFx = {
  muted: false,
  tick() {
    if (this.muted) return;
    beep(660, 0.05, 'triangle', 0.05);
  },
  phaseStart() {
    if (this.muted) return;
    beep(523.25, 0.1, 'sine', 0.08);
    setTimeout(() => beep(659.25, 0.14, 'sine', 0.08), 90);
  },
  trapBuzz() {
    if (this.muted) return;
    beep(220, 0.18, 'sawtooth', 0.07);
    setTimeout(() => beep(175, 0.24, 'sawtooth', 0.07), 140);
  },
  victory() {
    if (this.muted) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((note, idx) => {
      setTimeout(() => beep(note, 0.18, 'triangle', 0.08), idx * 95);
    });
  },
};

export function stopHostSpeech() {
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function speakHostLine(
  text: string,
  dialect: DialectId,
  preferGeminiTts = true,
): Promise<void> {
  if (soundFx.muted || !text.trim()) return;
  stopHostSpeech();

  if (preferGeminiTts) {
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, dialect }),
      });
      if (res.ok) {
        const json = (await res.json()) as { ok?: boolean; audioBase64?: string };
        if (json.ok && json.audioBase64) {
          const audio = new Audio(`data:audio/wav;base64,${json.audioBase64}`);
          activeAudioEl = audio;
          await audio.play();
          return;
        }
      }
    } catch {
      // Fallback smoothly to browser SpeechSynthesis
    }
  }

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = dialect === 'egyptian' ? 'ar-EG' : 'ar-SA';
    utter.rate = 1.03;
    window.speechSynthesis.speak(utter);
  }
}
