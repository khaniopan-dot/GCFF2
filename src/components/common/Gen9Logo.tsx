import React, { useState } from 'react';

export interface Gen9LogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  alt?: string;
}

const HEIGHT_CLASSES: Record<NonNullable<Gen9LogoProps['size']>, string> = {
  xs: 'h-5',
  sm: 'h-6',
  md: 'h-8',
  lg: 'h-12',
  xl: 'h-16',
};

export const Gen9Logo: React.FC<Gen9LogoProps> = ({
  size = 'md',
  className = '',
  alt = 'GEN-9 Football Studio Engine',
}) => {
  const [loadFailed, setLoadFailed] = useState(false);
  const heightClass = HEIGHT_CLASSES[size];

  if (loadFailed) {
    return (
      <span
        className={`inline-flex items-center gap-0.5 font-mono text-xs font-black tracking-wider uppercase ${className}`}
      >
        <span className="text-slate-100">GEN-</span>
        <span className="text-purple-400">9</span>
      </span>
    );
  }

  return (
    <img
      src="/assets/logos/gen9_logo.png"
      alt={alt}
      loading="lazy"
      onError={() => setLoadFailed(true)}
      className={`w-auto object-contain shrink-0 filter drop-shadow-[0_2px_8px_rgba(147,51,234,0.35)] ${heightClass} ${className}`}
    />
  );
};
