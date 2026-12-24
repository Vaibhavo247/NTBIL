import React, { useId } from 'react';

export const SuryodayLogo: React.FC<{ compact?: boolean; inverted?: boolean }> = ({
  compact = false,
  inverted = false,
}) => {
  const gradId = useId();

  return (
    <div className="inline-flex items-center gap-2 select-none" aria-label="Suryoday Bank">
      {/* Orange rising-sun emblem with subtle bird silhouette */}
      <svg
        width={compact ? 28 : 36}
        height={compact ? 28 : 36}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF8811" />
            <stop offset="100%" stopColor="#F25C05" />
          </linearGradient>
        </defs>
        <circle cx="20" cy="20" r="19" fill={`url(#${gradId})`} />
        {/* Stylized twin birds matching Suryoday emblem */}
        <path
          d="M12.5 17.5C14.5 16 16.5 16.7 17.8 18C19 16.8 20.6 16.3 22 17.3"
          stroke="#FFF7ED"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.9"
        />
        <path
          d="M19.5 14C21 12.8 22.8 13.2 24 14.3C25.2 13.3 26.8 13 28 14"
          stroke="#FFF7ED"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />
      </svg>

      <div className="flex flex-col leading-none">
        <span
          className={`font-extrabold tracking-tight ${
            inverted ? 'text-white' : 'text-[#131B70]'
          } ${compact ? 'text-base' : 'text-[22px]'}`}
        >
          SURYODAY
        </span>
        <div className="h-[2px] w-full bg-gradient-to-r from-[#FF6B00] to-[#F7941D] my-[2px] rounded-full" />
        <span
          className={`font-bold tracking-[0.14em] text-right ${
            inverted ? 'text-white/90' : 'text-[#131B70]'
          } ${compact ? 'text-[7px]' : 'text-[8.5px]'}`}
        >
          A BANK OF SMILES
        </span>
      </div>
    </div>
  );
};
