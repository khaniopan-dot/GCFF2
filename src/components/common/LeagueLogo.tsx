import React, { useState } from 'react';

export interface LeagueLogoProps {
  code?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  showTierBadge?: boolean;
  alt?: string;
}

const SIZE_CLASSES: Record<NonNullable<LeagueLogoProps['size']>, string> = {
  xs: 'h-4 w-4 min-w-4',
  sm: 'h-5 w-5 min-w-5',
  md: 'h-7 w-7 min-w-7',
  lg: 'h-10 w-10 min-w-10',
  xl: 'h-14 w-14 min-w-14',
  '2xl': 'h-20 w-20 min-w-20',
};

const BASE_LEAGUE_MAP: Record<string, string> = {
  rpl: '/assets/logos/leagues/rpl.png',
  epl: '/assets/logos/leagues/epl.png',
  efl: '/assets/logos/leagues/efl.png',
  gnl: '/assets/logos/leagues/gnl.png',
  fnl: '/assets/logos/leagues/fnl.png',
  sfd: '/assets/logos/leagues/sfd.png',
  rpl2: '/assets/logos/leagues/rpl2.png',
  epl2: '/assets/logos/leagues/epl2.png',
  efl2: '/assets/logos/leagues/efl2.png',
  gnl2: '/assets/logos/leagues/gnl2.png',
  fnl2: '/assets/logos/leagues/fnl2.png',
  sfd2: '/assets/logos/leagues/sfd2.png',
};

const LEAGUE_COLOR_ACCENTS: Record<string, { bg: string; text: string; border: string }> = {
  rpl: { bg: 'bg-red-950/40', text: 'text-rose-400', border: 'border-rose-500/30' },
  epl: { bg: 'bg-purple-950/40', text: 'text-purple-300', border: 'border-purple-500/30' },
  efl: { bg: 'bg-amber-950/40', text: 'text-amber-400', border: 'border-amber-500/30' },
  gnl: { bg: 'bg-slate-900', text: 'text-red-400', border: 'border-red-500/30' },
  fnl: { bg: 'bg-blue-950/40', text: 'text-blue-400', border: 'border-blue-500/30' },
  sfd: { bg: 'bg-orange-950/40', text: 'text-orange-400', border: 'border-orange-500/30' },
};

export const LeagueLogo: React.FC<LeagueLogoProps> = ({
  code,
  size = 'md',
  className = '',
  showTierBadge = false,
  alt,
}) => {
  const [loadFailed, setLoadFailed] = useState(false);
  const cleanCode = (code || '').trim().toLowerCase();
  const isTier2 = cleanCode.endsWith('2');
  const baseCode = cleanCode.replace(/2$/, '');
  const logoSrc = BASE_LEAGUE_MAP[cleanCode] || BASE_LEAGUE_MAP[baseCode];
  const sizeClass = SIZE_CLASSES[size];
  const accents = LEAGUE_COLOR_ACCENTS[baseCode] || {
    bg: 'bg-slate-800',
    text: 'text-slate-300',
    border: 'border-slate-700',
  };

  if (!logoSrc || loadFailed) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded border font-mono font-bold uppercase tracking-wider select-none ${sizeClass} ${accents.bg} ${accents.text} ${accents.border} ${className}`}
        title={alt || code || 'League'}
      >
        <span className="text-[10px] leading-none">{(code || 'LG').slice(0, 3)}</span>
      </span>
    );
  }

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${sizeClass} ${className}`}>
      <img
        src={logoSrc}
        alt={alt || `${code || 'League'} Crest`}
        loading="lazy"
        onError={() => setLoadFailed(true)}
        className="h-full w-full object-contain filter drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]"
      />
      {showTierBadge && (
        <span
          className={`absolute -bottom-1 -right-1 flex h-3.5 items-center justify-center rounded px-1 text-[8px] font-black tracking-tight uppercase shadow ${
            isTier2
              ? 'bg-teal-500 text-slate-950 ring-1 ring-teal-300'
              : 'bg-amber-400 text-slate-950 ring-1 ring-amber-200'
          }`}
        >
          {isTier2 ? 'T2' : 'T1'}
        </span>
      )}
    </div>
  );
};
