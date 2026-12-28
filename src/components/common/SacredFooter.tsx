import React from 'react';
import { BookOpen, Sparkles, Compass, ShieldCheck, ArrowUpRight } from 'lucide-react';
import { NavTab } from './FloatingNavbar';
import { resetScrollToTop } from '../../utils/scrollTop';

interface SacredFooterProps {
  onSelectTab?: (tab: NavTab) => void;
  onNavigatePath?: (path: string) => void;
}

export const SacredFooter: React.FC<SacredFooterProps> = ({
  onSelectTab,
  onNavigatePath,
}) => {
  const handleInternalLink = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string,
    tab?: NavTab
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || href.startsWith('http')) return;
    if (tab && onSelectTab) {
      e.preventDefault();
      onSelectTab(tab);
      resetScrollToTop();
      return;
    }
    if (onNavigatePath) {
      e.preventDefault();
      onNavigatePath(href);
      resetScrollToTop();
    }
  };

  return (
    <footer
      aria-label="वृन्दोपनिषद् सनातन निर्देशिका (Sanctuary Directory)"
      className="relative w-full mt-auto rounded-t-[28px] sm:rounded-t-[36px] rounded-b-none overflow-hidden bg-white dark:bg-[#17130F] border-t border-amber-900/10 dark:border-white/[0.08] pt-8 sm:pt-12 font-serif"
    >
      <div className="w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12">
      {/* Editorial Top Identity Strip */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-7 mb-7 border-b border-amber-900/10 dark:border-white/[0.07]">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] uppercase text-amber-800 dark:text-[#FACC15]">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 dark:bg-[#FACC15]" aria-hidden="true" />
            <span>॥ श्रीराधावल्लभो जयति ॥</span>
          </div>
          <p className="font-laila text-sm sm:text-[15px] text-[#4A3B2D] dark:text-[#D6CCBE] max-w-xl leading-relaxed">
            निःशुल्क सनातन महाग्रंथ, ब्रज रसिक वाणी व अष्टयाम नित्य सेवा का शांत डिजिटल आश्रम।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href="/padavali"
            onClick={(e) => handleInternalLink(e, '/padavali', 'padavali')}
            className="h-9 px-4 rounded-full bg-[#FAF6EE] dark:bg-[#241E18] hover:bg-[#F3ECE0] dark:hover:bg-[#2E261E] border border-amber-900/10 dark:border-white/[0.08] text-xs font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1 no-underline transition-colors"
          >
            <span>रसिक वाणी</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
          </a>
          <a
            href="/music"
            onClick={(e) => handleInternalLink(e, '/music')}
            className="h-9 px-4 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-bold inline-flex items-center gap-1 no-underline transition-colors"
          >
            <span>भक्ति संगीत</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-75" />
          </a>
        </div>
      </div>

      {/* Balanced 4-Column Sanctuary Directory */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-8 relative z-10">
        {/* Column 1: Mahagranth & Padavali Hubs */}
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-[#FACC15]">
            <BookOpen className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
            <span>महाग्रन्थ व रसिक वाणी</span>
          </div>
          <ul className="space-y-2 text-[12.5px] text-neutral-600 dark:text-[#B8AE9F]">
            <li>
              <a
                href="/grantha/valmiki-ramayana"
                onClick={(e) => handleInternalLink(e, '/grantha/valmiki-ramayana')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                श्रीमद् वाल्मीकि रामायण
              </a>
            </li>
            <li>
              <a
                href="/grantha/shrimad-bhagavatam"
                onClick={(e) => handleInternalLink(e, '/grantha/shrimad-bhagavatam')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                श्रीमद् भागवत महापुराण
              </a>
            </li>
            <li>
              <a
                href="/grantha/ramcharitmanas"
                onClick={(e) => handleInternalLink(e, '/grantha/ramcharitmanas')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                श्री रामचरितमानस
              </a>
            </li>
            <li>
              <a
                href="/grantha/bhagavad-gita"
                onClick={(e) => handleInternalLink(e, '/grantha/bhagavad-gita')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                श्रीमद्भगवद्गीता
              </a>
            </li>
            <li>
              <a
                href="/granthas"
                onClick={(e) => handleInternalLink(e, '/granthas', 'granthas')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                सनातन महाग्रंथ व समस्त २९ ग्रंथ
              </a>
            </li>
            <li>
              <a
                href="/padavali"
                onClick={(e) => handleInternalLink(e, '/padavali', 'padavali')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                रसिक वाणी व पदावली (१५,२१३ पद)
              </a>
            </li>
            <li>
              <a
                href="/ragas"
                onClick={(e) => handleInternalLink(e, '/ragas')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                शास्त्रीय राग अनुक्रमणिका
              </a>
            </li>
          </ul>
        </div>

        {/* Column 2: Sacred Collections & Festivals */}
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-[#FACC15]">
            <Compass className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
            <span>पावन संकलन व उत्सव</span>
          </div>
          <ul className="space-y-2 text-[12.5px] text-neutral-600 dark:text-[#B8AE9F]">
            <li>
              <a
                href="/rituals"
                onClick={(e) => handleInternalLink(e, '/rituals', 'rituals')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                नित्य आरती, चालीसा व स्तोत्र
              </a>
            </li>
            <li>
              <a
                href="/stories"
                onClick={(e) => handleInternalLink(e, '/stories', 'stories')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                दिव्य कथा व लीला अमृत
              </a>
            </li>
            <li>
              <a
                href="/biographies"
                onClick={(e) => handleInternalLink(e, '/biographies', 'biographies')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                सनातन संत व ऋषि चरित्र
              </a>
            </li>
            <li>
              <a
                href="/places"
                onClick={(e) => handleInternalLink(e, '/places', 'places')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                पावन तीर्थ व ब्रज धाम
              </a>
            </li>
            <li>
              <a
                href="/festivals"
                onClick={(e) => handleInternalLink(e, '/festivals')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                ब्रज महोत्सव (झूलन, राधाष्टमी, शरद रास)
              </a>
            </li>
            <li>
              <a
                href="/themes"
                onClick={(e) => handleInternalLink(e, '/themes')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                ब्रज लीला प्रसंग व पद संग्रह
              </a>
            </li>
            <li>
              <a
                href="/glossary"
                onClick={(e) => handleInternalLink(e, '/glossary')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                ब्रजभाषा आध्यात्मिक शब्दकोश
              </a>
            </li>
          </ul>
        </div>

        {/* Column 3: Sanctuary Philosophy & Seeker Guides */}
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-[#FACC15]">
            <Sparkles className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
            <span>ज्ञानकोश व मार्गदर्शिकाएँ</span>
          </div>
          <ul className="space-y-2 text-[12.5px] text-neutral-600 dark:text-[#B8AE9F]">
            <li>
              <a
                href="/knowledge-base"
                onClick={(e) => handleInternalLink(e, '/knowledge-base')}
                className="font-bold text-amber-900 dark:text-[#FEF08A] hover:opacity-80 no-underline transition-opacity"
              >
                समस्त ज्ञानकोश विकी
              </a>
            </li>
            <li>
              <a
                href="/what-is-vrindopnishad"
                onClick={(e) => handleInternalLink(e, '/what-is-vrindopnishad')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                वृन्दोपनिषद् क्या है?
              </a>
            </li>
            <li>
              <a
                href="/philosophy"
                onClick={(e) => handleInternalLink(e, '/philosophy')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                अचिन्त्य भेदाभेद व रागानुगा भक्ति
              </a>
            </li>
            <li>
              <a
                href="/nitya-vihar-vs-nikunj-vihar"
                onClick={(e) => handleInternalLink(e, '/nitya-vihar-vs-nikunj-vihar')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                नित्य विहार व निकुंज लीला
              </a>
            </li>
            <li>
              <a
                href="/radhavallabh-vs-gaudiya-sampradaya"
                onClick={(e) => handleInternalLink(e, '/radhavallabh-vs-gaudiya-sampradaya')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                राधावल्लभ व गौड़ीय सम्प्रदाय
              </a>
            </li>
            <li>
              <a
                href="/vrindavan-parikrama-guide"
                onClick={(e) => handleInternalLink(e, '/vrindavan-parikrama-guide')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                वृन्दावन पञ्चकोसी परिक्रमा गाइड
              </a>
            </li>
          </ul>
        </div>

        {/* Column 4: Editorial Verification, Policies & Q&A */}
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-[#FACC15]">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-700 dark:text-[#FACC15]" />
            <span>सत्यापन व साधक सहायता</span>
          </div>
          <ul className="space-y-2 text-[12.5px] text-neutral-600 dark:text-[#B8AE9F]">
            <li>
              <a
                href="/faq"
                onClick={(e) => handleInternalLink(e, '/faq')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                साधक प्रश्नोत्तरी (FAQ)
              </a>
            </li>
            <li>
              <a
                href="/guide"
                onClick={(e) => handleInternalLink(e, '/guide')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                प्रारम्भिक साधक मार्गदर्शिका
              </a>
            </li>
            <li>
              <a
                href="/about"
                onClick={(e) => handleInternalLink(e, '/about')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                परियोजना व डिजिटल आश्रम परिचय
              </a>
            </li>
            <li>
              <a
                href="/editorial-policy"
                onClick={(e) => handleInternalLink(e, '/editorial-policy')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                सम्पादन एवं पाठ सत्यापन नीति
              </a>
            </li>
            <li>
              <a
                href="/sources"
                onClick={(e) => handleInternalLink(e, '/sources')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                शास्त्र स्रोत व सन्दर्भ ग्रन्थ
              </a>
            </li>
            <li>
              <a
                href="/privacy"
                onClick={(e) => handleInternalLink(e, '/privacy')}
                className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline transition-colors"
              >
                गोपनीयता नीति • Privacy & Terms
              </a>
            </li>
          </ul>
        </div>
      </div>

      {/* Slim Colophon Bar */}
      <div className="mt-8 pt-4 border-t border-amber-900/10 dark:border-white/[0.07] flex flex-col sm:flex-row items-center justify-between gap-2.5 text-[11.5px] text-neutral-500 dark:text-[#9E9384] relative z-10">
        <span>वृन्दोपनिषद् २.० · श्री धाम वृन्दावन — निःशुल्क सनातन डिजिटल आश्रम</span>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <a
            href="/contact"
            onClick={(e) => handleInternalLink(e, '/contact')}
            className="text-amber-800 dark:text-[#FACC15] hover:opacity-80 no-underline font-bold"
          >
            सम्पर्क एवं सुझाव
          </a>
          <a
            href="/terms"
            onClick={(e) => handleInternalLink(e, '/terms')}
            className="hover:text-neutral-900 dark:hover:text-[#F5EFE6] no-underline whitespace-nowrap"
          >
            Terms of Use
          </a>
          <button
            type="button"
            onClick={() => {
              import('../../services/analytics')
                .then((m) => m.openAnalyticsPreferences())
                .catch(() => {});
            }}
            className="hover:text-amber-800 dark:hover:text-[#FEF08A] no-underline whitespace-nowrap cursor-pointer transition-colors"
          >
            Privacy settings · गोपनीयता विकल्प
          </button>
        </div>
      </div>
      </div>

      {/* Full-Bleed Monumental Editorial Display Wordmark (Flush to bottom edge) */}
      <div
        aria-hidden="true"
        className="relative w-full mt-7 sm:mt-10 pt-2 select-none pointer-events-none flex flex-col items-center overflow-hidden"
      >
        <span className="text-[10px] sm:text-[11px] font-sans font-semibold tracking-[0.52em] uppercase text-amber-900/35 dark:text-[#FEF08A]/25 mb-2">
          VRINDOPNISHAD
        </span>
        <div className="w-full text-center font-rozha leading-[1.02] tracking-[-0.015em] text-[clamp(3.3rem,14.8vw,12rem)] whitespace-nowrap vrind-footer-wordmark -mb-[0.16em]">
          वृन्दोपनिषद्
        </div>
      </div>
    </footer>
  );
};

export default SacredFooter;
