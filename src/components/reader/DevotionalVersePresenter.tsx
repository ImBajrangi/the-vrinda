import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  MapPin,
  BookOpen,
  ScrollText,
  Eye,
  EyeOff,
  AlignLeft,
  AlignCenter,
} from 'lucide-react';
import { parseDevotionalContent } from '../../utils/devotionalContentParser';
import { formatDevanagariNumerals } from '../../services/cacheService';
import {
  transliterateToIndicScript,
  getIndicScriptStyle,
  type IndicScriptId,
} from '../../utils/indicScript';

interface DevotionalVersePresenterProps {
  lines: string[];
  fontClass?: string;
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  textAlignClass?: string;
  currentTheme: {
    lineColor: string;
    titleColor: string;
    metaColor: string;
  };
  hideToolbar?: boolean;
  /** 'padavali' (default) preserves Braj Padavali rendering; 'shloka' renders Sanskrit epics cleanly without chorus pills */
  variant?: 'padavali' | 'shloka';
  /** Optional Pan-India Indic script for lossless phonetic rendering (defaults to 'dev') */
  script?: IndicScriptId;
  /** Optional Tamil consonant-class superscripts (e.g. க² க³ க⁴) for exact Sanskrit chanting */
  tamilSuperscripts?: boolean;
}

const SHLOKA_SPEAKER_RE =
  /^[\u0900-\u097F\s]{2,52}(?:उवाच|ऊचुः|ऊचु:)\s*(?:[।॥|:\-–—\d०-९.\s]*)$/u;
const SHLOKA_METER_RE = /^॥\s*(दोहा|चौपाई|सोरठा|छन्द|छंद|श्लोक|सवैया|कवित्त)\s*॥$/u;
const SHLOKA_STRAY_LINE_RE =
  /^(?:ॐ\s*नमश्चण्डिकायै|ध्यान|\(\s*[^)]{2,30}\s*\)|\d+\s*chapter|श्रीमद्भागवतपुराणम्\/.*|[।॥|]+|\*+|-+|मासपारायण|.*विश्राम|\([^)]*समाप्त\))$/iu;
const TRAILING_CITATION_RE = /\s*(?:॥|।।)\s*([\d०-९]+(?:\.[\d०-९]+)*(?:\s*[खगघक]?))\s*(?:॥|।।)\s*$/u;

function renderShlokaLayout(
  rawLines: string[],
  fontClass: string,
  lineColor: string,
  verseSizeClass: string,
  textAlignClass: string,
  script: IndicScriptId = 'dev',
  tamilSuperscripts: boolean = true
) {
  const toScript = (s: string) =>
    script === 'dev' ? s : transliterateToIndicScript(s, script, { tamilSuperscripts });
  const scriptStyle = getIndicScriptStyle(script);
  const resolvedFontClass = script === 'dev' ? fontClass : '';
  const cleaned = rawLines
    .map((l) => String(l || '').replace(/\s+/g, ' ').trim())
    .filter((l) => l && !SHLOKA_STRAY_LINE_RE.test(l));

  // Strip trailing dangling meter badge (e.g. "॥ दोहा ॥" at very end with no lines after it)
  while (cleaned.length > 0 && SHLOKA_METER_RE.test(cleaned[cleaned.length - 1])) {
    cleaned.pop();
  }

  type Block =
    | { kind: 'speaker'; text: string }
    | { kind: 'meter'; text: string }
    | { kind: 'stanza'; lines: string[]; citations: string[] };

  const blocks: Block[] = [];
  let bufLines: string[] = [];
  let bufCitations: string[] = [];

  const flushBuf = () => {
    if (bufLines.length > 0) {
      blocks.push({ kind: 'stanza', lines: bufLines, citations: bufCitations });
      bufLines = [];
      bufCitations = [];
    }
  };

  for (const line of cleaned) {
    if (SHLOKA_SPEAKER_RE.test(line)) {
      flushBuf();
      blocks.push({ kind: 'speaker', text: line.replace(/[।॥|:\-–—]+$/g, '').trim() });
      continue;
    }
    const mm = line.match(SHLOKA_METER_RE);
    if (mm) {
      flushBuf();
      const label = `॥ ${mm[1]} ॥`;
      const prev = blocks[blocks.length - 1];
      if (!(prev && prev.kind === 'meter' && prev.text === label)) {
        blocks.push({ kind: 'meter', text: label });
      }
      continue;
    }

    // Extract inline trailing verse reference marker (e.g. "॥ 1.1.26 ॥") so it renders cleanly BELOW the verse
    const citMatch = line.match(TRAILING_CITATION_RE);
    const pushBalanced = (textLine: string) => {
      const t = textLine.trim().replace(/\s+([।॥])/g, '$1');
      if (!t) return;
      // Break combined two-hemistich lines cleanly at single danda (।) so mobile screens don't wrap awkwardly mid-phrase
      if (t.length > 36 && /।\s+\S/.test(t)) {
        const subLines = t.split(/(?<=।)\s+/).map((s) => s.trim()).filter(Boolean);
        if (subLines.length >= 2) {
          for (const sl of subLines) bufLines.push(sl);
          return;
        }
      }
      bufLines.push(t);
    };
    if (citMatch) {
      const stripped = line.slice(0, citMatch.index).trim();
      const normalizedLine = stripped
        ? /[।॥|]$/.test(stripped)
          ? stripped
          : `${stripped}।`
        : '';
      if (normalizedLine) pushBalanced(normalizedLine);
      bufCitations.push(citMatch[1].trim());
    } else {
      pushBalanced(line);
    }
  }
  flushBuf();
  while (blocks.length > 0 && blocks[blocks.length - 1].kind === 'meter') {
    blocks.pop();
  }

  return (
    <div className={`space-y-4 py-1 select-text ${textAlignClass}`}>
      {blocks.map((blk, bIdx) => {
        if (blk.kind === 'speaker') {
          return (
            <p
              key={bIdx}
              className="text-xs sm:text-sm font-serif font-semibold text-amber-800 tracking-wide pt-0.5"
              style={scriptStyle}
            >
              — {toScript(blk.text)} —
            </p>
          );
        }
        if (blk.kind === 'meter') {
          return (
            <div key={bIdx} className="pt-1 select-none">
              <span
                className="inline-block px-3 py-0.5 rounded-full text-[11px] font-serif font-bold bg-[#FAF8F4] text-[#78350F] border border-amber-900/10"
                style={scriptStyle}
              >
                {toScript(blk.text)}
              </span>
            </div>
          );
        }
        const citationLabel =
          blk.citations.length === 1
            ? `॥ ${blk.citations[0]} ॥`
            : blk.citations.length > 1
              ? `॥ ${blk.citations[0]} – ${blk.citations[blk.citations.length - 1]} ॥`
              : '';
        return (
          <div key={bIdx} className="space-y-1.5 sm:space-y-2">
            {blk.lines.map((ln, lIdx) => (
              <p
                key={lIdx}
                className={`${resolvedFontClass} ${lIdx === 0 ? 'font-semibold' : 'font-normal sm:font-medium'} tracking-normal ${lineColor} ${verseSizeClass}`}
                style={scriptStyle}
              >
                {toScript(ln)}
              </p>
            ))}
            {citationLabel && (
              <p
                className="pt-1.5 text-center font-serif text-xs sm:text-sm font-semibold tracking-wider text-amber-800/85 select-none"
                style={scriptStyle}
              >
                {toScript(citationLabel)}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

export const DevotionalVersePresenter: React.FC<DevotionalVersePresenterProps> = ({
  lines,
  fontClass = 'font-laila',
  fontSize,
  textAlignClass: textAlignClassProp,
  currentTheme,
  hideToolbar = false,
  variant = 'padavali',
  script = 'dev',
  tamilSuperscripts = true,
}) => {
  const parsed = parseDevotionalContent(lines);
  const toScript = (s: string) =>
    script === 'dev' ? s : transliterateToIndicScript(s, script, { tamilSuperscripts });
  const scriptStyle = getIndicScriptStyle(script);
  const resolvedFontClass = script === 'dev' ? fontClass : '';

  // Reader Preferences: Default to centered alignment for classical rhythmic poetry
  const [alignment, setAlignment] = useState<'center' | 'left'>(() => {
    return parsed.hasStanzas ? 'center' : 'left';
  });
  const [showMeanings, setShowMeanings] = useState<boolean>(true);
  const [focusedStanzaIndex, setFocusedStanzaIndex] = useState<number | null>(null);

  // Alignment Toggle Elastic Sliding Indicator
  const alignRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const [alignPillStyle, setAlignPillStyle] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useEffect(() => {
    const updateAlignPill = () => {
      const el = alignRefs.current[alignment];
      if (el) {
        setAlignPillStyle({
          left: el.offsetLeft,
          width: el.offsetWidth,
          ready: true,
        });
      } else {
        setAlignPillStyle((prev) => ({ ...prev, ready: false }));
      }
    };
    updateAlignPill();
    const frame = requestAnimationFrame(updateAlignPill);
    const timer = setTimeout(updateAlignPill, 40);
    window.addEventListener('resize', updateAlignPill);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      window.removeEventListener('resize', updateAlignPill);
    };
  }, [alignment]);

  const verseSizeClass =
    fontSize === 'sm'
      ? 'text-[17px] sm:text-[19px] leading-[2.1]'
      : fontSize === 'md'
        ? 'text-[20px] sm:text-[22px] leading-[2.2]'
        : fontSize === 'lg'
          ? 'text-[23px] sm:text-[25px] leading-[2.3]'
          : 'text-[26px] sm:text-[28px] leading-[2.4]';

  const textAlignClass =
    hideToolbar && textAlignClassProp
      ? textAlignClassProp
      : alignment === 'center'
        ? 'text-center'
        : 'text-left';

  if (variant === 'shloka') {
    return renderShlokaLayout(
      lines,
      fontClass,
      currentTheme.lineColor,
      verseSizeClass,
      textAlignClassProp || 'text-center',
      script,
      tamilSuperscripts
    );
  }

  return (
    <div className="space-y-4 py-1 select-text">
      {/* Ease-of-Reading Utility Toolbar */}
      {!hideToolbar && (
        <div className="flex items-center justify-between pb-2 border-b border-amber-900/10 gap-2 flex-wrap text-xs">
          {/* Left: Reading guidance hint */}
          <span className="text-[11px] font-mono text-neutral-400 hidden sm:inline-flex items-center gap-1">
            <ScrollText className="w-3 h-3 text-amber-600" />
            <span>Focus Mode प्रारम्भ करें</span>
          </span>

          {/* Right: Alignment & Commentary Toggles */}
          <div className="flex items-center gap-1.5 ml-auto">
            {/* Poetic Stanza Layout Toggle (Center vs Left) with Elastic Sliding Indicator */}
            <div className="relative flex items-center bg-white/95 border border-neutral-200/80 shadow-2xs p-0.5 rounded-full">
              {/* Dynamic Elastic Sliding Indicator Bar */}
              {alignPillStyle.ready && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 bottom-0.5 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[340ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-[transform,width] z-0 shadow-2xs"
                  style={{
                    transform: `translate3d(${alignPillStyle.left}px, 0, 0)`,
                    width: `${alignPillStyle.width}px`,
                    left: 0,
                  }}
                />
              )}
              <button
                ref={(el) => {
                  alignRefs.current['center'] = el;
                }}
                type="button"
                onClick={() => setAlignment('center')}
                className={`relative z-10 h-6 px-2.5 rounded-full text-[10px] font-semibold flex items-center gap-1 transition-colors duration-150 cursor-pointer select-none ${alignment === 'center'
                    ? alignPillStyle.ready
                      ? 'text-[#422006] font-bold vrind-on-gold'
                      : 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                    : 'text-neutral-500 hover:text-neutral-900'
                  }`}
                title="संकीर्तन / मध्यस्थ लय (Centered)"
              >
                <AlignCenter className="w-2.5 h-2.5" />
                <span>मध्यस्थ</span>
              </button>
              <button
                ref={(el) => {
                  alignRefs.current['left'] = el;
                }}
                type="button"
                onClick={() => setAlignment('left')}
                className={`relative z-10 h-6 px-2.5 rounded-full text-[10px] font-semibold flex items-center gap-1 transition-colors duration-150 cursor-pointer select-none ${alignment === 'left'
                    ? alignPillStyle.ready
                      ? 'text-[#422006] font-bold vrind-on-gold'
                      : 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                    : 'text-neutral-500 hover:text-neutral-900'
                  }`}
                title="शास्त्रीय / वामस्थ पाठ (Left-aligned)"
              >
                <AlignLeft className="w-2.5 h-2.5" />
                <span>वामस्थ</span>
              </button>
            </div>

            {/* Toggle Inherent Meaning if present */}
            {parsed.hasVersePairs && (
              <button
                type="button"
                onClick={() => setShowMeanings(!showMeanings)}
                className="h-6 px-2.5 rounded-full text-[10px] font-mono font-semibold flex items-center gap-1 transition-colors cursor-pointer select-none bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200/80 shadow-2xs"
                title="भावार्थ दिखाएँ या छिपाएँ"
              >
                {showMeanings ? (
                  <>
                    <EyeOff className="w-2.5 h-2.5 text-amber-800" />
                    <span>केवल मूल</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-2.5 h-2.5 text-amber-800" />
                    <span>भावार्थ सहित</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Devotional Presentation Body */}
      <div className={`space-y-4 ${textAlignClass}`}>
        {parsed.units.map((unit, idx) => {
          // 1. Festive / Darshan Poem Title (e.g. "झूलन उत्सव संध्या दर्शन")
          if (unit.type === 'poem_title') {
            return (
              <div key={idx} className="text-center pt-2 pb-1 select-none">
                <h3 className={`inline-block px-3.5 py-1 rounded-full text-sm sm:text-base font-serif font-bold text-amber-950 bg-amber-100/60 border border-amber-300/40 ${fontClass}`}>
                  ॥ {unit.text} ॥
                </h3>
              </div>
            );
          }

          // 1B. Sacred Meter Badge (e.g. "॥ दोहा ॥", "॥ चौपाई ॥", "॥ सोरठा ॥")
          if (unit.type === 'meter_badge') {
            return (
              <div key={idx} className="flex items-center justify-center pt-2 pb-1 select-none">
                <span className="px-3.5 py-0.5 rounded-full text-xs font-serif font-bold bg-[#FEF08A] text-[#78350F] vrind-on-gold shadow-2xs border border-amber-300/60">
                  ॥ {unit.name} ॥
                </span>
              </div>
            );
          }

          // 2. Sacred Floral Garland Line (Pushpa Mala)
          if (unit.type === 'garland') {
            return (
              <div
                key={idx}
                className="py-2.5 sm:py-3.5 flex items-center justify-center select-none"
                aria-hidden="true"
              >
                <div className="flex items-center gap-2 sm:gap-3 text-amber-700/80">
                  <span className="h-px w-8 sm:w-16 bg-gradient-to-r from-transparent via-amber-400/50 to-amber-500/70" />
                  <div className="flex items-center gap-1.5 sm:gap-2 px-3 py-1 rounded-full bg-amber-50/60 border border-amber-900/10 shadow-2xs">
                    <span className="text-rose-500 text-xs sm:text-sm">❀</span>
                    <span className="w-1 h-1 rounded-full bg-amber-400/90" />
                    <span className="text-amber-600 text-xs sm:text-sm">✿</span>
                    <span className="w-1 h-1 rounded-full bg-emerald-700/70" title="तुलसी दल" />
                    <span className="text-amber-700 text-sm sm:text-base font-serif px-0.5">𑁍</span>
                    <span className="w-1 h-1 rounded-full bg-emerald-700/70" title="तुलसी दल" />
                    <span className="text-amber-600 text-xs sm:text-sm">✿</span>
                    <span className="w-1 h-1 rounded-full bg-amber-400/90" />
                    <span className="text-rose-500 text-xs sm:text-sm">❀</span>
                  </div>
                  <span className="h-px w-8 sm:w-16 bg-gradient-to-l from-transparent via-amber-400/50 to-amber-500/70" />
                </div>
              </div>
            );
          }

          // 3. Poetic Stanza Grouping (Couplets & Chhands with breathing pauses)
          if (unit.type === 'stanza') {
            const isFocused = focusedStanzaIndex === idx;

            return (
              <div
                key={idx}
                onClick={() => setFocusedStanzaIndex(isFocused ? null : idx)}
                className={`group/stanza relative py-2.5 px-2.5 sm:px-3.5 rounded-xl transition-colors duration-200 cursor-pointer ${isFocused
                    ? 'bg-amber-50/70'
                    : ''
                  }`}
                title="टैप करके इस चरण पर एकाग्रता पाठ करें"
              >
                {/* Floating Stanza Numeral Badge */}
                {unit.stanzaNumber && !hideToolbar && (parsed.units.filter((u) => u.type === 'stanza').length > 1 || !hideToolbar) && (
                  <span
                    className={`inline-block mb-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold transition-colors select-none ${isFocused
                        ? 'bg-[#FEF08A] text-[#78350F] vrind-on-gold'
                        : 'bg-amber-100/70 text-amber-800 border border-amber-900/10'
                      }`}
                  >
                    ॥ {formatDevanagariNumerals(unit.stanzaNumber)} ॥
                  </span>
                )}

                {/* Stanza Lines rendered with harmonious cadence */}
                <div className="space-y-1.5 sm:space-y-2">
                  {unit.lines.map((line, lIdx) => (
                    <p
                      key={lIdx}
                      className={`${resolvedFontClass} ${lIdx === 0 ? 'font-semibold' : 'font-normal sm:font-medium'
                        } tracking-normal ${currentTheme.lineColor} ${verseSizeClass}`}
                      style={scriptStyle}
                    >
                      {toScript(line)}
                    </p>
                  ))}
                </div>

                {/* Clean Sacred Spacing between Stanzas */}
                {idx < parsed.units.length - 1 && (
                  <div className="my-3 border-b border-amber-900/5" aria-hidden="true" />
                )}
              </div>
            );
          }

          // 4. Quoted Verse + Inherent Line-by-Line Meaning
          if (unit.type === 'verse_pair') {
            return (
              <div key={idx} className="space-y-2 py-1">
                {/* Sacred Metric Verse Line (मूल पद) */}
                <p
                  className={`${resolvedFontClass} font-semibold tracking-wide ${currentTheme.lineColor} ${verseSizeClass}`}
                  style={scriptStyle}
                >
                  {toScript(unit.verse)}
                </p>

                {/* Inherent Line-by-Line Meaning / Commentary (अन्वय / भावार्थ) */}
                {unit.meaning && showMeanings && (
                  <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 ring-1 ring-amber-400/25 dark:ring-amber-400/20 text-neutral-800 dark:text-amber-100/90 transition-colors text-left">
                    <span className="text-[10px] font-mono font-bold text-amber-900 bg-amber-200/80 px-1.5 py-0.5 rounded shrink-0 mt-0.5 select-none uppercase tracking-wider">
                      भावार्थ
                    </span>
                    <p
                      className={`${fontClass} text-sm sm:text-base leading-relaxed text-neutral-700 font-normal`}
                    >
                      {unit.meaning}
                    </p>
                  </div>
                )}
              </div>
            );
          }

          // 5. Section Header Badges (e.g. स्थान, दिव्य लीला)
          if (unit.type === 'section_header') {
            const isLocation = unit.title.includes('स्थान');
            const isLeela = unit.title.includes('लीला');
            const isKatha = unit.title.includes('कथा') || unit.title.includes('प्रसंग');

            return (
              <div key={idx} className="pt-3 pb-1 text-left">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono font-bold text-amber-950 bg-amber-50/90 border border-amber-900/10 shadow-2xs">
                  {isLocation ? (
                    <MapPin className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                  ) : isLeela ? (
                    <Sparkles className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                  ) : isKatha ? (
                    <BookOpen className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                  ) : (
                    <ScrollText className="w-3.5 h-3.5 text-amber-800 shrink-0" />
                  )}
                  <span>{unit.title}</span>
                </span>
                {unit.content && (
                  <p
                    className={`${fontClass} mt-2 text-base sm:text-lg leading-relaxed ${currentTheme.lineColor}`}
                  >
                    {unit.content}
                  </p>
                )}
              </div>
            );
          }

          // 6. Plain Prose Line
          return (
            <p
              key={idx}
              className={`${resolvedFontClass} font-normal tracking-normal ${currentTheme.lineColor} ${verseSizeClass}`}
              style={scriptStyle}
            >
              {toScript(unit.text)}
            </p>
          );
        })}
      </div>

      {/* Extracted Sacred Translation / Meaning (Commentary) */}
      {parsed.translations && parsed.translations.length > 0 && (
        <div className="mt-5 pt-3 border-t border-amber-900/10 text-left space-y-1.5 select-text">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1 select-none">
            <ScrollText className="w-3 h-3 text-amber-700" />
            <span>भावार्थ • English Commentary</span>
          </span>
          {parsed.translations.map((tr, tIdx) => (
            <p key={tIdx} className="text-xs sm:text-sm font-serif text-neutral-700 leading-relaxed font-normal">
              {tr}
            </p>
          ))}
        </div>
      )}

      {/* Attribution Footnote Citation */}
      {parsed.attribution && (
        <div className="mt-5 pt-3 border-t border-amber-900/10 flex items-center justify-end text-xs font-serif text-amber-900/90 italic gap-1.5">
          <ScrollText className="w-3.5 h-3.5 text-amber-700 opacity-80 shrink-0" />
          <span>— {parsed.attribution}</span>
        </div>
      )}
    </div>
  );
};
