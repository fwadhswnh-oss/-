import React, { useState } from 'react';
import { Volume2, VolumeX, Loader2 } from 'lucide-react';
import { speakHostLine, stopHostSpeech } from '../lib/audio';
import type { DialectId } from '../engine/types';

interface HostBannerProps {
  comment?: string;
  dialect: DialectId;
  isAiBusy?: boolean;
  busyText?: string;
  accentColor?: string;
}

const DIALECT_LABELS: Record<DialectId, string> = {
  khaliji: 'خليجي',
  shami: 'شامي',
  egyptian: 'مصري',
  msa: 'فصحى مبسطة',
};

export const HostBanner: React.FC<HostBannerProps> = ({
  comment,
  dialect,
  isAiBusy = false,
  busyText = 'المقدّم يفكر...',
}) => {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const handleSpeak = async () => {
    if (isSpeaking) {
      stopHostSpeech();
      setIsSpeaking(false);
      return;
    }
    if (!comment) return;
    setIsSpeaking(true);
    try {
      await speakHostLine(comment, dialect, true);
    } finally {
      setIsSpeaking(false);
    }
  };

  return (
    <section
      aria-label="تعليق مقدّم البرنامج"
      className="bg-[#141923] border border-white/10 rounded-2xl p-4 flex items-center gap-4"
    >
      <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#1C2333] border border-amber-500/25 shrink-0 flex items-center justify-center">
        {!imgFailed ? (
          <img
            src="/src/assets/images/host_avatar_stage_1796249365203.jpg"
            alt="مقدّم البرنامج الذكي"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="text-lg font-bold text-amber-400">غ</span>
        )}
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-semibold text-amber-400">مقدّم البرنامج</span>
          <span aria-hidden="true">·</span>
          <span>اللهجة: {DIALECT_LABELS[dialect]}</span>
        </div>

        {isAiBusy ? (
          <div className="flex items-center gap-2 text-sm text-amber-300 font-medium">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>{busyText}</span>
          </div>
        ) : (
          <p className="text-sm sm:text-base text-slate-100 leading-relaxed">
            {comment || 'أهلاً بكم! استعدوا للجولة القادمة.'}
          </p>
        )}
      </div>

      {comment && !isAiBusy && (
        <button
          type="button"
          onClick={handleSpeak}
          aria-label={isSpeaking ? 'إيقاف صوت المقدّم' : 'استماع لصوت المقدّم'}
          className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 border border-white/10 text-slate-200 hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
        >
          {isSpeaking ? <VolumeX className="w-5 h-5 text-rose-400" /> : <Volume2 className="w-5 h-5 text-amber-400" />}
        </button>
      )}
    </section>
  );
};
