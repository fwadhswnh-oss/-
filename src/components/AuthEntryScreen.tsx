import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { LogIn, Plus, Users, Sparkles, ShieldAlert } from 'lucide-react';
import type { User } from 'firebase/auth';
import { listGames } from '../engine/registry';
import { signInAnon, signInWithGoogle } from '../lib/firebase';

const AVATARS = ['🦁', '🦊', '🐼', '🦉', '🐪', '🦅', '🎭', '⚡', '🔥', '👑'];

interface AuthEntryScreenProps {
  user: User | null;
  onCreateRoom: (name: string, avatar: string) => Promise<void>;
  onJoinRoom: (code: string, name: string, avatar: string) => Promise<void>;
}

export const AuthEntryScreen: React.FC<AuthEntryScreenProps> = ({
  user,
  onCreateRoom,
  onJoinRoom,
}) => {
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [tab, setTab] = useState<'join' | 'create'>('create');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsGoogleFallback, setNeedsGoogleFallback] = useState(false);

  const games = listGames();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code && /^[a-zA-Z0-9]{4}$/.test(code.trim())) {
      setRoomCodeInput(code.trim().toUpperCase());
      setTab('join');
    }
  }, []);

  const ensureAuthenticated = async (): Promise<User | null> => {
    if (user) return user;
    try {
      return await signInAnon();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed') || msg.includes('admin-restricted-operation')) {
        setNeedsGoogleFallback(true);
        setError('الدخول المجهول غير مفعّل في مشروع Firebase بعد — سجّل بحساب Google للمتابعة فوراً.');
        return null;
      }
      throw err;
    }
  };

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('اكتب اسمك أو لقبك أولاً.');
      return;
    }
    if (tab === 'join' && roomCodeInput.trim().length !== 4) {
      setError('أدخل كود الغرفة المكون من 4 حروف.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const authed = await ensureAuthenticated();
      if (!authed) return;

      if (tab === 'create') {
        await onCreateRoom(cleanName, avatar);
      } else {
        await onJoinRoom(roomCodeInput.trim().toUpperCase(), cleanName, avatar);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء الاتصال بالغرفة.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
      setNeedsGoogleFallback(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول عبر Google.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 px-4 py-8 sm:py-12">
      <div className="max-w-6xl mx-auto space-y-12">
        {/* Hero Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#141923] border border-amber-500/30 shrink-0">
                <img
                  src="/src/assets/images/host_avatar_stage_1796249365203.jpg"
                  alt="شعار منصة غرفة"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <h1 className="text-4xl sm:text-5xl font-extrabold font-display tracking-tight text-white">
                  غرفة
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  من 3 إلى 10 لاعبين · 6 ألعاب جماعية · مقدّم ذكي يتحدث بلهجتك
                </p>
              </div>
            </div>

            <p className="text-lg sm:text-xl text-slate-300 leading-relaxed max-w-2xl">
              اجمع أصدقاءك في غرفة واحدة بكود من 4 حروف. يولّد الذكاء الاصطناعي التحديات، يحلّل
              التناقضات، يحكم بينكم في المحكمة الكوميدية، ويعلّق بصوته على كل لحظة!
            </p>

            <div className="grid grid-cols-3 gap-4 pt-2 max-w-xl">
              <div className="bg-[#141923] border border-white/10 rounded-2xl p-4">
                <div className="text-2xl font-bold font-mono-num text-amber-400">4 حروف</div>
                <div className="text-xs text-slate-400 mt-1">دخول فوري من الهاتف</div>
              </div>
              <div className="bg-[#141923] border border-white/10 rounded-2xl p-4">
                <div className="text-2xl font-bold font-mono-num text-cyan-400">3–10</div>
                <div className="text-xs text-slate-400 mt-1">دقائق لكل جولة</div>
              </div>
              <div className="bg-[#141923] border border-white/10 rounded-2xl p-4">
                <div className="text-2xl font-bold font-mono-num text-emerald-400">4 لهجات</div>
                <div className="text-xs text-slate-400 mt-1">خليجي · شامي · مصري · فصحى</div>
              </div>
            </div>
          </div>

          {/* Entry Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="lg:col-span-5 bg-[#141923] border border-white/10 rounded-3xl p-6 sm:p-8 flex flex-col justify-between space-y-6"
          >
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#0B0E14] rounded-2xl border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setTab('create');
                    setError(null);
                  }}
                  className={`min-h-[44px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    tab === 'create'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>إنشاء غرفة</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('join');
                    setError(null);
                  }}
                  className={`min-h-[44px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    tab === 'join'
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <LogIn className="w-4 h-4" />
                  <span>دخول بكود</span>
                </button>
              </div>

              <form onSubmit={handleAction} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    اسمك في اللعب
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثال: أبو فهد / سارة"
                    maxLength={28}
                    className="w-full min-h-[48px] rounded-xl bg-[#0B0E14] border border-white/15 px-4 text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    اختر رمزك
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {AVATARS.map((emo) => (
                      <button
                        key={emo}
                        type="button"
                        onClick={() => setAvatar(emo)}
                        className={`min-h-[44px] rounded-xl text-xl flex items-center justify-center border transition-transform active:scale-95 ${
                          avatar === emo
                            ? 'bg-amber-500/20 border-amber-400'
                            : 'bg-[#0B0E14] border-white/10 hover:border-white/25'
                        }`}
                      >
                        {emo}
                      </button>
                    ))}
                  </div>
                </div>

                {tab === 'join' && (
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      كود الغرفة (4 حروف)
                    </label>
                    <input
                      type="text"
                      value={roomCodeInput}
                      onChange={(e) =>
                        setRoomCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4))
                      }
                      placeholder="ABCD"
                      dir="ltr"
                      maxLength={4}
                      className="w-full min-h-[52px] rounded-xl bg-[#0B0E14] border border-white/15 px-4 text-center font-mono-num text-2xl font-bold tracking-[0.35em] text-amber-400 placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                )}

                {error && (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 p-3 text-xs text-rose-200 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[52px] rounded-xl bg-amber-500 text-slate-950 font-bold text-base flex items-center justify-center gap-2 hover:bg-amber-400 disabled:opacity-50 transition-colors"
                >
                  <Users className="w-5 h-5" />
                  <span>
                    {loading
                      ? 'جاري التجهيز...'
                      : tab === 'create'
                        ? 'أنشئ غرفة الآن'
                        : 'ادخل الغرفة'}
                  </span>
                </button>
              </form>

              {(!user || needsGoogleFallback) && (
                <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={loading}
                    className="w-full min-h-[44px] rounded-xl bg-[#1C2333] border border-white/10 text-slate-200 text-sm font-medium hover:bg-white/10 transition-colors flex items-center justify-center gap-2"
                  >
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span>أو سجّل الدخول بحساب Google</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </div>

        {/* Games Showcase */}
        <section className="space-y-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-2xl font-bold font-display text-white">ألعاب المرحلة الأولى الجاهزة</h2>
            <span className="text-sm text-slate-400">6 ألعاب فورية</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {games.map((g) => (
              <div
                key={g.id}
                className="bg-[#141923] border border-white/10 rounded-2xl p-5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold font-display text-white">{g.name}</h3>
                  <span
                    className="text-xs font-mono-num"
                    style={{ color: g.accentColor }}
                  >
                    {g.minPlayers}–{g.maxPlayers} لاعبين
                  </span>
                </div>
                <p className="text-sm text-slate-400 leading-relaxed">{g.tagline}</p>
                <div className="text-xs text-slate-500 pt-1">
                  {g.estimatedMinutes} · شرح 15 ثانية
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
