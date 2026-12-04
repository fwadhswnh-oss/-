import React from 'react';

interface CircularTimerProps {
  secondsLeft: number;
  totalSeconds: number;
  accentColor?: string;
  size?: number;
}

export const CircularTimer: React.FC<CircularTimerProps> = ({
  secondsLeft,
  totalSeconds,
  accentColor = '#F59E0B',
  size = 64,
}) => {
  const safeTotal = Math.max(1, totalSeconds);
  const clamped = Math.max(0, Math.min(safeTotal, secondsLeft));
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = clamped / safeTotal;
  const dashOffset = circumference * (1 - progress);
  const isUrgent = clamped <= 7 && clamped > 0;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0 select-none"
      style={{ width: size, height: size }}
      aria-label={`الوقت المتبقي ${clamped} ثانية`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isUrgent ? '#F43F5E' : accentColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          strokeLinecap="round"
          className="transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>
      <span
        className={`absolute font-mono-num text-base font-bold ${
          isUrgent ? 'text-rose-400' : 'text-slate-100'
        }`}
      >
        {clamped}
      </span>
    </div>
  );
};
