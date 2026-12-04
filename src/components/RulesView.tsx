import React from 'react';
import { motion } from 'motion/react';
import { FastForward } from 'lucide-react';
import type { GameModule } from '../engine/types';
import { CircularTimer } from './CircularTimer';

interface RulesViewProps {
  game: GameModule;
  roundNumber: number;
  secondsLeft: number;
  isHost: boolean;
  onSkipRules: () => Promise<void>;
}

export const RulesView: React.FC<RulesViewProps> = ({
  game,
  roundNumber,
  secondsLeft,
  isHost,
  onSkipRules,
}) => {
  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.25 }}
        className="max-w-xl w-full bg-[#141923] border border-white/10 rounded-3xl p-6 sm:p-8 space-y-6 text-center"
      >
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>الجولة رقم {roundNumber}</span>
          <span>شرح سريع (15 ثانية)</span>
        </div>

        <div className="flex justify-center">
          <CircularTimer
            secondsLeft={secondsLeft}
            totalSeconds={15}
            accentColor={game.accentColor}
            size={84}
          />
        </div>

        <div className="space-y-3">
          <h1
            className="text-3xl sm:text-4xl font-extrabold font-display"
            style={{ color: game.accentColor }}
          >
            {game.name}
          </h1>
          <p className="text-base sm:text-lg text-slate-200 leading-relaxed">
            {game.rules15s}
          </p>
        </div>

        {isHost ? (
          <button
            type="button"
            onClick={onSkipRules}
            className="w-full min-h-[50px] rounded-2xl bg-amber-500 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 hover:bg-amber-400 transition-colors"
          >
            <FastForward className="w-4 h-4" />
            <span>ابدأ اللعب فوراً</span>
          </button>
        ) : (
          <p className="text-xs text-slate-400">ستبدأ الجولة تلقائياً عند انتهاء العد التنازلي…</p>
        )}
      </motion.div>
    </div>
  );
};
