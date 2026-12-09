import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Music, Play, Search, Sparkles, X } from 'lucide-react';
import { SectionBotCompanion } from '../common/SectionBotCompanion';
import { SanctuaryHubNav } from '../common/SanctuaryHubNav';
import ragaIndexData from '../../data/ragaIndex.json';
import { SacredDatabase } from '../../services/sacredDatabase';
import { extractPurePadaTitle } from '../../utils/padaTitle';
import { computeAshtayamaPhase, formatDevanagariNumerals } from '../../services/cacheService';
import { getInitialSsrNow } from '../../services/panchangService';
import { resetScrollToTop } from '../../utils/scrollTop';
import { seo, getCanonicalOrigin } from '../../services/seoService';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import { SacredPad } from '../../types/devotional';
import { getRagaArtworkVariations } from '../../services/devotionalVisuals';
import { toThumbAssetUrl } from '../../utils/thumbUrl';
import { SacredDarshanGallery } from '../common/SacredDarshanGallery';

interface RagaEntry {
  slug: string;
  name: string;
  cleanName: string;
  padas: string[];
  mood: RagaMoodId;
}

type RagaMoodId = 'all' | 'morning' | 'midday' | 'evening' | 'festival';

const MOOD_TABS: ReadonlyArray<{ id: RagaMoodId; label: string; hint: string }> = [
  { id: 'all', label: 'सभी राग', hint: 'समस्त' },
  { id: 'morning', label: 'प्रातः एवं मंगला', hint: 'Morning' },
  { id: 'midday', label: 'मध्याह्न एवं राजभोग', hint: 'Midday' },
  { id: 'evening', label: 'संध्या एवं निशि', hint: 'Evening' },
  { id: 'festival', label: 'पावस एवं उत्सव', hint: 'Utsav' },
];

export interface RagaDirectoryViewProps {
  initialRagaSlug?: string;
  onSelectRaga?: (slug: string | null) => void;
  onSelectPad?: (slug: string, pad?: SacredPad) => void;
  onPlayPad?: (pad: SacredPad) => void;
  onNavigateHome?: () => void;
  onOpenPadavali?: () => void;
}

const RAW_RAGA_INDEX = (
  (ragaIndexData as any)?.default || ragaIndexData || {}
) as Record<string, { name: string; padas: string[] }>;

function humanizeSlug(slug: string): string {
  return decodeURIComponent(slug)
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function cleanRagaDisplayName(raw: string): string {
  return raw.replace(/^(?:राग|rag|raga)\s+/i, '').trim() || raw.trim();
}

function classifyRagaMood(slug: string, name: string): Exclude<RagaMoodId, 'all'> {
  const s = `${slug} ${name}`.toLowerCase();
  if (/vibhas|विभास|bhairav|भैरव|bilawal|बिलावल|bilaval|lalit|ललित|ramkali|रामकली|asavari|आसावरी|devgandhar|गंधार|suha/.test(s)) {
    return 'morning';
  }
  if (/sarang|सारंग|gauri|गौरी|todi|तोड़ी|dhanashri|धनाश्री|sorath|सोरठ|jaitsri|जैतश्री|bairari|बैरारी/.test(s)) {
    return 'midday';
  }
  if (/malhar|मल्हार|मलार|basant|बसंत|holi|होरी|होली|hindol|हिंडोल|dhamar|धमार|phag|फाग|pancham/.test(s)) {
    return 'festival';
  }
  return 'evening';
}

export const RagaDirectoryView: React.FC<RagaDirectoryViewProps> = ({
  initialRagaSlug,
  onSelectRaga,
  onSelectPad,
  onPlayPad,
  onNavigateHome,
  onOpenPadavali,
}) => {
  const [activeSlug, setActiveSlug] = useState<string | null>(initialRagaSlug || null);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMood, setActiveMood] = useState<RagaMoodId>('all');
  const [showAllRagas, setShowAllRagas] = useState(false);
  const [page, setPage] = useState(1);
  const [loadingPlaySlug, setLoadingPlaySlug] = useState<string | null>(null);
  const [, setDbTick] = useState(0);

  useEffect(() => {
    setActiveSlug(initialRagaSlug || null);
    setPage(1);
  }, [initialRagaSlug]);

  useEffect(() => {
    const unsub = SacredDatabase.subscribe(() => setDbTick((t) => t + 1));
    SacredDatabase.initialize().catch(() => {});
    SacredDatabase.ensureSearchCatalogLoaded().catch(() => {});
    return unsub;
  }, []);

  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    resetScrollToTop();
  }, [activeSlug]);

  const allRagas = useMemo<RagaEntry[]>(() => {
    return Object.entries(RAW_RAGA_INDEX)
      .map(([slug, val]) => {
        const cleanName = cleanRagaDisplayName(val.name);
        return {
          slug,
          name: val.name,
          cleanName,
          padas: Array.isArray(val.padas) ? val.padas : [],
          mood: classifyRagaMood(slug, cleanName),
        };
      })
      .sort((a, b) => b.padas.length - a.padas.length);
  }, []);

  const activeRaga = useMemo(
    () => (activeSlug ? allRagas.find((r) => r.slug === activeSlug) || null : null),
    [activeSlug, allRagas]
  );

  // Use deterministic SSR date before syncing live Ashtayama on mount if desired
  const [ashtayama, setAshtayama] = useState(() =>
    computeAshtayamaPhase(getInitialSsrNow())
  );
  useEffect(() => {
    setAshtayama(computeAshtayamaPhase(new Date()));
  }, []);

  useEffect(() => {
    if (activeRaga) {
      seo.updateSEO({
        tab: 'padavali',
        ogType: 'website',
        title: `राग ${activeRaga.cleanName} के पावन पद (${activeRaga.padas.length} पद) • ब्रज रसिक संगीत | वृन्दोपनिषद् 2.0`,
        description: `शास्त्रीय राग ${activeRaga.cleanName} में निबद्ध ${activeRaga.padas.length} प्रामाणिक ब्रज रसिक पदों का मूल पाठ, रचयिता एवं भावार्थ संग्रह।`,
        canonicalUrl: `${getCanonicalOrigin()}/raga/${encodeURIComponent(activeRaga.slug)}`,
        collection: {
          name: `राग ${activeRaga.cleanName} पद संग्रह`,
          description: `शास्त्रीय राग ${activeRaga.cleanName} में निबद्ध ${activeRaga.padas.length} ब्रज रसिक पद।`,
          url: `${getCanonicalOrigin()}/raga/${encodeURIComponent(activeRaga.slug)}`,
        },
      });
    } else {
      seo.updateSEO({
        tab: 'padavali',
        ogType: 'website',
        title: `शास्त्रीय राग कोष (${allRagas.length} राग) • ब्रज रस पदावली | वृन्दोपनिषद् 2.0`,
        description: `श्री वृन्दावन रसिक वाणी में निबद्ध ${allRagas.length} शास्त्रीय एवं ब्रज लोक रागों (विभास, कल्याण, केदार, बिलावल, सारंग, मलार) के समस्त पावन पदों का संग्रह।`,
        canonicalUrl: `${getCanonicalOrigin()}/ragas`,
        collection: {
          name: `शास्त्रीय राग एवं ब्रज संगीत कोष (${allRagas.length} राग)`,
          description: `श्री वृन्दावन रसिक वाणी के ${allRagas.length} शास्त्रीय एवं ब्रज लोक राग।`,
          url: `${getCanonicalOrigin()}/ragas`,
        },
      });
    }
  }, [activeRaga, allRagas.length]);

  const filteredRagas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRagas.filter((r) => {
      if (activeMood !== 'all' && r.mood !== activeMood) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.cleanName.toLowerCase().includes(q) ||
        r.slug.toLowerCase().includes(q)
      );
    });
  }, [allRagas, searchQuery, activeMood]);

  // Surface top 6 landmark Ragas in Bento spotlight when viewing All unfiltered
  const landmarkRagas = useMemo(() => allRagas.slice(0, 6), [allRagas]);
  const isDefaultOverview = activeMood === 'all' && !searchQuery.trim();
  const visibleArchiveRagas = useMemo(() => {
    const base = isDefaultOverview ? filteredRagas.slice(6) : filteredRagas;
    if (showAllRagas || searchQuery.trim() || activeMood !== 'all') return base;
    return base.slice(0, 48);
  }, [filteredRagas, isDefaultOverview, showAllRagas, searchQuery, activeMood]);

  const PRAHAR_RECOMMENDED_RAGAS: Record<string, string[]> = {
    Mangala: ['विभास', 'भैरव', 'ललित', 'रामकली'],
    Shringar: ['बिलावल', 'आसावरी', 'देवगंधार', 'विभास'],
    Gwal: ['सारंग', 'गौरी', 'सोरठ', 'धनाश्री'],
    Rajbhog: ['सारंग', 'गौरी', 'धनाश्री', 'सोरठ'],
    Utthapan: ['गौरी', 'धनाश्री', 'भीमपलासी', 'मल्हार'],
    Sandhya: ['यमन', 'कल्याण', 'गौरी', 'केदारौ'],
    Shayana: ['केदारौ', 'विहाग', 'कान्हरौ', 'बसंत'],
  };

  const liveWatchSuggestedRagas = useMemo(() => {
    const activeNames =
      PRAHAR_RECOMMENDED_RAGAS[ashtayama.nameEnglish] || ['सारंग', 'विभास', 'कल्याण', 'केदारौ'];
    const hits: RagaEntry[] = [];
    for (const target of activeNames) {
      const lowerT = target.toLowerCase();
      const match = allRagas.find(
        (r) =>
          r.cleanName.toLowerCase().includes(lowerT) ||
          r.slug.includes(lowerT)
      );
      if (match && !hits.some((h) => h.slug === match.slug)) hits.push(match);
    }
    return hits.length > 0 ? hits.slice(0, 4) : allRagas.slice(0, 4);
  }, [ashtayama.nameEnglish, allRagas]);

  const handleOpenRaga = (e: React.MouseEvent<HTMLAnchorElement>, slug: string | null) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    setActiveSlug(slug);
    setPage(1);
    onSelectRaga?.(slug);
    resetScrollToTop();
  };

  if (activeRaga) {
    const pageSize = 48;
    const totalPages = Math.max(1, Math.ceil(activeRaga.padas.length / pageSize));
    const currentPage = Math.min(page, totalPages);
    const slice = activeRaga.padas.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    return (
      <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 pb-20 space-y-5">
        <SanctuaryHubNav active="ragas" onNavigateHome={onNavigateHome} />

        {/* Contextual Back + Full Reader Link */}
        <nav
          aria-label="Breadcrumb"
          className="rounded-[18px] bg-white px-4 py-2.5 shadow-[0_2px_12px_rgba(24,24,27,0.025)] flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs font-serif text-neutral-500 min-w-0">
            <a
              href="/ragas"
              onClick={(e) => handleOpenRaga(e, null)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FAF8F4] hover:bg-[#FEF08A] text-[#78350F] font-bold no-underline transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>समस्त {formatDevanagariNumerals(allRagas.length)} राग</span>
            </a>
            <span aria-hidden="true">/</span>
            <span className="font-bold text-[#18181B] truncate">
              राग {activeRaga.cleanName}
            </span>
          </div>

          {onOpenPadavali && (
            <a
              href="/padavali"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
                  e.preventDefault();
                  onOpenPadavali();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1C140D] text-[#FEF08A] text-xs font-serif font-bold no-underline shrink-0"
            >
              <span>पूर्ण ग्रंथ कक्ष</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </a>
          )}
        </nav>

        {/* Raga Hero Card */}
        <article
          style={{ cornerShape: 'squircle' } as React.CSSProperties}
          className="rounded-[26px] bg-white p-5 sm:p-7 shadow-[0_2px_16px_rgba(24,24,27,0.025)] space-y-4"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF08A] text-[#78350F] text-xs font-serif font-bold">
              <Music className="w-3.5 h-3.5" />
              <span>शास्त्रीय ब्रज संगीत राग</span>
            </span>
            <span className="px-3 py-1 rounded-full bg-[#FAF8F4] text-amber-900 text-xs font-mono font-bold">
              {formatDevanagariNumerals(activeRaga.padas.length)} पावन पद
            </span>
          </div>

          <h1 className="font-rozha text-2xl sm:text-4xl text-[#18181B] leading-tight">
            राग {activeRaga.cleanName} — पावन पद संग्रह
          </h1>

          <p className="text-sm sm:text-base text-neutral-600 font-laila leading-relaxed max-w-3xl">
            श्री धाम वृन्दावन की रसिक परंपरा में शास्त्रीय <strong>राग {activeRaga.cleanName}</strong> के अंतर्गत संकलित समस्त प्रामाणिक पद। किसी भी पद को मूल पाठ, शब्दार्थ एवं भावार्थ सहित पढ़ने के लिए स्पर्श करें।
          </p>

          <SacredDarshanGallery
            variations={getRagaArtworkVariations(
              { slug: activeRaga.slug, name: activeRaga.cleanName, mood: activeRaga.mood },
              4
            )}
            entityTitle={`राग ${activeRaga.cleanName}`}
            entitySubtitle="शास्त्रीय ब्रज संगीत दर्शन"
            variant="banner"
          />
        </article>

        {/* Padas Grid */}
        <section
          style={{ cornerShape: 'squircle' } as React.CSSProperties}
          className="rounded-[26px] bg-white p-4 sm:p-6 shadow-[0_2px_16px_rgba(24,24,27,0.025)] space-y-4"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap px-1">
            <h2 className="font-serif font-bold text-lg text-[#18181B]">
              पद अनुक्रमणिका ({formatDevanagariNumerals(activeRaga.padas.length)} पद)
            </h2>
            {totalPages > 1 && (
              <span className="text-xs font-mono text-neutral-500">
                पृष्ठ {formatDevanagariNumerals(page)} / {formatDevanagariNumerals(totalPages)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {slice.map((pSlug, idx) => {
              const pad = SacredDatabase.getPadById(pSlug);
              const pure = pad
                ? extractPurePadaTitle(pad.titleDevanagari).title
                : humanizeSlug(pSlug);
              const globalNum = (currentPage - 1) * pageSize + idx + 1;
              return (
                <div
                  key={pSlug}
                  className="rounded-[16px] bg-[#FAF8F4] hover:bg-[#F5EFE3] p-4 flex items-center justify-between gap-3 transition-colors"
                >
                  <a
                    href={`/pad/${encodeURIComponent(pSlug)}`}
                    onClick={(e) => {
                      if (onSelectPad && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                        e.preventDefault();
                        onSelectPad(pSlug, pad || undefined);
                      }
                    }}
                    className="flex items-start gap-3 min-w-0 flex-1 no-underline"
                  >
                    <span className="w-8 h-8 rounded-[8px] bg-[#FEF08A] text-[#78350F] font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      {globalNum}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-serif font-bold text-sm sm:text-base text-[#18181B] leading-snug line-clamp-2">
                        {pure}
                      </h3>
                      <p className="text-xs text-neutral-500 font-laila mt-0.5 truncate">
                        {pad?.author || 'ब्रज रसिक संत'}{' '}
                        <span className="inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                          <span aria-hidden="true">•</span>
                          <span>राग {activeRaga.cleanName}</span>
                        </span>
                      </p>
                    </div>
                  </a>

                  {pad && onPlayPad && (
                    <button
                      type="button"
                      disabled={loadingPlaySlug === pSlug}
                      aria-busy={loadingPlaySlug === pSlug}
                      onClick={async () => {
                        if (loadingPlaySlug) return;
                        setLoadingPlaySlug(pSlug);
                        try {
                          const resolved = pad.isStub ? (await SacredDatabase.fetchPadBySlug(pSlug)) || pad : pad;
                          onPlayPad(resolved);
                        } finally {
                          setLoadingPlaySlug(null);
                        }
                      }}
                      aria-label={`Play ${pure}`}
                      className="w-8 h-8 rounded-full bg-white hover:bg-[#FEF08A] disabled:opacity-60 text-[#78350F] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      {loadingPlaySlug === pSlug ? (
                        <IOSSpinner size="xs" theme="amber" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => {
                  setPage((p) => Math.max(1, p - 1));
                  resetScrollToTop();
                }}
                className="px-4 py-1.5 rounded-full bg-[#FAF8F4] hover:bg-[#F5EFE3] disabled:opacity-40 text-xs font-serif font-bold text-amber-950 cursor-pointer"
              >
                ← पिछला पृष्ठ
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => {
                  setPage((p) => Math.min(totalPages, p + 1));
                  resetScrollToTop();
                }}
                className="px-4 py-1.5 rounded-full bg-[#FEF08A] hover:bg-[#FDE047] disabled:opacity-40 text-xs font-serif font-bold text-[#78350F] cursor-pointer"
              >
                अगला पृष्ठ →
              </button>
            </div>
          )}
        </section>

        <SectionBotCompanion
          agentId="tungavidya"
          heading="Tungavidya Sakhi • Raga & Pad Sahayak"
          subtitle={`Ask Tungavidya Sakhi for Ashtayama time, mood & verses in Raga ${activeRaga.cleanName}`}
          quickPrompts={[`Explain Raga ${activeRaga.cleanName} mood`, 'Which Ashtayama phase is active now?']}
        />
      </div>
    );
  }

  // Main Archive Directory View (/ragas — 297 Classical Ragas)
  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 pb-20 space-y-5">
      <SanctuaryHubNav active="ragas" onNavigateHome={onNavigateHome} />

      {/* Editorial Header + Live Ashtayama Raga Spotlight */}
      <header
        style={{ cornerShape: 'squircle' } as React.CSSProperties}
        className="rounded-[26px] bg-white p-5 sm:p-7 shadow-[0_2px_16px_rgba(24,24,27,0.025)] space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF08A] text-[#78350F] text-xs font-serif font-bold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>अष्टयाम संगीत परंपरा • {formatDevanagariNumerals(allRagas.length)} राग कोष</span>
            </span>
            <h1 className="font-rozha text-2xl sm:text-4xl text-[#18181B] leading-tight">
              शास्त्रीय राग एवं ब्रज संगीत कोष
            </h1>
            <p className="text-xs sm:text-sm text-neutral-600 font-laila leading-relaxed">
              श्री वृन्दावन के अष्टयाम दर्शन में प्रहर के अनुसार गाए जाने वाले शास्त्रीय और ब्रज लोक राग—विभास, सारंग, कान्हरौ, गौरी, केदार, बिलावल व मल्हार।
            </p>
          </div>

          <label className="relative block w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowAllRagas(true);
              }}
              placeholder="राग खोजें (विभास, मल्हार, केदार...)"
              aria-label="राग खोजें"
              className="w-full h-10 pl-10 pr-9 rounded-full bg-[#FAF8F4] text-[16px] sm:text-sm text-[#18181B] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#FACC15]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="राग खोज साफ़ करें"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 p-0.5 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </label>
        </div>

        {/* Live Ashtayama Watch Recommendation Strip */}
        <div className="rounded-[18px] bg-[#FAF6EE] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-[#1C140D] text-[#FEF08A] flex items-center justify-center shrink-0">
              <Music className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-mono font-bold text-amber-800 uppercase">
                वर्तमान अष्टयाम वेला • {ashtayama.timeRange}
              </div>
              <div className="text-sm font-serif font-bold text-[#18181B] truncate">
                {ashtayama.nameDevanagari} सेवा के संस्तुत राग
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {liveWatchSuggestedRagas.map((rg) => (
              <a
                key={rg.slug}
                href={`/raga/${encodeURIComponent(rg.slug)}`}
                onClick={(e) => handleOpenRaga(e, rg.slug)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-[#FEF08A] text-xs font-serif font-bold text-[#18181B] no-underline shadow-[0_1px_2px_rgba(24,24,27,0.04)] transition-colors"
              >
                <span>{rg.cleanName}</span>
                <span className="text-[10px] font-mono text-amber-800">
                  {formatDevanagariNumerals(rg.padas.length)}
                </span>
              </a>
            ))}
          </div>
        </div>

        {/* Concentric Prahar Filter Pills */}
        <div className="flex items-center gap-1 p-1 rounded-[14px] bg-[#FAF8F4] overflow-x-auto no-scrollbar">
          {MOOD_TABS.map((m) => {
            const isCurrent = activeMood === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setActiveMood(m.id);
                  setShowAllRagas(false);
                }}
                className={`px-3.5 py-1.5 rounded-[10px] text-xs font-serif whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  isCurrent
                    ? 'bg-[#1C140D] text-[#FEF08A] font-bold'
                    : 'text-neutral-600 hover:text-neutral-900 font-semibold'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Top 6 Signature Rasik Ragas Spotlight Bento (unfiltered view only) */}
      {isDefaultOverview && landmarkRagas.length > 0 && (
        <section aria-label="प्रमुख रसिक राग" className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-rozha text-lg sm:text-xl text-[#18181B]">
              प्रमुख रसिक राग (सर्वाधिक संकलित)
            </h2>
            <span className="text-[11px] font-mono text-neutral-500">Top {formatDevanagariNumerals(landmarkRagas.length)} Signature</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {landmarkRagas.map((r) => {
              const ragaThumb = getRagaArtworkVariations(
                { slug: r.slug, name: r.cleanName, mood: r.mood },
                1
              )[0];
              return (
                <a
                  key={r.slug}
                  href={`/raga/${encodeURIComponent(r.slug)}`}
                  onClick={(e) => handleOpenRaga(e, r.slug)}
                  style={{ cornerShape: 'squircle' } as React.CSSProperties}
                  className="rounded-[20px] bg-white hover:bg-[#FEFCE8] p-4 sm:p-5 shadow-[0_2px_14px_rgba(24,24,27,0.025)] flex items-center justify-between gap-3 no-underline transition-colors group"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {ragaThumb ? (
                      <img
                        src={toThumbAssetUrl(ragaThumb.src)}
                        alt={`राग ${r.cleanName} — ${ragaThumb.label}`}
                        width={48}
                        height={48}
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 rounded-[12px] object-cover shrink-0 bg-[#EFE7D8]"
                        style={{ objectPosition: `center ${Math.round((ragaThumb.focusY ?? 0.35) * 100)}%` }}
                      />
                    ) : null}
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-mono font-semibold text-amber-800 uppercase">
                        {MOOD_TABS.find((t) => t.id === r.mood)?.hint || 'Raga'}
                      </div>
                      <h3 className="font-rozha text-lg text-[#18181B] group-hover:text-amber-900 truncate">
                        राग {r.cleanName}
                      </h3>
                      <p className="text-xs font-laila text-neutral-500">
                        {formatDevanagariNumerals(r.padas.length)} पावन पद संकलित
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-amber-800/70 shrink-0" />
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Complete Calm Index Directory (Zero repetitive loud badges) */}
      <section
        style={{ cornerShape: 'squircle' } as React.CSSProperties}
        className="rounded-[26px] bg-white p-4 sm:p-6 shadow-[0_2px_16px_rgba(24,24,27,0.025)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="font-rozha text-lg sm:text-xl text-[#18181B]">
            {isDefaultOverview
              ? 'समस्त राग अनुक्रमणिका'
              : `${MOOD_TABS.find((m) => m.id === activeMood)?.label || 'खोज'} (${formatDevanagariNumerals(filteredRagas.length)} राग)`}
          </h2>
          <span className="text-xs font-mono text-neutral-500">
            {formatDevanagariNumerals(visibleArchiveRagas.length)} / {formatDevanagariNumerals(isDefaultOverview ? Math.max(0, filteredRagas.length - 6) : filteredRagas.length)} प्रदर्शित
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {visibleArchiveRagas.map((r) => (
            <a
              key={r.slug}
              href={`/raga/${encodeURIComponent(r.slug)}`}
              onClick={(e) => handleOpenRaga(e, r.slug)}
              className="rounded-[12px] bg-[#FAF8F4] hover:bg-[#FEFCE8] px-3.5 py-3 flex items-center justify-between gap-2.5 no-underline transition-colors group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-[8px] bg-white text-amber-800 group-hover:bg-[#FEF08A] flex items-center justify-center shrink-0 transition-colors">
                  <Music className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-serif font-bold text-sm text-[#18181B] truncate">
                    {r.cleanName}
                  </h3>
                  <p className="text-[11px] font-mono text-neutral-500 truncate">
                    {formatDevanagariNumerals(r.padas.length)} पद • {r.slug}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-neutral-400 group-hover:text-amber-800 shrink-0" />
            </a>
          ))}
        </div>

        {filteredRagas.length === 0 && (
          <p className="text-center text-sm text-neutral-500 font-laila py-8">
            कोई मिलता राग नहीं मिला। कृपया अन्य राग का नाम लिखें।
          </p>
        )}

        {isDefaultOverview && !showAllRagas && filteredRagas.length > 54 && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => setShowAllRagas(true)}
              className="px-5 py-2 rounded-full bg-[#1C140D] hover:bg-[#2F2217] text-[#FEF08A] text-xs font-serif font-bold cursor-pointer transition-colors"
            >
              समस्त {formatDevanagariNumerals(allRagas.length)} राग देखें ({formatDevanagariNumerals(filteredRagas.length - 54)} और)
            </button>
          </div>
        )}
      </section>

      <SectionBotCompanion
        agentId="tungavidya"
        heading="Tungavidya Sakhi • Raga & Pad Sahayak"
        subtitle="Ask Tungavidya Sakhi which Raga fits the current Ashtayama watch or explore any Rasik pad"
        quickPrompts={['Which Raga fits morning Vibhas seva?', 'Show Hit Chaurasi Pad 1']}
      />
    </div>
  );
};
export default RagaDirectoryView;
