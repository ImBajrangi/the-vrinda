import React, { useMemo, useState } from 'react';
import { SectionBotCompanion } from '../common/SectionBotCompanion';
import { SanctuaryHubNav } from '../common/SanctuaryHubNav';
import {
  BookOpen,
  Search,
  ChevronRight,
  Sparkles,
  CalendarHeart,
  Award,
  Heart,
  MapPin,
  ShieldCheck,
  Globe,
  X,
} from 'lucide-react';
import {
  KNOWLEDGE_CATALOG,
  KNOWLEDGE_CATEGORIES,
  KnowledgeCatalogItem,
  KnowledgeCategoryId,
} from '../../data/knowledgeCatalog';
import { formatDevanagariNumerals } from '../../services/cacheService';

export interface KnowledgeBaseHubViewProps {
  onNavigateHome?: () => void;
  onSelectGuide?: (slug: string) => void;
  onOpenGlossary?: () => void;
  onOpenFestivals?: () => void;
}

export const KnowledgeBaseHubView: React.FC<KnowledgeBaseHubViewProps> = ({
  onNavigateHome,
  onSelectGuide,
  onOpenGlossary,
  onOpenFestivals,
}) => {
  const [lang, setLang] = useState<'hi' | 'en'>('hi');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<KnowledgeCategoryId>('all');

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: KNOWLEDGE_CATALOG.length };
    for (const art of KNOWLEDGE_CATALOG) {
      counts[art.category] = (counts[art.category] || 0) + 1;
    }
    return counts;
  }, []);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return KNOWLEDGE_CATALOG.filter((art) => {
      const matchesCat = activeCategory === 'all' || art.category === activeCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        art.titleHi.toLowerCase().includes(q) ||
        art.titleEn.toLowerCase().includes(q) ||
        art.descHi.toLowerCase().includes(q) ||
        art.descEn.toLowerCase().includes(q) ||
        art.slug.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, activeCategory]);

  // Curated Essential Pillars spotlighted when viewing 'all' with no active search
  const isOverviewMode = activeCategory === 'all' && !searchQuery.trim();
  const featuredPillars = useMemo(() => {
    if (!isOverviewMode) return [];
    const preferred = [
      KNOWLEDGE_CATALOG.find((k) => k.slug === 'core-philosophy') || KNOWLEDGE_CATALOG[4],
      KNOWLEDGE_CATALOG.find((k) => k.slug === 'what-is-vrindopnishad') || KNOWLEDGE_CATALOG[0],
    ].filter(Boolean) as KnowledgeCatalogItem[];
    return preferred;
  }, [isOverviewMode]);

  const listArticles = useMemo(() => {
    if (!isOverviewMode || featuredPillars.length === 0) return filteredArticles;
    const featSet = new Set(featuredPillars.map((f) => f.slug));
    return filteredArticles.filter((a) => !featSet.has(a.slug));
  }, [filteredArticles, isOverviewMode, featuredPillars]);

  const handleCardNavigation = (
    e: React.MouseEvent<HTMLAnchorElement>,
    item: KnowledgeCatalogItem
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (item.href === '/glossary' && onOpenGlossary) {
      e.preventDefault();
      onOpenGlossary();
    } else if (item.href.startsWith('/festivals') && onOpenFestivals && !item.isGuide) {
      e.preventDefault();
      window.history.pushState({}, '', item.href);
      window.dispatchEvent(new PopStateEvent('popstate'));
    } else if (item.isGuide && onSelectGuide) {
      e.preventDefault();
      onSelectGuide(item.slug);
    }
  };

  const renderCategoryIcon = (cat: KnowledgeCatalogItem['category']) => {
    switch (cat) {
      case 'philosophy':
        return <Award className="w-3.5 h-3.5 text-amber-700" />;
      case 'traditions':
        return <Heart className="w-3.5 h-3.5 text-rose-600" />;
      case 'concepts':
        return <Sparkles className="w-3.5 h-3.5 text-amber-600" />;
      case 'guides':
        return <MapPin className="w-3.5 h-3.5 text-emerald-700" />;
      case 'festivals':
        return <CalendarHeart className="w-3.5 h-3.5 text-amber-700" />;
      default:
        return <ShieldCheck className="w-3.5 h-3.5 text-neutral-600" />;
    }
  };

  const getCategoryLabel = (catId: KnowledgeCatalogItem['category']) => {
    const found = KNOWLEDGE_CATEGORIES.find((c) => c.id === catId);
    return lang === 'hi' ? found?.labelHi : found?.labelEn;
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 pb-20 space-y-5">
      <SanctuaryHubNav active="knowledge-base" onNavigateHome={onNavigateHome} />

      {/* Editorial Masthead */}
      <header
        style={{ cornerShape: 'squircle' } as React.CSSProperties}
        className="rounded-[26px] bg-white p-5 sm:p-7 shadow-[0_2px_14px_rgba(24,24,27,0.025)] space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF08A] text-[#78350F] text-xs font-serif font-bold">
              <BookOpen className="w-3.5 h-3.5" />
              <span>
                {lang === 'hi'
                  ? `सनातन ज्ञानकोश एवं रसिक विकी • ${formatDevanagariNumerals(KNOWLEDGE_CATALOG.length)} प्रामाणिक ग्रंथ-लेख`
                  : `Sanctuary Knowledge Wiki • ${KNOWLEDGE_CATALOG.length} Curated Guides`}
              </span>
            </span>
            <h1 className="font-rozha text-2xl sm:text-4xl font-bold text-neutral-900">
              {lang === 'hi' ? 'वृन्दोपनिषद् ज्ञानकोश व साधक निर्देशिका' : 'Vrindopnishad Vedic & Rasik Wiki'}
            </h1>
            <p className="text-xs sm:text-sm font-serif text-neutral-600 leading-relaxed">
              {lang === 'hi'
                ? 'रसिक सम्प्रदायों का इतिहास, अचिन्त्य भेदाभेद दर्शन, नित्य विहार, परिक्रमा मार्ग, उत्सव एवं आध्यात्मिक शब्दावली का सम्पूर्ण अध्ययन केन्द्र।'
                : 'Philosophical treatises, Braj lineages, festival heritage, temple parikrama routes, and Braj terminology crafted for contemplative study.'}
            </p>
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            <label className="relative flex-1 lg:w-72">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={lang === 'hi' ? 'दर्शन, संत या लेख खोजें...' : 'Search guides, philosophy...'}
                aria-label="Search Knowledge Base"
                className="w-full h-10 pl-10 pr-8 rounded-full bg-[#FAF8F4] text-[16px] sm:text-sm font-serif text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#FACC15]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 p-0.5 rounded-full cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </label>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'hi' ? 'en' : 'hi'))}
              className="h-10 inline-flex items-center gap-1.5 px-4 rounded-full bg-[#1C140D] hover:bg-[#2F2217] text-[#FEF08A] text-xs font-serif font-bold transition-colors cursor-pointer shrink-0"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'EN' : 'हिन्दी'}</span>
            </button>
          </div>
        </div>

        {/* Concentric Category Capsule Strip */}
        <div className="flex items-center gap-1 p-1 rounded-[14px] bg-[#FAF8F4] overflow-x-auto no-scrollbar">
          {KNOWLEDGE_CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            const count = categoryCounts[cat.id] || 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-xs font-serif whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#1C140D] text-[#FEF08A] font-bold'
                    : 'text-neutral-600 hover:text-neutral-900 font-semibold'
                }`}
              >
                <span>{lang === 'hi' ? cat.labelHi : cat.labelEn}</span>
                <span className={`text-[10px] font-mono ${active ? 'text-[#FEF08A]/85' : 'text-neutral-400'}`}>
                  {lang === 'hi' ? formatDevanagariNumerals(count) : count}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Essential Pillars 2-Card Spotlight */}
      {featuredPillars.length > 0 && (
        <section aria-label="Essential Pillars" className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {featuredPillars.map((item, idx) => (
            <a
              key={item.slug}
              href={item.href}
              onClick={(e) => handleCardNavigation(e, item)}
              style={{ cornerShape: 'squircle' } as React.CSSProperties}
              className={`rounded-[22px] p-5 sm:p-6 shadow-[0_2px_14px_rgba(24,24,27,0.025)] flex flex-col justify-between gap-4 no-underline transition-colors group ${
                idx === 0 ? 'bg-[#FEF9C3]/75 hover:bg-[#FEF08A]/80' : 'bg-[#FAF6EE] hover:bg-[#F3EBD8]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-white/90 text-[11px] font-serif font-bold text-[#78350F]">
                    {renderCategoryIcon(item.category)}
                    <span>{lang === 'hi' ? 'प्रमुख आधारभूत पाठ' : 'Essential Pillar'}</span>
                  </span>
                  <span className="text-[11px] font-mono font-bold text-amber-900">
                    ०{formatDevanagariNumerals(idx + 1)} • {item.readTime}
                  </span>
                </div>

                <h2 className="font-rozha text-xl sm:text-2xl text-[#18181B] leading-snug">
                  {lang === 'hi' ? item.titleHi : item.titleEn}
                </h2>
                <p className="text-xs sm:text-sm font-laila text-neutral-700 leading-relaxed line-clamp-2">
                  {lang === 'hi' ? item.descHi : item.descEn}
                </p>
              </div>

              <div className="flex items-center justify-between text-xs font-serif font-bold text-[#78350F]">
                <span className="text-neutral-500 font-normal">
                  {lang === 'hi' ? item.titleEn : item.titleHi}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span>{lang === 'hi' ? 'विस्तार से पढ़ें' : 'Read Guide'}</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </div>
            </a>
          ))}
        </section>
      )}

      {/* Clean Quiet Directory Cards */}
      {filteredArticles.length === 0 ? (
        <div className="rounded-[24px] bg-white p-12 text-center shadow-[0_2px_14px_rgba(24,24,27,0.025)] space-y-2">
          <BookOpen className="w-10 h-10 text-amber-300 mx-auto" />
          <p className="font-serif font-bold text-neutral-700">
            {lang === 'hi' ? 'खोज के अनुसार कोई लेख नहीं मिला।' : 'No knowledge articles matched your search.'}
          </p>
        </div>
      ) : (
        <section
          style={{ cornerShape: 'squircle' } as React.CSSProperties}
          className="rounded-[26px] bg-white p-4 sm:p-6 shadow-[0_2px_14px_rgba(24,24,27,0.025)]"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {listArticles.map((item, idx) => (
              <a
                key={item.slug}
                href={item.href}
                onClick={(e) => handleCardNavigation(e, item)}
                className="rounded-[16px] bg-[#FAF8F4] hover:bg-[#FEFCE8] p-4 sm:p-5 flex flex-col justify-between gap-3.5 no-underline transition-colors group"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[7px] bg-white text-[11px] font-serif font-bold text-amber-900">
                      {renderCategoryIcon(item.category)}
                      <span>{getCategoryLabel(item.category)}</span>
                    </span>
                    <span className="text-[11px] font-mono text-neutral-400">
                      {formatDevanagariNumerals(idx + (isOverviewMode ? 3 : 1))} • {item.readTime}
                    </span>
                  </div>

                  <h2 className="font-rozha text-lg text-neutral-900 group-hover:text-amber-900 transition-colors leading-snug">
                    {lang === 'hi' ? item.titleHi : item.titleEn}
                  </h2>

                  <p className="text-xs font-laila text-neutral-600 leading-relaxed line-clamp-2">
                    {lang === 'hi' ? item.descHi : item.descEn}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-amber-900/[0.06] text-[11px]">
                  <span className="font-serif text-neutral-400 truncate">
                    {lang === 'hi' ? item.titleEn : item.titleHi}
                  </span>
                  <span className="inline-flex items-center gap-0.5 font-serif font-bold text-amber-900 shrink-0">
                    <span>{lang === 'hi' ? 'अध्ययन' : 'Read'}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      <SectionBotCompanion
        agentId="sudevi"
        heading="Sudevi Sakhi • Panchang & Knowledge Navigator"
        subtitle="Ask Sudevi Sakhi for today's Braj Tithi, Ekadashi calendar, or guidance across Vrindopnisad epics"
        quickPrompts={['Today Panchang Tithi & Nakshatra', 'Guide me through Braj Rasik Sampradayas']}
      />
    </div>
  );
};

export default KnowledgeBaseHubView;
