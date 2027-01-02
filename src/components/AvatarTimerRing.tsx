import React from 'react';
import { F4TAvatar } from './F4TIdentity';

interface AvatarTimerRingProps {
  userId?: string | null;
  isBot?: boolean;
  inFree4Talk: boolean;
  active: boolean;
  secondsLeft: number;
  totalSeconds: number;
  sizePx?: number;
}

export const AvatarTimerRing: React.FC<AvatarTimerRingProps> = ({
  userId,
  isBot = false,
  inFree4Talk,
  active,
  secondsLeft,
  totalSeconds,
  sizePx = 24,
}) => {
  const ratio = Math.max(0, Math.min(1, secondsLeft / Math.max(1, totalSeconds)));
  const isUrgent = active && secondsLeft <= 7;
  const isWarn = active && secondsLeft <= 12 && secondsLeft > 7;
  const strokeColor = isUrgent ? '#ef4444' : isWarn ? '#f59e0b' : '#d99b38';

  const pad = 4;
  const svgSize = sizePx + pad;
  const radius = (svgSize - 2.5) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ratio);

  return (
    <div
      className={`relative shrink-0 inline-flex items-center justify-center ${
        isUrgent ? 'timer-urgent-pulse' : ''
      }`}
      style={{ width: svgSize, height: svgSize }}
    >
      {active && (
        <svg
          width={svgSize}
          height={svgSize}
          viewBox={`0 0 ${svgSize} ${svgSize}`}
          className="absolute inset-0 -rotate-90 pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx={svgSize / 2}
            cy={svgSize / 2}
            r={radius}
            fill="none"
            stroke="rgba(217, 155, 56, 0.22)"
            strokeWidth={2.4}
          />
          <circle
            cx={svgSize / 2}
            cy={svgSize / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{
              transition: 'stroke-dashoffset 950ms linear, stroke 250ms ease',
            }}
          />
        </svg>
      )}
      <F4TAvatar
        userId={userId}
        isBot={isBot}
        inFree4Talk={inFree4Talk}
        sizeClass="w-5 h-5 sm:w-[22px] sm:h-[22px]"
      />
    </div>
  );
};
