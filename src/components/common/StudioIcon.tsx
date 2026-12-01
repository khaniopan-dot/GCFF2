import React, { useState } from 'react';
import shortlistPinImg from '../../assets/images/shortlist_pin_emblem_1796124149151.jpg';
import bookmarkStarImg from '../../assets/images/bookmark_star_emblem_1796124149529.jpg';
import trophyImg from '../../assets/images/ballon_dor_trophy_emblem_1796124148915.jpg';
import bootImg from '../../assets/images/golden_boot_striker_emblem_1796124150272.jpg';
import exchangeImg from '../../assets/images/pro_rel_exchange_emblem_1796124150815.jpg';
import crestImg from '../../assets/images/verified_gen9_spark_emblem_1796124150249.jpg';

export type StudioIconName =
  | 'shortlist'
  | 'star'
  | 'trophy'
  | 'boot'
  | 'exchange'
  | 'crest';

export interface StudioIconProps {
  name: StudioIconName;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  muted?: boolean;
  className?: string;
  alt?: string;
  title?: string;
}

const SIZE_CLASSES: Record<NonNullable<StudioIconProps['size']>, string> = {
  xs: 'h-3.5 w-3.5 min-w-3.5',
  sm: 'h-4 w-4 min-w-4',
  md: 'h-6 w-6 min-w-6',
  lg: 'h-8 w-8 min-w-8',
  xl: 'h-10 w-10 min-w-10',
};

const ICON_ASSETS: Record<
  StudioIconName,
  { src: string; label: string; fallbackCode: string; accentCls: string }
> = {
  shortlist: {
    src: shortlistPinImg,
    label: 'Shortlist Target',
    fallbackCode: 'SL',
    accentCls: 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300',
  },
  star: {
    src: bookmarkStarImg,
    label: 'Prestige Star',
    fallbackCode: 'ST',
    accentCls: 'border-amber-400/40 bg-amber-950/60 text-amber-300',
  },
  trophy: {
    src: trophyImg,
    label: 'Ballon dOr Trophy',
    fallbackCode: 'TR',
    accentCls: 'border-amber-400/40 bg-amber-950/60 text-amber-300',
  },
  boot: {
    src: bootImg,
    label: 'Golden Boot',
    fallbackCode: 'BT',
    accentCls: 'border-rose-400/40 bg-rose-950/60 text-amber-300',
  },
  exchange: {
    src: exchangeImg,
    label: 'League Exchange',
    fallbackCode: 'EX',
    accentCls: 'border-sky-400/40 bg-slate-900 text-sky-300',
  },
  crest: {
    src: crestImg,
    label: 'Gen-9 Milestone',
    fallbackCode: 'G9',
    accentCls: 'border-purple-400/40 bg-purple-950/60 text-purple-300',
  },
};

export const StudioIcon: React.FC<StudioIconProps> = ({
  name,
  size = 'sm',
  muted = false,
  className = '',
  alt,
  title,
}) => {
  const [failed, setFailed] = useState(false);
  const spec = ICON_ASSETS[name];
  const sizeClass = SIZE_CLASSES[size];
  const label = alt || title || spec.label;

  if (failed) {
    return (
      <span
        title={title || label}
        className={`inline-flex shrink-0 items-center justify-center rounded border font-mono text-[8px] font-bold leading-none select-none ${spec.accentCls} ${sizeClass} ${
          muted ? 'opacity-50 grayscale' : ''
        } ${className}`}
      >
        {spec.fallbackCode}
      </span>
    );
  }

  return (
    <img
      src={spec.src}
      alt={label}
      title={title}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`inline-block shrink-0 rounded-[4px] object-cover align-middle transition-all duration-150 ${sizeClass} ${
        muted ? 'opacity-45 grayscale hover:opacity-85 hover:grayscale-0' : ''
      } ${className}`}
    />
  );
};

export default StudioIcon;
