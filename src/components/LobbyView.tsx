import React, { useState } from 'react';
import {
  Copy,
  Check,
  Crown,
  Play,
  LogOut,
  Shield,
  Users,
  Drama,
  Mic,
  Gavel,
  EyeOff,
  ShieldAlert,
  ImagePlus,
} from 'lucide-react';
import { listGames } from '../engine/registry';
import type { DialectId, GameId, Player, RoomDoc, RoomMode } from '../engine/types';
import { HostBanner } from './HostBanner';

interface LobbyViewProps {
  room: RoomDoc;
  players: Player[];
  currentUid: string;
  isHost: boolean;
  isAiBusy: boolean;
  aiError: string | null;
  onClearError: () => void;
  onUpdateSettings: (patch: { dialect?: DialectId; mode?: RoomMode; familyMode?: boolean }) => Promise<void>;
  onStartGame: (gameId: GameId) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}

const DIALECTS: { id: DialectId; label: string }[] = [
  { id: 'khaliji', label: 'خليجي' },
  { id: 'shami', label: 'شامي' },
  { id: 'egyptian', label: 'مصري' },
  { id: 'msa', label: 'فصحى مبسطة' },
];

const MODES: { id: RoomMode; label: string }[] = [
  { id: 'friends', label: 'أصدقاء' },
  { id: 'family', label: 'عائلي' },
  { id: 'teams', label: 'فريقان' },
];

function renderGameIcon(iconName: string, color: string) {
  const props = { className: 'w-5 h-5 shrink-0', style: { color } };
  switch (iconName) {
    case 'Drama':
      return <Drama {...props} />;
    case 'Mic':
      return <Mic {...props} />;
    case 'Gavel':
      return <Gavel {...props} />;
    case 'EyeOff':
      return <EyeOff {...props} />;
    case 'ShieldAlert':
      return <ShieldAlert {...props} />;
    case 'ImagePlus':
      return <ImagePlus {...props} />;
    default:
      return <Play {...props} />;
  }
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  room,
  players,
  currentUid,
  isHost,
  isAiBusy,
  aiError,
  onClearError,
  onUpdateSettings,
  onStartGame,
  onLeaveRoom,
}) => {
  const games = listGames();
  const [selectedGameId, setSelectedGameId] = useState<GameId>(room.gameId || 'liar');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const selectedGame = games.find((g) => g.id === selectedGameId) || games[0];
  const connectedCount = players.filter((p) => p.connected).length;
  const canStart = connectedCount >= selectedGame.minPlayers;

  const copyCode = async () => {
    await navigator.clipboard.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyInviteLink = async () => {
    const url = `${window.location.origin}/?room=${room.code}`;
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 pb-28 sm:pb-12">
      {/* Compact Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0E14]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xl font-extrabold font-display text-white whitespace-nowrap shrink-0">
              غرفة
            </span>
            <span className="text-xs text-slate-400 truncate">
              كود {room.code} · {connectedCount}/10 لاعبين
            </span>
          </div>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="min-h-[44px] px-3.5 rounded-xl bg-white/5 border border-white/10 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>مغادرة</span>
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
        <HostBanner
          comment={room.hostComment}
          dialect={room.dialect}
          isAiBusy={isAiBusy}
          busyText="المقدّم يجهّز الجولة ويكتب الأسرار..."
        />

        {aiError && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/35 px-4 py-3 flex items-center justify-between gap-3 text-sm text-rose-200">
            <span>{aiError}</span>
            <button
              type="button"
              onClick={onClearError}
              className="text-xs underline shrink-0"
            >
              إغلاق
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Room Code & Players Column */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-[#141923] border border-white/10 rounded-3xl p-5 space-y-4 text-center">
              <p className="text-xs text-slate-400">شارك هذا الكود مع أصدقائك</p>
              <div
                dir="ltr"
                className="font-mono-num text-4xl font-bold tracking-[0.35em] text-amber-400 py-2"
              >
                {room.code}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={copyCode}
                  className="min-h-[44px] rounded-xl bg-[#1C2333] border border-white/10 text-xs font-bold text-slate-200 hover:bg-white/10 flex items-center justify-center gap-1.5"
                >
                  {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedCode ? 'تم النسخ' : 'نسخ الكود'}</span>
                </button>
                <button
                  type="button"
                  onClick={copyInviteLink}
                  className="min-h-[44px] rounded-xl bg-[#1C2333] border border-white/10 text-xs font-bold text-slate-200 hover:bg-white/10 flex items-center justify-center gap-1.5"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Users className="w-4 h-4" />}
                  <span>{copiedLink ? 'نُسخ الرابط' : 'رابط الدعوة'}</span>
                </button>
              </div>
            </div>

            <div className="bg-[#141923] border border-white/10 rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold font-display text-white">اللاعبون المتصلون</h2>
                <span className="text-xs font-mono-num text-slate-400">{players.length}/10</span>
              </div>

              <ul className="divide-y divide-white/5">
                {players.map((p) => (
                  <li key={p.uid} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-[#1C2333] border border-white/10 flex items-center justify-center text-lg shrink-0">
                        {p.avatar}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-white truncate">{p.name}</span>
                          {p.uid === currentUid && (
                            <span className="text-xs text-amber-400">(أنت)</span>
                          )}
                          {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        </div>
                        <span className="text-xs text-slate-400">
                          {p.connected ? 'متصل' : 'غير متصل'}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono-num text-sm font-bold text-slate-300 shrink-0">
                      {p.score}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Host Settings & Game Selection */}
          <div className="lg:col-span-8 space-y-6">
            {/* Host Personality & Mode Settings */}
            <div className="bg-[#141923] border border-white/10 rounded-3xl p-5 space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold font-display text-white">إعدادات المقدّم والغرفة</h2>
                {!isHost && (
                  <span className="text-xs text-slate-400">يتحكم المضيف بالإعدادات</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-2">لهجة المقدّم الذكي</label>
                  <div className="grid grid-cols-2 gap-2">
                    {DIALECTS.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateSettings({ dialect: d.id })}
                        className={`min-h-[44px] rounded-xl text-xs font-bold border transition-colors ${
                          room.dialect === d.id
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-[#0B0E14] text-slate-300 border-white/10 hover:border-white/25'
                        } disabled:opacity-70`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-2">نمط اللعب</label>
                    <div className="grid grid-cols-3 gap-2">
                      {MODES.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          disabled={!isHost}
                          onClick={() =>
                            onUpdateSettings({
                              mode: m.id,
                              familyMode: m.id === 'family' ? true : room.familyMode,
                            })
                          }
                          className={`min-h-[44px] rounded-xl text-xs font-bold border transition-colors ${
                            room.mode === m.id
                              ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                              : 'bg-[#0B0E14] text-slate-300 border-white/10 hover:border-white/25'
                          } disabled:opacity-70`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!isHost}
                    onClick={() => onUpdateSettings({ familyMode: !room.familyMode })}
                    className={`w-full min-h-[44px] rounded-xl px-4 border text-xs font-bold flex items-center justify-between transition-colors ${
                      room.familyMode
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#0B0E14] border-white/10 text-slate-300'
                    } disabled:opacity-70`}
                  >
                    <span className="flex items-center gap-2">
                      <Shield className="w-4 h-4" />
                      <span>الوضع العائلي (تشديد فلتر الأمان)</span>
                    </span>
                    <span>{room.familyMode ? 'مفعّل' : 'عادي'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Game Selector */}
            <div className="bg-[#141923] border border-white/10 rounded-3xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold font-display text-white">اختر اللعبة</h2>
                <span className="text-xs text-slate-400">{games.length} ألعاب متاحة</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {games.map((g) => {
                  const active = selectedGameId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => setSelectedGameId(g.id)}
                      className={`text-right rounded-2xl p-4 border transition-all space-y-2 ${
                        active
                          ? 'bg-[#1C2333] border-amber-400'
                          : 'bg-[#0B0E14] border-white/10 hover:border-white/25'
                      } disabled:cursor-default`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          {renderGameIcon(g.iconName, g.accentColor)}
                          <span className="font-bold font-display text-base text-white">
                            {g.name}
                          </span>
                        </div>
                        <span className="text-xs font-mono-num text-slate-400">
                          {g.minPlayers}–{g.maxPlayers}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">{g.tagline}</p>
                    </button>
                  );
                })}
              </div>

              {/* Start Bar (Desktop inline + Mobile sticky) */}
              {isHost ? (
                <div className="pt-2 space-y-2">
                  {!canStart && (
                    <p className="text-xs text-amber-300">
                      تحتاج {selectedGame.minPlayers} لاعبين على الأقل للبدء (يمكن فتح نافذة أخرى بكود {room.code} لتجربة اللعب فوراً).
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={!canStart || isAiBusy}
                    onClick={() => onStartGame(selectedGame.id)}
                    className="w-full min-h-[54px] rounded-2xl bg-amber-500 text-slate-950 font-extrabold text-base flex items-center justify-center gap-2 hover:bg-amber-400 disabled:opacity-45 transition-colors"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>
                      {isAiBusy
                        ? 'المقدّم يحضّر الجولة...'
                        : `ابدأ "${selectedGame.name}"`}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#0B0E14] border border-white/10 p-4 text-center text-sm text-slate-300">
                  بانتظار المضيف لبدء اللعبة…
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
