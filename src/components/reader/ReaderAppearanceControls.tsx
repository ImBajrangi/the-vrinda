import React from 'react';
import { Palette, Type, BookOpen, AlignLeft, AlignCenter, AlignJustify, Gauge, Check, X } from 'lucide-react';

export type ReaderThemeOption = 'ivory' | 'mint' | 'chandan';
export type ReaderFontSizeOption = 'sm' | 'md' | 'lg' | 'xl';
export type ReaderFontFamilyOption = 'laila' | 'rozha' | 'native' | 'serif' | 'devanagari';
export type ReaderTextAlignOption = 'left' | 'center' | 'justify';
export type ReaderPlaybackPaceOption = '0.8x' | '1.0x' | '1.2x';

interface ReaderAppearanceControlsProps {
  readerTheme: ReaderThemeOption;
  fontSize: ReaderFontSizeOption;
  fontFamily: ReaderFontFamilyOption;
  textAlign: ReaderTextAlignOption;
  playbackPace: ReaderPlaybackPaceOption;
  onSetReaderTheme: (t: ReaderThemeOption) => void;
  onSetFontSize: (s: ReaderFontSizeOption) => void;
  onSetFontFamily: (f: ReaderFontFamilyOption) => void;
  onSetTextAlign: (a: ReaderTextAlignOption) => void;
  onSetPlaybackPace: (p: ReaderPlaybackPaceOption) => void;
  floating?: boolean;
  onClose?: () => void;
}

const THEME_CARDS: Array<{
  id: ReaderThemeOption;
  label: string;
  desc: string;
  cardBg: string;
  borderColor: string;
  activeRing: string;
  titleColor: string;
  subColor: string;
  swatchBg: string;
  swatchBorder: string;
}> = [
  {
    id: 'ivory',
    label: 'पावन पत्र',
    desc: 'Porcelain White',
    cardBg: 'bg-white dark:bg-[#241D15]',
    borderColor: 'border-neutral-200 dark:border-[#3A3024]',
    activeRing: 'ring-2 ring-neutral-900/15 dark:ring-[#FACC15]/40 border-neutral-900 dark:border-[#FACC15]',
    titleColor: 'text-[#0F172A] dark:text-[#F4EFE6]',
    subColor: 'text-neutral-500 dark:text-[#B8AE9F]',
    swatchBg: '#FFFFFF',
    swatchBorder: 'border-neutral-300',
  },
  {
    id: 'mint',
    label: 'तमाल निकुंज',
    desc: 'Tamal Green',
    cardBg: 'bg-[#F0FDF4] dark:bg-[#16261C]',
    borderColor: 'border-emerald-200 dark:border-emerald-900/60',
    activeRing: 'ring-2 ring-emerald-500/25 border-emerald-600 dark:border-emerald-400',
    titleColor: 'text-[#14532D] dark:text-emerald-200',
    subColor: 'text-emerald-700/80 dark:text-emerald-300/80',
    swatchBg: '#DCFCE7',
    swatchBorder: 'border-emerald-300',
  },
  {
    id: 'chandan',
    label: 'चन्दन प्रभा',
    desc: 'Chandan Gold',
    cardBg: 'bg-[#FAF7EE] dark:bg-[#282012]',
    borderColor: 'border-amber-200 dark:border-amber-800/60',
    activeRing: 'ring-2 ring-amber-500/25 border-amber-600 dark:border-[#FACC15]',
    titleColor: 'text-[#3D260F] dark:text-[#FEF08A]',
    subColor: 'text-amber-800/80 dark:text-amber-300/80',
    swatchBg: '#FEF08A',
    swatchBorder: 'border-amber-300',
  },
];

/**
 * Shared Typography & Sacred Ambiance Customizer Controls.
 * Outer radius 26px with 16px padding -> inner rectangular cards 10px (R_inner = R_outer - padding).
 */
export const ReaderAppearanceControls: React.FC<ReaderAppearanceControlsProps> = ({
  readerTheme,
  fontSize,
  fontFamily,
  textAlign,
  playbackPace,
  onSetReaderTheme,
  onSetFontSize,
  onSetFontFamily,
  onSetTextAlign,
  onSetPlaybackPace,
  floating = false,
  onClose,
}) => {
  return (
    <div className="native-drawer-surface p-4 rounded-[26px] bg-[#FFFDF9] dark:bg-[#191410] border border-amber-900/[0.14] dark:border-[#3A3024] space-y-4 text-[#18181B] dark:text-[#F4EFE6]">
      {floating && (
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-amber-900/10 dark:border-[#3A3024]">
          <div className="flex items-center gap-1.5 text-xs font-serif font-bold text-[#1C140D] dark:text-[#F4EFE6]">
            <Palette className="w-3.5 h-3.5 text-amber-600 dark:text-[#FACC15]" />
            <span>अक्षर व पवित्र परिवेश</span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="h-7 px-2.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11px] font-serif font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-colors"
              aria-label="सेटिंग्स बंद करें"
            >
              <Check className="w-3 h-3 stroke-[2.5]" />
              <span>हो गया</span>
              <X className="w-3 h-3 opacity-75" />
            </button>
          )}
        </div>
      )}

      {/* Sacred Ambiance Canvas Selection */}
      <div className="space-y-2">
        {!floating && (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-[#B8AE9F] font-mono">
              <Palette className="w-3.5 h-3.5 text-amber-600 dark:text-[#FACC15]" />
              <span>पवित्र परिवेश • Sacred Ambiance Theme</span>
            </div>
            <span className="text-[11px] text-neutral-400 font-mono hidden sm:inline">
              {readerTheme === 'ivory'
                ? 'Porcelain White Canvas'
                : readerTheme === 'mint'
                ? 'Tamal Green Grove Canvas'
                : 'Chandan Gold Sandalwood Canvas'}
            </span>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2 w-full">
          {THEME_CARDS.map((t) => {
            const isThemeActive = readerTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSetReaderTheme(t.id)}
                className={`group relative flex items-center justify-between p-2.5 sm:p-3 rounded-[10px] text-left transition-colors duration-200 cursor-pointer border ${
                  t.cardBg
                } ${isThemeActive ? `${t.activeRing} font-bold` : `${t.borderColor} opacity-85 hover:opacity-100`}`}
              >
                <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                  <div
                    className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full shrink-0 border ${t.swatchBorder} flex items-center justify-center`}
                    style={{ backgroundColor: t.swatchBg }}
                  >
                    {isThemeActive && <span className="w-2 h-2 rounded-full bg-[#422006]/75" />}
                  </div>
                  <div className="min-w-0">
                    <div className={`text-xs sm:text-sm font-semibold font-devanagari leading-snug truncate ${t.titleColor}`}>
                      {t.label}
                    </div>
                    <div className={`text-[10px] sm:text-[11px] font-mono leading-tight truncate hidden sm:block ${t.subColor}`}>
                      {t.desc}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Delicate Hairline Divider */}
      <div className="border-t border-amber-900/10 dark:border-[#3A3024]" />

      {/* 4 Symmetrical Reading & Audio Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 w-full">
        {/* Control 1: Font Size Stepper */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-500 dark:text-[#B8AE9F] uppercase tracking-wider font-mono">
            <Type className="w-3.5 h-3.5 text-neutral-400" />
            <span>Font Size</span>
          </div>
          <div className="relative flex items-center p-1 bg-neutral-100/90 dark:bg-[#241D15] dark:border dark:border-[#3A3024] rounded-full w-full">
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 rounded-full bg-[#FEF08A] pointer-events-none transition-transform duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform"
              style={{
                width: 'calc((100% - 8px) / 4)',
                left: '4px',
                transform: `translateX(${['sm', 'md', 'lg', 'xl'].indexOf(fontSize) * 100}%)`,
              }}
            />
            {[
              { id: 'sm' as ReaderFontSizeOption, label: 'Small' },
              { id: 'md' as ReaderFontSizeOption, label: 'Normal' },
              { id: 'lg' as ReaderFontSizeOption, label: 'Large' },
              { id: 'xl' as ReaderFontSizeOption, label: 'Extra' },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onSetFontSize(s.id)}
                className={`relative z-10 flex-1 py-1 rounded-full text-xs font-semibold transition-colors duration-200 cursor-pointer text-center ${
                  fontSize === s.id
                    ? 'text-[#422006] font-bold vrind-on-gold'
                    : 'text-neutral-600 dark:text-[#C4BCAE] hover:text-neutral-900 dark:hover:text-[#F4EFE6]'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Control 2: Typeface */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-500 dark:text-[#B8AE9F] uppercase tracking-wider font-mono">
            <BookOpen className="w-3.5 h-3.5 text-neutral-400" />
            <span>Typeface (फॉन्ट शैली)</span>
          </div>
          <div className="relative flex items-center p-1 bg-neutral-100/90 dark:bg-[#241D15] dark:border dark:border-[#3A3024] rounded-full w-full">
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 rounded-full bg-[#FEF08A] pointer-events-none transition-transform duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform"
              style={{
                width: 'calc((100% - 8px) / 3)',
                left: '4px',
                transform: `translateX(${
                  fontFamily === 'rozha'
                    ? 100
                    : fontFamily === 'native' || fontFamily === 'devanagari'
                    ? 200
                    : 0
                }%)`,
              }}
            />
            <button
              type="button"
              onClick={() => onSetFontFamily('laila')}
              className={`relative z-10 flex-1 py-1 px-1 rounded-full text-xs font-semibold transition-colors duration-200 cursor-pointer text-center font-laila ${
                fontFamily === 'laila' || fontFamily === 'serif'
                  ? 'text-[#422006] font-bold vrind-on-gold'
                  : 'text-neutral-600 dark:text-[#C4BCAE] hover:text-neutral-900 dark:hover:text-[#F4EFE6]'
              }`}
            >
              Laila (काव्य)
            </button>
            <button
              type="button"
              onClick={() => onSetFontFamily('rozha')}
              className={`relative z-10 flex-1 py-1 px-1 rounded-full text-xs font-semibold transition-colors duration-200 cursor-pointer text-center font-rozha ${
                fontFamily === 'rozha'
                  ? 'text-[#422006] font-bold vrind-on-gold'
                  : 'text-neutral-600 dark:text-[#C4BCAE] hover:text-neutral-900 dark:hover:text-[#F4EFE6]'
              }`}
            >
              Rozha (राजसी)
            </button>
            <button
              type="button"
              onClick={() => onSetFontFamily('native')}
              className={`relative z-10 flex-1 py-1 px-1 rounded-full text-xs font-semibold transition-colors duration-200 cursor-pointer text-center font-native ${
                fontFamily === 'native' || fontFamily === 'devanagari'
                  ? 'text-[#422006] font-bold vrind-on-gold'
                  : 'text-neutral-600 dark:text-[#C4BCAE] hover:text-neutral-900 dark:hover:text-[#F4EFE6]'
              }`}
            >
              System (आधुनिक)
            </button>
          </div>
        </div>

        {/* Control 3: Alignment */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-500 dark:text-[#B8AE9F] uppercase tracking-wider font-mono">
            <AlignLeft className="w-3.5 h-3.5 text-neutral-400" />
            <span>Alignment</span>
          </div>
          <div className="relative flex items-center p-1 bg-neutral-100/90 dark:bg-[#241D15] dark:border dark:border-[#3A3024] rounded-full w-full">
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 rounded-full bg-[#FEF08A] pointer-events-none transition-transform duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform"
              style={{
                width: 'calc((100% - 8px) / 3)',
                left: '4px',
                transform: `translateX(${['left', 'center', 'justify'].indexOf(textAlign) * 100}%)`,
              }}
            />
            {[
              { id: 'left' as ReaderTextAlignOption, label: 'Left', icon: AlignLeft },
              { id: 'center' as ReaderTextAlignOption, label: 'Center', icon: AlignCenter },
              { id: 'justify' as ReaderTextAlignOption, label: 'Justified', icon: AlignJustify },
            ].map((a) => {
              const Icon = a.icon;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onSetTextAlign(a.id)}
                  className={`relative z-10 flex-1 py-1 px-1.5 rounded-full text-xs font-semibold flex items-center justify-center gap-1 transition-colors duration-200 cursor-pointer ${
                    textAlign === a.id
                      ? 'text-[#422006] font-bold vrind-on-gold'
                      : 'text-neutral-600 dark:text-[#C4BCAE] hover:text-neutral-900 dark:hover:text-[#F4EFE6]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden xl:inline">{a.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Control 4: Recitation Audio Pace */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-neutral-500 dark:text-[#B8AE9F] uppercase tracking-wider font-mono">
            <Gauge className="w-3.5 h-3.5 text-neutral-400" />
            <span>Audio Pace</span>
          </div>
          <div className="relative flex items-center p-1 bg-neutral-100/90 dark:bg-[#241D15] dark:border dark:border-[#3A3024] rounded-full w-full">
            <span
              aria-hidden="true"
              className="absolute top-1 bottom-1 rounded-full bg-[#FEF08A] pointer-events-none transition-transform duration-[320ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform"
              style={{
                width: 'calc((100% - 8px) / 3)',
                left: '4px',
                transform: `translateX(${Math.max(0, ['0.8x', '1.0x', '1.2x'].indexOf(playbackPace)) * 100}%)`,
              }}
            />
            {(['0.8x', '1.0x', '1.2x'] as const).map((pace) => (
              <button
                key={pace}
                type="button"
                onClick={() => onSetPlaybackPace(pace)}
                className={`relative z-10 flex-1 py-1 rounded-full text-xs font-mono font-semibold transition-colors duration-200 cursor-pointer text-center ${
                  playbackPace === pace
                    ? 'text-[#422006] font-bold vrind-on-gold'
                    : 'text-neutral-600 dark:text-[#C4BCAE] hover:text-neutral-900 dark:hover:text-[#F4EFE6]'
                }`}
              >
                {pace}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
