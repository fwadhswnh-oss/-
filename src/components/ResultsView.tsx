import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Award, Check, Copy, Download, RotateCcw, Sparkles } from 'lucide-react';
import type { GameModule, MomentHighlight, Player, RoomDoc } from '../engine/types';
import { HostBanner } from './HostBanner';

interface ResultsViewProps {
  room: RoomDoc;
  game: GameModule | null;
  players: Player[];
  moments: MomentHighlight[];
  isHost: boolean;
  onReturnToLobby: () => Promise<void>;
}

export const ResultsView: React.FC<ResultsViewProps> = ({
  room,
  game,
  players,
  moments,
  isHost,
  onReturnToLobby,
}) => {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [exportingMeme, setExportingMeme] = useState(false);

  const results = room.roundResults;
  const sortedPlayers = [...players].sort((a, b) => b.score - a.score);

  const handleCopyMoments = async () => {
    const lines = [
      `ملخص جولة "${game?.name || ''}" في غرفة ${room.code}:`,
      results?.headline || '',
      ...moments.slice(0, 5).map((m) => `• ${m.text}`),
      `المتصدرون: ${sortedPlayers
        .slice(0, 3)
        .map((p, i) => `${i + 1}. ${p.name} (${p.score})`)
        .join(' | ')}`,
    ].filter(Boolean);

    await navigator.clipboard.writeText(lines.join('\n'));
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handleExportMemePng = async () => {
    if (!results?.memeExport) return;
    setExportingMeme(true);
    try {
      const { imageUrl, caption, authorName } = results.memeExport;
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = imageUrl;
      });

      const canvas = document.createElement('canvas');
      canvas.width = 960;
      canvas.height = 880;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Dark studio frame
      ctx.fillStyle = '#0B0E14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw image
      ctx.drawImage(img, 40, 40, 880, 620);

      // Caption text
      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 38px Cairo, Tajawal, sans-serif';
      ctx.textAlign = 'center';
      ctx.direction = 'rtl';
      ctx.fillText(caption, canvas.width / 2, 745, 860);

      // Author & Ghurfa credit
      ctx.fillStyle = '#F59E0B';
      ctx.font = '600 24px Tajawal, sans-serif';
      ctx.fillText(`غرفة · تأليف: ${authorName}`, canvas.width / 2, 825, 860);

      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `ghurfa-meme-${room.code}.png`;
      link.href = url;
      link.click();
    } finally {
      setExportingMeme(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="max-w-4xl mx-auto space-y-6"
      >
        <HostBanner comment={room.hostComment} dialect={room.dialect} />

        {/* Outcome Headline */}
        <section className="bg-[#141923] border border-white/10 rounded-3xl p-6 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-400">
            <Award className="w-6 h-6" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-white">
            {results?.headline || 'انتهت الجولة!'}
          </h1>
          {results?.summary && (
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl mx-auto leading-relaxed">
              {results.summary}
            </p>
          )}
          {results?.revealInfo && (
            <p className="text-sm font-bold text-amber-300 pt-1">{results.revealInfo}</p>
          )}
        </section>

        {/* Meme Export Card (Meme War winner) */}
        {results?.memeExport && (
          <section className="bg-[#141923] border border-lime-500/30 rounded-3xl p-5 space-y-4 text-center">
            <div className="max-w-md mx-auto rounded-2xl overflow-hidden bg-[#0B0E14] border border-white/10">
              <img
                src={results.memeExport.imageUrl}
                alt="الميم الفائز"
                referrerPolicy="no-referrer"
                className="w-full aspect-[4/3] object-cover"
              />
              <div className="p-4 space-y-1">
                <p className="text-lg font-bold text-white">«{results.memeExport.caption}»</p>
                <p className="text-xs text-lime-400">تأليف: {results.memeExport.authorName}</p>
              </div>
            </div>
            <button
              type="button"
              disabled={exportingMeme}
              onClick={handleExportMemePng}
              className="min-h-[48px] px-6 rounded-xl bg-lime-500 text-slate-950 font-bold text-sm inline-flex items-center gap-2 hover:bg-lime-400 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>{exportingMeme ? 'جاري التصدير...' : 'تصدير الميم كصورة PNG للمشاركة'}</span>
            </button>
          </section>
        )}

        {/* Scoreboard */}
        <section className="bg-[#141923] border border-white/10 rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold font-display text-white">جدول النقاط</h2>
            <span className="text-xs text-slate-400">الجولة {room.roundNumber}</span>
          </div>

          <ul className="divide-y divide-white/10">
            {sortedPlayers.map((p, idx) => {
              const delta = results?.scoreDeltas?.[p.uid] || 0;
              return (
                <li key={p.uid} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num text-sm font-bold text-slate-500 w-5 text-center">
                      {idx + 1}
                    </span>
                    <span className="w-10 h-10 rounded-xl bg-[#1C2333] flex items-center justify-center text-lg">
                      {p.avatar}
                    </span>
                    <span className="font-bold text-white truncate">{p.name}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {delta > 0 && (
                      <span className="font-mono-num text-xs font-bold text-emerald-400">
                        +{delta}
                      </span>
                    )}
                    <span className="font-mono-num text-lg font-extrabold text-amber-400">
                      {p.score}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Memorable Funny Moments */}
        {moments.length > 0 && (
          <section className="bg-[#141923] border border-white/10 rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold font-display text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>أطرف لحظات الغرفة</span>
              </h2>
              <button
                type="button"
                onClick={handleCopyMoments}
                className="min-h-[40px] px-3 rounded-xl bg-white/5 border border-white/10 text-xs font-medium text-slate-200 hover:bg-white/10 flex items-center gap-1.5"
              >
                {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSummary ? 'تم النسخ' : 'نسخ الملخص'}</span>
              </button>
            </div>
            <ul className="space-y-2">
              {moments.slice(0, 5).map((m) => (
                <li
                  key={m.momentId}
                  className="text-sm text-slate-300 bg-[#0B0E14] border border-white/5 rounded-xl px-3.5 py-2.5"
                >
                  {m.text}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Next Action */}
        {isHost ? (
          <button
            type="button"
            onClick={onReturnToLobby}
            className="w-full min-h-[54px] rounded-2xl bg-amber-500 text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 hover:bg-amber-400 transition-colors"
          >
            <RotateCcw className="w-5 h-5" />
            <span>جولة جديدة — اختيار لعبة أخرى</span>
          </button>
        ) : (
          <div className="rounded-2xl bg-[#141923] border border-white/10 p-4 text-center text-sm text-slate-300">
            بانتظار المضيف لبدء الجولة التالية…
          </div>
        )}
      </motion.div>
    </div>
  );
};
