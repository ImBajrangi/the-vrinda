import React from 'react';

const SCALLOP_PATH = "M99.6,50.0L99.2,51.7L98.0,53.4L96.5,54.9L95.0,56.3L93.9,57.7L93.5,59.2L93.8,60.9L94.6,62.8L95.5,64.8L96.0,66.8L96.0,68.6L95.1,70.1L93.6,71.2L91.6,72.1L89.6,72.8L87.9,73.7L86.8,74.8L86.3,76.4L86.3,78.3L86.3,80.5L86.2,82.6L85.6,84.4L84.4,85.6L82.6,86.2L80.5,86.3L78.3,86.3L76.4,86.3L74.8,86.8L73.7,87.9L72.8,89.6L72.1,91.6L71.2,93.6L70.1,95.1L68.6,96.0L66.8,96.0L64.8,95.5L62.8,94.6L60.9,93.8L59.2,93.5L57.7,93.9L56.3,95.0L54.9,96.5L53.4,98.0L51.7,99.2L50.0,99.6L48.3,99.2L46.6,98.0L45.1,96.5L43.7,95.0L42.3,93.9L40.8,93.5L39.1,93.8L37.2,94.6L35.2,95.5L33.2,96.0L31.4,96.0L29.9,95.1L28.8,93.6L27.9,91.6L27.2,89.6L26.3,87.9L25.2,86.8L23.6,86.3L21.7,86.3L19.5,86.3L17.4,86.2L15.6,85.6L14.4,84.4L13.8,82.6L13.7,80.5L13.7,78.3L13.7,76.4L13.2,74.8L12.1,73.7L10.4,72.8L8.4,72.1L6.4,71.2L4.9,70.1L4.0,68.6L4.0,66.8L4.5,64.8L5.4,62.8L6.2,60.9L6.5,59.2L6.1,57.7L5.0,56.3L3.5,54.9L2.0,53.4L0.8,51.7L0.4,50.0L0.8,48.3L2.0,46.6L3.5,45.1L5.0,43.7L6.1,42.3L6.5,40.8L6.2,39.1L5.4,37.2L4.5,35.2L4.0,33.2L4.0,31.4L4.9,29.9L6.4,28.8L8.4,27.9L10.4,27.1L12.1,26.3L13.2,25.2L13.7,23.6L13.7,21.7L13.7,19.5L13.8,17.4L14.4,15.6L15.6,14.4L17.4,13.8L19.5,13.7L21.7,13.7L23.6,13.7L25.2,13.2L26.3,12.1L27.1,10.4L27.9,8.4L28.8,6.4L29.9,4.9L31.4,4.0L33.2,4.0L35.2,4.5L37.2,5.4L39.1,6.2L40.8,6.5L42.3,6.1L43.7,5.0L45.1,3.5L46.6,2.0L48.3,0.8L50.0,0.4L51.7,0.8L53.4,2.0L54.9,3.5L56.3,5.0L57.7,6.1L59.2,6.5L60.9,6.2L62.8,5.4L64.8,4.5L66.8,4.0L68.6,4.0L70.1,4.9L71.2,6.4L72.1,8.4L72.8,10.4L73.7,12.1L74.8,13.2L76.4,13.7L78.3,13.7L80.5,13.7L82.6,13.8L84.4,14.4L85.6,15.6L86.2,17.4L86.3,19.5L86.3,21.7L86.3,23.6L86.8,25.2L87.9,26.3L89.6,27.1L91.6,27.9L93.6,28.8L95.1,29.9L96.0,31.4L96.0,33.2L95.5,35.2L94.6,37.2L93.8,39.1L93.5,40.8L93.9,42.3L95.0,43.7L96.5,45.1L98.0,46.6L99.2,48.3Z";

interface ScallopedBadgeProps {
  value: number | string;
  label: string;
  type: 'milestone' | 'streak';
  isLocked?: boolean;
  onClick?: () => void;
}

/**
 * High-Contrast Dual-Theme Scalloped Seal Badge.
 * Avoids stacking CSS `filter: grayscale` + `drop-shadow` (which causes WebKit/Safari
 * GPU raster tile clipping) and uses crisp high-contrast locked/unlocked SVG palettes.
 */
export const ScallopedBadge: React.FC<ScallopedBadgeProps> = ({
  value,
  label,
  type,
  isLocked = false,
  onClick,
}) => {
  const isMilestone = type === 'milestone';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && onClick) {
          e.preventDefault();
          onClick();
        }
      }}
      className="flex flex-col items-center select-none pressable p-1.5 sm:p-2 rounded-2xl transition-colors cursor-pointer hover:bg-[#FAF6EE] dark:hover:bg-[#231D16]"
    >
      <div className="relative w-16 h-16 sm:w-20 sm:h-20 flex items-center justify-center">
        {isMilestone ? (
          <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
            <path
              d={SCALLOP_PATH}
              className={
                isLocked
                  ? 'fill-[#F3F0EA] stroke-[#D4CCC0] dark:fill-[#282119] dark:stroke-[#5E5040]'
                  : 'fill-[#FFFDF9] stroke-[#E6D7B9] dark:fill-[#2E251A] dark:stroke-[#FACC15]/70'
              }
              strokeWidth="1.5"
            />
            <circle
              cx="50"
              cy="50"
              r="34"
              className={
                isLocked
                  ? 'fill-[#EAE5DB] stroke-[#B8AE9F] dark:fill-[#1F1A14] dark:stroke-[#78685A]'
                  : 'fill-[#FFF7E6] stroke-[#E23B3B]/45 dark:fill-[#1D1711] dark:stroke-[#FDE047]/65'
              }
              strokeWidth="1.4"
              strokeDasharray="4 2"
            />
            <text
              x="50"
              y="36"
              textAnchor="middle"
              fontSize={Number(value) >= 5 ? '8' : '9'}
              letterSpacing={Number(value) >= 5 ? '1.5' : '0'}
              className={
                isLocked
                  ? 'fill-[#6E675F] dark:fill-[#B8AE9F]'
                  : 'fill-[#DC2626] dark:fill-[#FEF08A]'
              }
              fontWeight="bold"
            >
              {Number(value) >= 5 ? '★★' : '★'}
            </text>
            <text
              x="50"
              y="62"
              textAnchor="middle"
              fontFamily="'Doto', Inter, sans-serif"
              fontWeight="700"
              fontSize="24"
              className={
                isLocked
                  ? 'fill-[#4B5563] dark:fill-[#E5DDD0]'
                  : 'fill-[#DC2626] dark:fill-[#FEF08A]'
              }
            >
              {value}
            </text>
          </svg>
        ) : (
          <svg viewBox="0 0 100 100" className="w-full h-full" aria-hidden="true">
            <defs>
              <radialGradient id={`g_streak_${value}_${isLocked ? 'lk' : 'un'}`} cx="40%" cy="35%" r="65%">
                <stop offset="0%" stopColor={isLocked ? '#384635' : '#2E6B1B'} />
                <stop offset="65%" stopColor={isLocked ? '#293327' : '#1B4610'} />
                <stop offset="100%" stopColor={isLocked ? '#1E251D' : '#102D08'} />
              </radialGradient>
            </defs>
            <path
              d={SCALLOP_PATH}
              fill={`url(#g_streak_${value}_${isLocked ? 'lk' : 'un'})`}
              stroke={isLocked ? '#748C6D' : '#4E9A31'}
              strokeWidth="1.6"
            />
            <circle
              cx="50"
              cy="50"
              r="34"
              fill="none"
              stroke={isLocked ? '#8BA682' : '#4CAF50'}
              strokeWidth="1.2"
              strokeDasharray="4 2"
              opacity={isLocked ? '0.45' : '0.4'}
            />
            {/* Compact flame centered cleanly ABOVE the streak numeral */}
            <path
              transform="translate(42, 22) scale(0.85)"
              d="M10 2h4v4h4v6h-2v4h-4v4H6v-4H4v-6h2V8h4z"
              fill={isLocked ? '#D1DEC9' : '#B6FF2E'}
            />
            <text
              x="50"
              y="67"
              textAnchor="middle"
              fontFamily="'Doto', Inter, sans-serif"
              fontWeight="700"
              fontSize="23"
              fill={isLocked ? '#E8F0E4' : '#B6FF2E'}
            >
              {value}
            </text>
          </svg>
        )}
      </div>

      <span className="text-[11.5px] sm:text-xs font-semibold text-[#3F3F46] dark:text-[#E7E0D3] mt-2 text-center tracking-tight">
        {label}
      </span>
      <span
        className={`text-[9.5px] font-semibold uppercase tracking-wider mt-0.5 ${
          isLocked
            ? 'text-[#6E675F] dark:text-[#B8AE9F]'
            : isMilestone
              ? 'text-[#DC2626] dark:text-[#FACC15]'
              : 'text-[#15803D] dark:text-[#86EFAC]'
        }`}
      >
        {isLocked ? 'साधनारत' : 'सिद्ध'}
      </span>
    </div>
  );
};
