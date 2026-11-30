import React from 'react';
import { getNationFlagSpec, type NationFlagSpec } from '../../utils/nationHelpers';

export interface NationFlagProps {
  nation?: string | null;
  leagueHint?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  rounded?: boolean;
  title?: string;
}

const SIZE_MAP: Record<NonNullable<NationFlagProps['size']>, { w: number; h: number }> = {
  xs: { w: 15, h: 10 },
  sm: { w: 18, h: 12 },
  md: { w: 24, h: 16 },
  lg: { w: 36, h: 24 },
};

function renderStarPoints(cx: number, cy: number, outerR: number, innerR: number, points = 5): string {
  const coords: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const angle = (Math.PI / points) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    coords.push(`${(cx + Math.cos(angle) * r).toFixed(2)},${(cy + Math.sin(angle) * r).toFixed(2)}`);
  }
  return coords.join(' ');
}

function renderFlagGeometry(spec: NationFlagSpec): React.ReactNode {
  const [c0, c1, c2] = spec.colors;
  const accent = spec.accent || '#FACC15';

  switch (spec.layout) {
    case 'v3':
      return (
        <>
          <rect x="0" y="0" width="12" height="24" fill={c0} />
          <rect x="12" y="0" width="12" height="24" fill={c1} />
          <rect x="24" y="0" width="12" height="24" fill={c2} />
        </>
      );

    case 'v3_senegal':
      return (
        <>
          <rect x="0" y="0" width="12" height="24" fill={c0} />
          <rect x="12" y="0" width="12" height="24" fill={c1} />
          <rect x="24" y="0" width="12" height="24" fill={c2} />
          <polygon points={renderStarPoints(18, 12, 3.6, 1.4)} fill={c0} />
        </>
      );

    case 'v3_canada':
      return (
        <>
          <rect x="0" y="0" width="9" height="24" fill={c0} />
          <rect x="9" y="0" width="18" height="24" fill={c1} />
          <rect x="27" y="0" width="9" height="24" fill={c2} />
          <path
            d="M18 5.2 L19.1 8.4 L21.7 7.6 L20.6 10.6 L23.5 11.1 L22.2 12.7 L23.4 14.3 L19.8 14.6 L19.9 16.3 L18.5 16.0 L18.5 19.0 L17.5 19.0 L17.5 16.0 L16.1 16.3 L16.2 14.6 L12.6 14.3 L13.8 12.7 L12.5 11.1 L15.4 10.6 L14.3 7.6 L16.9 8.4 Z"
            fill={c0}
          />
        </>
      );

    case 'v3_mexico':
      return (
        <>
          <rect x="0" y="0" width="12" height="24" fill={c0} />
          <rect x="12" y="0" width="12" height="24" fill={c1} />
          <rect x="24" y="0" width="12" height="24" fill={c2} />
          <ellipse cx="18" cy="12" rx="2.4" ry="2.8" fill={accent} />
          <path d="M15.4 13.6 Q18 15.8 20.6 13.6" fill="none" stroke={c0} strokeWidth="0.9" />
        </>
      );

    case 'h2':
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill={c0} />
          <rect x="0" y="12" width="36" height="12" fill={c1} />
        </>
      );

    case 'h3':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill={c0} />
          <rect x="0" y="8" width="36" height="8" fill={c1} />
          <rect x="0" y="16" width="36" height="8" fill={c2} />
        </>
      );

    case 'h3_spain':
      return (
        <>
          <rect x="0" y="0" width="36" height="6" fill={c0} />
          <rect x="0" y="6" width="36" height="12" fill={c1} />
          <rect x="0" y="18" width="36" height="6" fill={c2} />
          <rect x="8.2" y="9.2" width="3.6" height="5.4" rx="1.2" fill={accent} />
          <rect x="8.8" y="7.8" width="2.4" height="1.2" fill="#D97706" />
        </>
      );

    case 'h3_argentina':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill={c0} />
          <rect x="0" y="8" width="36" height="8" fill={c1} />
          <rect x="0" y="16" width="36" height="8" fill={c2} />
          <circle cx="18" cy="12" r="2.3" fill={accent} />
        </>
      );

    case 'h3_colombia':
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill={c0} />
          <rect x="0" y="12" width="36" height="6" fill={c1} />
          <rect x="0" y="18" width="36" height="6" fill={c2} />
        </>
      );

    case 'h3_ecuador':
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill={c0} />
          <rect x="0" y="12" width="36" height="6" fill={c1} />
          <rect x="0" y="18" width="36" height="6" fill={c2} />
          <ellipse cx="18" cy="12" rx="2.3" ry="2.8" fill={accent} stroke="#FACC15" strokeWidth="0.6" />
        </>
      );

    case 'h3_serbia':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill={c0} />
          <rect x="0" y="8" width="36" height="8" fill={c1} />
          <rect x="0" y="16" width="36" height="8" fill={c2} />
          <path d="M9.5 7.5 H14.5 V12.5 Q12 15.8 9.5 12.5 Z" fill="#C6363C" stroke={accent} strokeWidth="0.7" />
        </>
      );

    case 'h3_egypt':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill={c0} />
          <rect x="0" y="8" width="36" height="8" fill={c1} />
          <rect x="0" y="16" width="36" height="8" fill={c2} />
          <polygon points="16.4,9.8 19.6,9.8 18.8,14.2 17.2,14.2" fill={accent} />
        </>
      );

    case 'h3_croatia':
      return (
        <>
          <rect x="0" y="0" width="36" height="8" fill={c0} />
          <rect x="0" y="8" width="36" height="8" fill={c1} />
          <rect x="0" y="16" width="36" height="8" fill={c2} />
          <rect x="14.5" y="7.5" width="7" height="8.5" rx="1.4" fill="#FFFFFF" stroke={accent} strokeWidth="0.7" />
          <rect x="14.9" y="8.2" width="2" height="2" fill="#FF0000" />
          <rect x="19.1" y="8.2" width="2" height="2" fill="#FF0000" />
          <rect x="17.0" y="10.4" width="2" height="2" fill="#FF0000" />
          <rect x="14.9" y="12.6" width="2" height="2" fill="#FF0000" />
          <rect x="19.1" y="12.6" width="2" height="2" fill="#FF0000" />
        </>
      );

    case 'nordic':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <rect x="11" y="0" width="3.6" height="24" fill={c1} />
          <rect x="0" y="10.2" width="36" height="3.6" fill={c1} />
        </>
      );

    case 'cross_eng':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <rect x="15.8" y="0" width="4.4" height="24" fill={c1} />
          <rect x="0" y="9.8" width="36" height="4.4" fill={c1} />
        </>
      );

    case 'saltire_sco':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <line x1="0" y1="0" x2="36" y2="24" stroke={c1} strokeWidth="4.2" />
          <line x1="36" y1="0" x2="0" y2="24" stroke={c1} strokeWidth="4.2" />
        </>
      );

    case 'swiss':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <rect x="15.6" y="5" width="4.8" height="14" fill={c1} />
          <rect x="11" y="9.6" width="14" height="4.8" fill={c1} />
        </>
      );

    case 'portugal':
      return (
        <>
          <rect x="0" y="0" width="14.4" height="24" fill={c0} />
          <rect x="14.4" y="0" width="21.6" height="24" fill={c1} />
          <circle cx="14.4" cy="12" r="4.6" fill={accent} />
          <rect x="12.4" y="9.8" width="4" height="4.5" rx="1" fill="#FFFFFF" stroke="#C1272D" strokeWidth="0.8" />
        </>
      );

    case 'brazil':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <polygon points="18,3.2 32.5,12 18,20.8 3.5,12" fill={c1} />
          <circle cx="18" cy="12" r="5.2" fill={c2} />
          <path d="M13 11.4 Q18 10 23 12.8" fill="none" stroke={accent} strokeWidth="1.1" />
        </>
      );

    case 'uruguay':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <rect x="0" y="2.7" width="36" height="2.7" fill={c1} />
          <rect x="0" y="8.0" width="36" height="2.7" fill={c1} />
          <rect x="0" y="13.3" width="36" height="2.7" fill={c1} />
          <rect x="0" y="18.7" width="36" height="2.7" fill={c1} />
          <rect x="0" y="0" width="13.5" height="13.3" fill={c0} />
          <circle cx="6.8" cy="6.6" r="3.2" fill={accent} />
        </>
      );

    case 'chile':
      return (
        <>
          <rect x="0" y="0" width="36" height="12" fill={c0} />
          <rect x="0" y="12" width="36" height="12" fill={c1} />
          <rect x="0" y="0" width="12" height="12" fill={c2} />
          <polygon points={renderStarPoints(6, 6, 3.2, 1.3)} fill={c0} />
        </>
      );

    case 'morocco':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <polygon
            points={renderStarPoints(18, 12, 5.4, 2.1)}
            fill="none"
            stroke={c1}
            strokeWidth="1.2"
          />
        </>
      );

    case 'japan':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <circle cx="18" cy="12" r="6.2" fill={c1} />
        </>
      );

    case 'korea':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <path d="M13 12 A5 5 0 0 1 23 12 A2.5 2.5 0 0 1 18 12 A2.5 2.5 0 0 0 13 12 Z" fill={c1} />
          <path d="M23 12 A5 5 0 0 1 13 12 A2.5 2.5 0 0 1 18 12 A2.5 2.5 0 0 0 23 12 Z" fill={c2} />
          <line x1="6.5" y1="6.5" x2="10.2" y2="4.2" stroke={accent} strokeWidth="1.2" />
          <line x1="25.8" y1="4.2" x2="29.5" y2="6.5" stroke={accent} strokeWidth="1.2" />
          <line x1="6.5" y1="17.5" x2="10.2" y2="19.8" stroke={accent} strokeWidth="1.2" />
          <line x1="25.8" y1="19.8" x2="29.5" y2="17.5" stroke={accent} strokeWidth="1.2" />
        </>
      );

    case 'australia':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <rect x="0" y="0" width="16" height="12" fill={c0} />
          <line x1="0" y1="0" x2="16" y2="12" stroke={c1} strokeWidth="1.8" />
          <line x1="16" y1="0" x2="0" y2="12" stroke={c1} strokeWidth="1.8" />
          <rect x="6.5" y="0" width="3" height="12" fill={c1} />
          <rect x="0" y="4.5" width="16" height="3" fill={c1} />
          <rect x="7.1" y="0" width="1.8" height="12" fill={c2} />
          <rect x="0" y="5.1" width="16" height="1.8" fill={c2} />
          <polygon points={renderStarPoints(8, 17.5, 2.6, 1.1, 7)} fill={c1} />
          <circle cx="27" cy="6" r="1.1" fill={c1} />
          <circle cx="23.5" cy="11" r="1" fill={c1} />
          <circle cx="30.5" cy="10.5" r="1" fill={c1} />
          <circle cx="27" cy="17.5" r="1.1" fill={c1} />
        </>
      );

    case 'ksa':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <rect x="9" y="8" width="18" height="2.2" rx="1" fill={c1} />
          <rect x="11" y="11.2" width="14" height="1.5" rx="0.7" fill={c1} />
          <path d="M10 15.5 H26 L24.5 16.8 H10 Z" fill={c1} />
        </>
      );

    case 'usa':
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c1} />
          {[0, 3.69, 7.38, 11.08, 14.77, 18.46, 22.15].map((yPos, idx) => (
            <rect key={idx} x="0" y={yPos} width="36" height="1.85" fill={c0} />
          ))}
          <rect x="0" y="0" width="15.5" height="12.9" fill={c2} />
          {[3, 7.5, 12].map((xPos) =>
            [2.6, 6.2, 9.8].map((yPos) => (
              <circle key={`${xPos}-${yPos}`} cx={xPos} cy={yPos} r="0.85" fill={c1} />
            ))
          )}
        </>
      );

    case 'globe':
    default:
      return (
        <>
          <rect x="0" y="0" width="36" height="24" fill={c0} />
          <circle cx="18" cy="12" r="8" fill="#1E293B" stroke={c1} strokeWidth="1.2" />
          <ellipse cx="18" cy="12" rx="3.8" ry="8" fill="none" stroke={c1} strokeWidth="0.9" />
          <line x1="10" y1="12" x2="26" y2="12" stroke={c1} strokeWidth="0.9" />
          <path d="M14 7.5 Q18 9 22 7.5" fill="none" stroke={c2} strokeWidth="1" />
          <path d="M14 16.5 Q18 15 22 16.5" fill="none" stroke={c2} strokeWidth="1" />
        </>
      );
  }
}

export const NationFlag: React.FC<NationFlagProps> = ({
  nation,
  leagueHint,
  size = 'sm',
  className = '',
  rounded = true,
  title,
}) => {
  const spec = getNationFlagSpec(nation, leagueHint);
  const dims = SIZE_MAP[size];
  const label = title || `${spec.name} flag`;

  return (
    <svg
      viewBox="0 0 36 24"
      width={dims.w}
      height={dims.h}
      role="img"
      aria-label={label}
      className={`inline-block shrink-0 align-middle border border-white/15 shadow-xs ${rounded ? 'rounded-[2px]' : ''} ${className}`.trim()}
    >
      <title>{label}</title>
      {renderFlagGeometry(spec)}
    </svg>
  );
};

export default NationFlag;
