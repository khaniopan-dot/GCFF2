import React from 'react';

export interface Gen10LogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<Gen10LogoProps['size']>, string> = {
  xs: 'px-1.5 py-0.5 text-[10px]',
  sm: 'px-2 py-0.5 text-[11px]',
  md: 'px-2.5 py-1 text-xs',
  lg: 'px-3 py-1.5 text-sm',
  xl: 'px-4 py-2 text-base',
};

export const Gen10Logo: React.FC<Gen10LogoProps> = ({
  size = 'md',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border border-emerald-400/40 bg-[#0B0F17] font-mono font-bold tracking-wider uppercase shrink-0 shadow-[0_0_12px_rgba(16,185,129,0.18)] ${SIZE_CLASSES[size]} ${className}`}
      aria-label="GEN-10 Football Studio Engine"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
      <span className="text-slate-100">GEN-</span>
      <span className="text-amber-400">10</span>
    </span>
  );
};
