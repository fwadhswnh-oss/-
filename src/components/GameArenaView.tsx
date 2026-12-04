import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FastForward,
  Mic,
  Send,
  ShieldAlert,
  UserX,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameModule, PhaseDef, Player, PlayerSecret, RoomDoc } from '../engine/types';
import { soundFx } from '../lib/audio';
import { isWebSpeechSupported, startArabicSpeechRecognition } from '../lib/speech';
import { CircularTimer } from './CircularTimer';
import { HostBanner } from './HostBanner';
import { VoiceInputBox } from './VoiceInputBox';

interface GameArenaViewProps {
  room: RoomDoc;
  game: GameModule;
  phase: PhaseDef;
  players: Player[];
  currentUid: string;
  mySecret: PlayerSecret | null;
  secondsLeft: number;
  isHost: boolean;
  isAiBusy: boolean;
  aiError: string | null;
  onSubmitAction: (type: string, payload: Record<string, unknown>) => Promise<void>;
  onAdvancePhase: () => Promise<void>;
  onTogglePlayerConnected: (uid: string, connected: boolean) => Promise<void>;
}

function normalizeArabic(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .trim()
    .toLowerCase();
}

export const GameArenaView: React.FC<GameArenaViewProps> = ({
  room,
  game,
  phase,
  players,
  currentUid,
  mySecret,
  secondsLeft,
  isHost,
  isAiBusy,
  aiError,
  onSubmitAction,
  onAdvancePhase,
  onTogglePlayerConnected,
}) => {
  const [revealSecret, setRevealSecret] = useState(true);
  const [muted, setMuted] = useState(soundFx.muted);
  const [localVoted, setLocalVoted] = useState<string | null>(null);
  const [localSubmittedPhase, setLocalSubmittedPhase] = useState<string | null>(null);

  // Voice Traitor two-question state
  const [q1, setQ1] = useState('');
  const [q2, setQ2] = useState('');
  const [qActiveMic, setQActiveMic] = useState<1 | 2 | null>(null);

  // Meme image error fallback
  const [memeImgError, setMemeImgError] = useState(false);

  const pub = room.publicState || {};
  const submittedBy = (pub.submittedBy as string[]) || [];
  const hasSubmitted = submittedBy.includes(currentUid) || localSubmittedPhase === phase.id;

  const toggleMute = () => {
    soundFx.muted = !muted;
    setMuted(!muted);
  };

  const handleVote = async (type: string, payload: Record<string, unknown>, key: string) => {
    setLocalVoted(key);
    await onSubmitAction(type, payload);
  };

  // Helper for Voice Traitor dual answer submit
  const handleTraitorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!q1.trim() && !q2.trim()) return;
    setLocalSubmittedPhase(phase.id);
    await onSubmitAction('submit_answers', { answer1: q1.trim(), answer2: q2.trim() });
  };

  const startQuestionMic = (which: 1 | 2) => {
    if (!isWebSpeechSupported()) return;
    setQActiveMic(which);
    startArabicSpeechRecognition({
      onTranscript: (text) => {
        if (which === 1) setQ1(text.slice(0, 220));
        else setQ2(text.slice(0, 220));
      },
      onEnd: () => setQActiveMic(null),
      onError: () => setQActiveMic(null),
    });
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 pb-20">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0E14]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold font-display text-base text-white truncate">
                {game.name}
              </span>
              <span className="text-xs text-slate-400 whitespace-nowrap">
                · {phase.title}
              </span>
            </div>
            <p className="text-xs text-slate-400 truncate">{phase.instruction}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'تشغيل الصوت' : 'كتم الصوت'}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <CircularTimer
              secondsLeft={secondsLeft}
              totalSeconds={phase.durationSec}
              accentColor={game.accentColor}
              size={52}
            />
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
        <HostBanner
          comment={room.hostComment}
          dialect={room.dialect}
          isAiBusy={isAiBusy}
          busyText="المقدّم يحلّل الإجابات ويجهّز التعليق..."
        />

        {aiError && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/35 px-4 py-3 text-sm text-rose-200">
            {aiError}
          </div>
        )}

        {/* Private Filtered Secret View (Owner Only) */}
        {mySecret && (
          <section
            aria-label="معلوماتك السرية"
            className="bg-[#141923] border border-amber-500/30 rounded-2xl p-4 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-amber-400">
                بطاقتك السرية · الدور: {revealSecret ? mySecret.role : 'مخفي'}
              </span>
              <button
                type="button"
                onClick={() => setRevealSecret((v) => !v)}
                className="min-h-[40px] px-3 rounded-xl bg-white/5 text-xs text-slate-300 hover:text-white flex items-center gap-1.5"
              >
                {revealSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                <span>{revealSecret ? 'إخفاء' : 'إظهار'}</span>
              </button>
            </div>
            {revealSecret ? (
              <p className="text-sm sm:text-base text-slate-100 leading-relaxed">
                {mySecret.secretText}
              </p>
            ) : (
              <p className="text-xs text-slate-500">تم إخفاء دورك السري عن الأعين القريبة.</p>
            )}
          </section>
        )}

        {/* Game-Specific Arena */}
        <section className="bg-[#141923] border border-white/10 rounded-3xl p-5 sm:p-6 space-y-5">
          {/* 1. LIAR GAME */}
          {game.id === 'liar' && (
            <>
              <div className="space-y-1">
                <span className="text-xs text-slate-400">موضوع القصة</span>
                <h2 className="text-xl font-bold font-display text-white">
                  {String(pub.topic || '')}
                </h2>
              </div>

              {phase.id === 'story' && (
                <>
                  {String(pub.storytellerId) === currentUid ? (
                    hasSubmitted ? (
                      <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 p-4 text-sm text-emerald-200 flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span>تم إرسال قصتك! المقدّم يحللها الآن…</span>
                      </div>
                    ) : (
                      <VoiceInputBox
                        placeholder="اروِ قصتك هنا بتفاصيل مقنعة أو اقرأها بصوتك..."
                        submitLabel="إرسال القصة للمقدّم"
                        onSubmit={async ({ text, hesitationCount, durationSec }) => {
                          setLocalSubmittedPhase(phase.id);
                          await onSubmitAction('submit_story', {
                            text,
                            hesitationCount,
                            durationSec,
                          });
                        }}
                      />
                    )
                  ) : (
                    <div className="rounded-2xl bg-[#0B0E14] border border-white/10 p-6 text-center space-y-2">
                      <p className="text-base font-bold text-amber-400">
                        {String(pub.storytellerName || 'الراوي')} يروي قصته الآن…
                      </p>
                      <p className="text-xs text-slate-400">
                        استعد لقراءة تحليل الشك الترفيهي ثم التصويت!
                      </p>
                    </div>
                  )}
                </>
              )}

              {phase.id === 'vote' && (
                <div className="space-y-5">
                  <div className="rounded-2xl bg-[#0B0E14] border border-white/10 p-4 space-y-2">
                    <span className="text-xs text-slate-400">
                      قصة {String(pub.storytellerName || '')}:
                    </span>
                    <p className="text-base text-slate-100 leading-relaxed">
                      «{String(pub.storyText || '')}»
                    </p>
                  </div>

                  {Boolean(pub.aiAnalysis) && (
                    <div className="rounded-2xl bg-[#1C2333] border border-amber-500/30 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-amber-400">
                          مؤشر الشك الترفيهي (للمرح فقط)
                        </span>
                        <span className="font-mono-num text-2xl font-extrabold text-amber-300">
                          {String((pub.aiAnalysis as { suspicionPercent?: number }).suspicionPercent ?? 50)}%
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-black/40 overflow-hidden">
                        <div
                          className="h-full bg-amber-500 transition-all duration-500"
                          style={{
                            width: `${Number((pub.aiAnalysis as { suspicionPercent?: number }).suspicionPercent ?? 50)}%`,
                          }}
                        />
                      </div>
                      <p className="text-xs text-slate-300">
                        عبارة مثيرة للشك: «
                        {String((pub.aiAnalysis as { clueHighlight?: string }).clueHighlight || '')}»
                      </p>
                    </div>
                  )}

                  {String(pub.storytellerId) === currentUid ? (
                    <p className="text-sm text-center text-slate-400">
                      الأصدقاء يصوّتون الآن على قصتك — حافظ على هدوئك!
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        { id: 'truth', label: 'صادق تماماً' },
                        { id: 'lie', label: 'كاذب يختلقها!' },
                      ].map((opt) => {
                        const votes = (pub.votes as Record<string, string>) || {};
                        const selected = (votes[currentUid] || localVoted) === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleVote('submit_vote', { choice: opt.id }, opt.id)}
                            className={`min-h-[56px] rounded-2xl border font-bold text-base transition-colors ${
                              selected
                                ? 'bg-amber-500 text-slate-950 border-amber-400'
                                : 'bg-[#0B0E14] text-slate-200 border-white/15 hover:border-white/35'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* 2. VOICE TRAITOR */}
          {game.id === 'voiceTraitor' && (
            <>
              <div className="space-y-1">
                <span className="text-xs text-cyan-400">سيناريو التحقيق</span>
                <h2 className="text-xl font-bold font-display text-white">
                  {String(pub.scenario || '')}
                </h2>
              </div>

              {phase.id === 'interrogation' && (
                <>
                  {hasSubmitted ? (
                    <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 p-4 text-sm text-emerald-200">
                      تم تسليم إجاباتك للمحقق الذكي ({submittedBy.length}/{players.filter((p) => p.connected).length})
                    </div>
                  ) : (
                    <form onSubmit={handleTraitorSubmit} className="space-y-4">
                      {((pub.questions as string[]) || []).map((q, idx) => (
                        <div key={idx} className="space-y-2">
                          <label className="block text-sm font-bold text-slate-200">
                            {idx + 1}. {q}
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={idx === 0 ? q1 : q2}
                              onChange={(e) =>
                                idx === 0
                                  ? setQ1(e.target.value.slice(0, 220))
                                  : setQ2(e.target.value.slice(0, 220))
                              }
                              placeholder="اكتب إجابتك أو استخدم الميكروفون..."
                              className="flex-1 min-h-[48px] rounded-xl bg-[#0B0E14] border border-white/15 px-4 text-sm text-white focus:outline-none focus:border-cyan-400"
                            />
                            {isWebSpeechSupported() && (
                              <button
                                type="button"
                                onClick={() => startQuestionMic(idx === 0 ? 1 : 2)}
                                aria-label="إجابة صوتية"
                                className={`min-h-[48px] min-w-[48px] rounded-xl border flex items-center justify-center ${
                                  qActiveMic === idx + 1
                                    ? 'bg-rose-500/20 border-rose-500 text-rose-300'
                                    : 'bg-[#1C2333] border-white/10 text-cyan-400'
                                }`}
                              >
                                <Mic className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                      <button
                        type="submit"
                        disabled={!q1.trim() && !q2.trim()}
                        className="w-full min-h-[50px] rounded-xl bg-cyan-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 hover:bg-cyan-400 disabled:opacity-45"
                      >
                        <Send className="w-4 h-4" />
                        <span>إرسال الإجابات للمحقق</span>
                      </button>
                    </form>
                  )}
                </>
              )}

              {phase.id === 'vote' && (
                <div className="space-y-4">
                  {Boolean(pub.investigatorReport) && (
                    <div className="rounded-2xl bg-cyan-500/10 border border-cyan-500/30 p-4 space-y-1">
                      <span className="text-xs font-bold text-cyan-300">
                        تقرير المحقق الذكي (للمرح فقط)
                      </span>
                      <p className="text-sm text-slate-100">
                        {String((pub.investigatorReport as { suspiciousSummary?: string }).suspiciousSummary || '')}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {Object.entries(
                      (pub.answers as Record<string, { name: string; answer1: string; answer2: string }>) || {},
                    ).map(([uid, ans]) => (
                      <div
                        key={uid}
                        className="rounded-2xl bg-[#0B0E14] border border-white/10 p-3.5 space-y-1.5"
                      >
                        <div className="font-bold text-sm text-amber-400">{ans.name}</div>
                        <p className="text-xs text-slate-300">١: {ans.answer1}</p>
                        <p className="text-xs text-slate-300">٢: {ans.answer2}</p>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs text-slate-400">صوّت على الخائن السري:</span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {players
                        .filter((p) => p.uid !== currentUid)
                        .map((p) => {
                          const votes = (pub.votes as Record<string, string>) || {};
                          const selected = (votes[currentUid] || localVoted) === p.uid;
                          return (
                            <button
                              key={p.uid}
                              type="button"
                              onClick={() =>
                                handleVote('submit_vote', { targetId: p.uid }, p.uid)
                              }
                              className={`min-h-[48px] rounded-xl border px-3 text-sm font-bold flex items-center justify-center gap-2 ${
                                selected
                                  ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                                  : 'bg-[#0B0E14] text-slate-200 border-white/15 hover:border-white/30'
                              }`}
                            >
                              <span>{p.avatar}</span>
                              <span className="truncate">{p.name}</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* 3. COMEDY TRIAL */}
          {game.id === 'comedyTrial' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-[#0B0E14] border border-purple-500/30 p-4 space-y-2">
                <span className="text-xs font-bold text-purple-400">ملف القضية</span>
                <h2 className="text-xl font-bold font-display text-white">
                  {String(pub.caseTitle || '')}
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {String(pub.caseDetails || '')}
                </p>
              </div>

              {hasSubmitted ? (
                <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 p-4 text-sm text-emerald-200">
                  استلم القاضي مرافعتك ({submittedBy.length}/{players.filter((p) => p.connected).length}).
                </div>
              ) : (
                <VoiceInputBox
                  placeholder="اكتب مرافعتك أو شهادتك الدرامية أمام القاضي..."
                  submitLabel="تقديم المرافعة للقاضي"
                  onSubmit={async ({ text }) => {
                    setLocalSubmittedPhase(phase.id);
                    await onSubmitAction('submit_plea', { text });
                  }}
                />
              )}
            </div>
          )}

          {/* 4. SPY GAME */}
          {game.id === 'spy' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold font-display text-white">
                  الفئة: <span className="text-emerald-400">{String(pub.category || '')}</span>
                </h2>
              </div>

              {phase.id === 'hints' && (
                <>
                  {hasSubmitted ? (
                    <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 p-4 text-sm text-emerald-200">
                      تم تسجيل تلميحك ({submittedBy.length}/{players.filter((p) => p.connected).length}).
                    </div>
                  ) : (
                    <VoiceInputBox
                      placeholder="اكتب تلميحاً غامضاً من كلمتين أو ثلاث..."
                      submitLabel="إرسال التلميح"
                      maxLength={120}
                      onSubmit={async ({ text }) => {
                        setLocalSubmittedPhase(phase.id);
                        await onSubmitAction('submit_hint', { text });
                      }}
                    />
                  )}
                </>
              )}

              {phase.id === 'vote_guess' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {Object.entries(
                      (pub.hints as Record<string, { name: string; text: string }>) || {},
                    ).map(([uid, item]) => (
                      <div
                        key={uid}
                        className="rounded-xl bg-[#0B0E14] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-bold text-emerald-400 shrink-0">
                          {item.name}:
                        </span>
                        <span className="text-sm text-slate-200 truncate">{item.text}</span>
                      </div>
                    ))}
                  </div>

                  {mySecret?.role === 'الجاسوس' ? (
                    <div className="space-y-2 pt-2">
                      <span className="text-xs font-bold text-amber-400">
                        أنت الجاسوس! اختر الكلمة السرية الصحيحة:
                      </span>
                      <div className="grid grid-cols-2 gap-2.5">
                        {((pub.decoyChoices as string[]) || []).map((word) => {
                          const selected = (String(pub.spyGuess || '') || localVoted) === word;
                          return (
                            <button
                              key={word}
                              type="button"
                              onClick={() =>
                                handleVote('submit_spy_guess', { word }, word)
                              }
                              className={`min-h-[50px] rounded-xl border font-bold text-sm ${
                                selected
                                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                  : 'bg-[#0B0E14] text-slate-100 border-white/15 hover:border-white/30'
                              }`}
                            >
                              {word}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 pt-2">
                      <span className="text-xs text-slate-400">من هو الجاسوس برأيك؟</span>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {players
                          .filter((p) => p.uid !== currentUid)
                          .map((p) => {
                            const votes = (pub.votes as Record<string, string>) || {};
                            const selected = (votes[currentUid] || localVoted) === p.uid;
                            return (
                              <button
                                key={p.uid}
                                type="button"
                                onClick={() =>
                                  handleVote('submit_vote', { targetId: p.uid }, p.uid)
                                }
                                className={`min-h-[48px] rounded-xl border px-3 text-sm font-bold flex items-center justify-center gap-2 ${
                                  selected
                                    ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                                    : 'bg-[#0B0E14] text-slate-200 border-white/15'
                                }`}
                              >
                                <span>{p.avatar}</span>
                                <span className="truncate">{p.name}</span>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 5. FORBIDDEN WORD TRAP */}
          {game.id === 'forbiddenWord' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#0B0E14] border border-rose-500/30 p-4 space-y-1">
                <span className="text-xs font-bold text-rose-400">سؤال الفخ</span>
                <h2 className="text-lg sm:text-xl font-bold font-display text-white">
                  {phase.id === 'trap_1'
                    ? String(pub.baitQuestion1 || '')
                    : String(pub.baitQuestion2 || '')}
                </h2>
              </div>

              {((pub.trappedPlayers as string[]) || []).includes(currentUid) ? (
                <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 p-5 text-center space-y-1">
                  <ShieldAlert className="w-8 h-8 text-rose-400 mx-auto" />
                  <p className="font-bold text-rose-200">وقعت في مصيدة الكلمة الممنوعة!</p>
                  <p className="text-xs text-slate-400">انتظر بقية الأصدقاء حتى نهاية الفخ.</p>
                </div>
              ) : hasSubmitted ? (
                <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 p-4 text-sm text-emerald-200">
                  نجوت من الإجابة! بانتظار البقية ({submittedBy.length}/{players.filter((p) => p.connected).length})
                </div>
              ) : (
                <VoiceInputBox
                  placeholder="أجب بطلاقة دون أن تستخدم كلمتك الممنوعة..."
                  submitLabel="إرسال الإجابة"
                  warningText={
                    mySecret?.forbiddenWord
                      ? `كلمتك الممنوعة سراً: «${mySecret.forbiddenWord}»`
                      : undefined
                  }
                  onSubmit={async ({ text }) => {
                    const fw = mySecret?.forbiddenWord || '';
                    const tripped =
                      Boolean(fw) && normalizeArabic(text).includes(normalizeArabic(fw));
                    if (tripped) soundFx.trapBuzz();
                    setLocalSubmittedPhase(phase.id);
                    await onSubmitAction('submit_trap_answer', { text, tripped });
                  }}
                />
              )}
            </div>
          )}

          {/* 6. MEME WAR */}
          {game.id === 'memeWar' && (
            <div className="space-y-4">
              <div className="rounded-2xl overflow-hidden bg-[#0B0E14] border border-white/10 max-w-md mx-auto">
                {!memeImgError && pub.imageUrl ? (
                  <img
                    src={String(pub.imageUrl)}
                    alt={String(pub.imageTitle || 'صورة الميم')}
                    referrerPolicy="no-referrer"
                    onError={() => setMemeImgError(true)}
                    className="w-full aspect-[4/3] object-cover"
                  />
                ) : (
                  <div className="w-full aspect-[4/3] flex items-center justify-center p-6 text-center text-sm text-slate-400">
                    {String(pub.imageTitle || 'قالب الميم')}
                  </div>
                )}
              </div>

              {phase.id === 'caption' && (
                <div className="space-y-3">
                  <p className="text-sm text-center text-lime-300 font-medium">
                    توجيه المقدّم: {String(pub.promptAngle || '')}
                  </p>
                  {hasSubmitted ? (
                    <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/30 p-4 text-sm text-emerald-200 text-center">
                      تم إرسال تعليقك الساخر! ({submittedBy.length}/{players.filter((p) => p.connected).length})
                    </div>
                  ) : (
                    <VoiceInputBox
                      placeholder="اكتب أطرف تعليق عربي يركب على الصورة..."
                      submitLabel="إرسال الميم"
                      maxLength={140}
                      allowVoice={false}
                      onSubmit={async ({ text }) => {
                        setLocalSubmittedPhase(phase.id);
                        await onSubmitAction('submit_caption', { text });
                      }}
                    />
                  )}
                </div>
              )}

              {phase.id === 'vote' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-400 text-center">
                    اختر أطرف تعليق (التصويت سري ومجهول):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {Object.entries(
                      (pub.captions as Record<string, { authorId: string; text: string }>) || {},
                    ).map(([authorId, item]) => {
                      const isMine = authorId === currentUid;
                      const votes = (pub.votes as Record<string, string>) || {};
                      const selected = (votes[currentUid] || localVoted) === authorId;
                      return (
                        <button
                          key={authorId}
                          type="button"
                          disabled={isMine}
                          onClick={() =>
                            handleVote('submit_vote', { targetId: authorId }, authorId)
                          }
                          className={`min-h-[56px] rounded-2xl border p-4 text-right text-sm font-medium transition-colors ${
                            selected
                              ? 'bg-lime-500 text-slate-950 border-lime-400 font-bold'
                              : isMine
                                ? 'bg-[#0B0E14]/50 text-slate-500 border-white/5 cursor-not-allowed'
                                : 'bg-[#0B0E14] text-slate-100 border-white/15 hover:border-lime-400/50'
                          }`}
                        >
                          <p>«{item.text}»</p>
                          {isMine && <span className="text-xs text-slate-500 mt-1 block">(تعليقك)</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Host Controls (Skip / Disconnect Guard) */}
        {isHost && (
          <section className="bg-[#141923] border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400">إدارة المتصلين:</span>
              {players
                .filter((p) => p.uid !== currentUid)
                .map((p) => (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={() => onTogglePlayerConnected(p.uid, !p.connected)}
                    className={`min-h-[36px] px-2.5 rounded-lg border text-xs flex items-center gap-1 ${
                      p.connected
                        ? 'bg-[#0B0E14] border-white/10 text-slate-300'
                        : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
                    }`}
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>{p.name}</span>
                  </button>
                ))}
            </div>

            <button
              type="button"
              disabled={isAiBusy}
              onClick={onAdvancePhase}
              className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <FastForward className="w-4 h-4" />
              <span>إنهاء المرحلة الآن</span>
            </button>
          </section>
        )}
      </main>
    </div>
  );
};
