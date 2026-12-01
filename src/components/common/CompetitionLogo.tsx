import React, { useState } from 'react';

export type CompetitionKey =
  | 'champions'
  | 'champions_cup'
  | 'second_champions'
  | 'second_champions_cup'
  | 'cwc'
  | 'club_world_cup'
  | 'world_cup'
  | 'fifa_world_cup'
  | 'nations_league'
  | 'european_nations_league'
  | 'allover_league'
  | 'allover_nations_league'
  | string;

export interface CompetitionLogoProps {
  competition?: CompetitionKey | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'hero';
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<NonNullable<CompetitionLogoProps['size']>, string> = {
  xs: 'h-4 w-4 min-w-4',
  sm: 'h-5 w-5 min-w-5',
  md: 'h-7 w-7 min-w-7',
  lg: 'h-10 w-10 min-w-10',
  xl: 'h-14 w-14 min-w-14',
  '2xl': 'h-20 w-20 min-w-20',
  hero: 'h-28 w-28 min-w-28',
};

const COMPETITION_IMAGE_MAP: Record<string, string> = {
  champions: '/assets/logos/competitions/champions_cup.png',
  champions_cup: '/assets/logos/competitions/champions_cup.png',
  second_champions: '/assets/logos/competitions/second_champions_cup.png',
  second_champions_cup: '/assets/logos/competitions/second_champions_cup.png',
  cwc: '/assets/logos/competitions/club_world_cup.png',
  club_world_cup: '/assets/logos/competitions/club_world_cup.png',
  world_cup: '/assets/logos/competitions/fifa_world_cup.png',
  fifa_world_cup: '/assets/logos/competitions/fifa_world_cup.png',
  nations_league: '/assets/logos/competitions/european_nations_league.png',
  european_nations_league: '/assets/logos/competitions/european_nations_league.png',
  allover_league: '/assets/logos/competitions/allover_nations_league.png',
  allover_nations_league: '/assets/logos/competitions/allover_nations_league.png',
};

const FALLBACK_LABELS: Record<string, string> = {
  champions: 'CC',
  champions_cup: 'CC',
  second_champions: '2CC',
  second_champions_cup: '2CC',
  cwc: 'CWC',
  club_world_cup: 'CWC',
  world_cup: 'WC',
  fifa_world_cup: 'WC',
  nations_league: 'ENL',
  european_nations_league: 'ENL',
  allover_league: 'ANL',
  allover_nations_league: 'ANL',
};

export const CompetitionLogo: React.FC<CompetitionLogoProps> = ({
  competition,
  size = 'md',
  className = '',
  alt,
}) => {
  const [loadFailed, setLoadFailed] = useState(false);
  const key = (competition || '').toLowerCase().trim();
  const logoSrc = COMPETITION_IMAGE_MAP[key];
  const sizeClass = SIZE_CLASSES[size];

  if (!logoSrc || loadFailed) {
    const label = FALLBACK_LABELS[key] || (key ? key.slice(0, 3).toUpperCase() : 'CUP');
    return (
      <span
        className={`inline-flex items-center justify-center rounded border border-slate-700 bg-slate-900 font-mono text-[10px] font-bold text-amber-300 select-none ${sizeClass} ${className}`}
        title={alt || key || 'Competition'}
      >
        {label}
      </span>
    );
  }

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${sizeClass} ${className}`}>
      <img
        src={logoSrc}
        alt={alt || `${key} Logo`}
        loading="lazy"
        onError={() => setLoadFailed(true)}
        className="h-full w-full object-contain filter drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]"
      />
    </div>
  );
};
