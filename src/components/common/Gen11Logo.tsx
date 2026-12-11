import React from 'react';
import { CURRENT_GENERATION } from '../../data/changelog';

export interface Gen11LogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<Gen11LogoProps['size']>, string> = {
  xs: 'px-1.5 py-0.5 text-[10px]',
  sm: 'px-2 py-0.5 text-[11px]',
  md: 'px-2.5 py-1 text-xs',
  lg: 'px-3 py-1.5 text-sm',
  xl: 'px-4 py-2 text-base',
};

export const Gen11Logo: React.FC<Gen11LogoProps> = ({
  size = 'md',
  className = '',
}) => {
  const parts = CURRENT_GENERATION.toUpperCase().split('-');
  const prefix = parts[0] ? `${parts[0]}-` : 'GEN-';
  const num = parts[1] || '12';
  return (
    <span
      className={`inline-flex items-center rounded border border-amber-400/45 bg-[#0B0F17] font-mono font-bold tracking-wider uppercase shrink-0 ${SIZE_CLASSES[size]} ${className}`}
      aria-label={`${CURRENT_GENERATION} Football Studio Engine`}
    >
      <span className="text-slate-100">{prefix}</span>
      <span className="text-amber-400">{num}</span>
    </span>
  );
};
