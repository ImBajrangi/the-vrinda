import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  FolderOpen,
  Play,
  Radio,
  Search,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import { VerifiedKirtanStage } from '../player/VerifiedKirtanStage';
import { PUBLISHED_ALBUM_TRACKS } from '../../data/publishedMusicAlbums';
import type { MusicTrack } from '../../types/music';

import {
  getCachedVaaniYouTubeCatalog,
  loadVaaniYouTubeCatalog,
  type VaaniRdgmBhajanItem,
  type VaaniYouTubeCatalog,
} from './vaaniYouTubeCatalog';

type HubTab = 'premieres' | 'rajendra' | 'ai-drafts' | 'upcoming';

const DEITY_LABELS: Record<string, string> = {
  all: 'सभी',
  ram: 'श्री राम',
  sitaram: 'श्री सीताराम',
  radha: 'श्री राधा',
  krishna: 'श्री कृष्ण',
  shiv: 'भगवान शिव',
  hanuman: 'श्री हनुमान',
  hari: 'श्री हरि',
};

const TRACK_BY_ID = new Map<string, MusicTrack>(PUBLISHED_ALBUM_TRACKS.map((t) => [t.id, t]));

export interface VaaniYouTubeHubProps {
  onPlayLinkedTrack: (track: MusicTrack) => Promise<void>;
  onSelectAlbum?: (slug: string) => void;
}

export const VaaniYouTubeHub: React.FC<VaaniYouTubeHubProps> = ({
  onPlayLinkedTrack,
  onSelectAlbum,
}) => {
  const [catalog, setCatalog] = useState<VaaniYouTubeCatalog | null>(() => getCachedVaaniYouTubeCatalog());
  const [loading, setLoading] = useState(() => !getCachedVaaniYouTubeCatalog());
  const [subTab, setSubTab] = useState<HubTab>('premieres');
  const [slotFilter, setSlotFilter] = useState<'all' | 'brahma_muhurta' | 'sandhya'>('all');
  const [deityFilter, setDeityFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [activeLiveId, setActiveLiveId] = useState<string | null>(null);
  const [expandedLyricsNum, setExpandedLyricsNum] = useState<number | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const cached = getCachedVaaniYouTubeCatalog();
    if (cached) {
      setCatalog(cached);
      setLoading(false);
      return;
    }
    setLoading(true);
    void loadVaaniYouTubeCatalog().then((data) => {
      if (!alive) return;
      setCatalog(data);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const qNorm = query.trim().toLowerCase();

  const filteredPremieres = useMemo(() => {
    if (!catalog) return [];
    return catalog.scheduledPremieres.filter((item) => {
      if (slotFilter !== 'all' && item.slot !== slotFilter) return false;
      if (!qNorm) return true;
      return item.title.toLowerCase().includes(qNorm) || item.scheduledDate.includes(qNorm);
    });
  }, [catalog, slotFilter, qNorm]);

  const filteredRdgm = useMemo(() => {
    if (!catalog) return [];
    return catalog.rajendraDasJiBhajans.filter((item) => {
      if (deityFilter !== 'all' && item.deity !== deityFilter) return false;
      if (!qNorm) return true;
      return (
        item.title.toLowerCase().includes(qNorm) ||
        item.titleDevanagari.toLowerCase().includes(qNorm) ||
        item.lyrics.toLowerCase().includes(qNorm)
      );
    });
  }, [catalog, deityFilter, qNorm]);

  const filteredDrafts = useMemo(() => {
    if (!catalog) return [];
    if (!qNorm) return catalog.aiVideoDrafts;
    return catalog.aiVideoDrafts.filter((item) => item.title.toLowerCase().includes(qNorm));
  }, [catalog, qNorm]);

  const handlePlay = async (trackId: string, key: string) => {
    const tr = TRACK_BY_ID.get(trackId);
    if (!tr || busyKey) return;
    setBusyKey(key);
    try {
      await onPlayLinkedTrack(tr);
    } finally {
      setBusyKey(null);
    }
  };

  const handleCopyLyrics = async (item: VaaniRdgmBhajanItem) => {
    const key = `copy:${item.num}`;
    if (busyKey === key) return;
    setBusyKey(key);
    try {
      await navigator.clipboard.writeText(`${item.titleDevanagari}\n\n${item.lyrics}`);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2200);
    } catch {
      // clipboard blocked
    } finally {
      setBusyKey(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-[24px] squircle-card bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-6 min-h-[340px] flex flex-col items-center justify-center gap-3">
        <IOSSpinner size="md" theme="current" />
        <p className="font-serif text-sm text-[#5C4B3B] dark:text-[#C7BBAE]">
          YouTube Vaani एवं भजन सूची लोड हो रही है...
        </p>
      </div>
    );
  }

  if (!catalog) {
    return (
      <div className="rounded-[24px] squircle-card bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-6 text-center space-y-2">
        <p className="font-serif text-sm text-[#5C4B3B] dark:text-[#C7BBAE]">
          YouTube संग्रह अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद पुनः प्रयास करें।
        </p>
      </div>
    );
  }

  const morningCount = catalog.scheduledPremieres.filter((x) => x.slot === 'brahma_muhurta').length;
  const eveningCount = catalog.scheduledPremieres.length - morningCount;

  return (
    <div className="space-y-4">
      {/* 24/7 Live Streams Section (Concentric R_outer=24, p=8 -> R_inner=16 matching VerifiedKirtanStage) */}
      <div className="rounded-[24px] squircle-card bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-2 sm:p-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap px-2 pt-1.5">
          <div className="min-w-0">
            <p className="text-[11px] font-serif font-bold text-red-700 dark:text-red-400 inline-flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5" />
              <span>24/7 अखंड संकीर्तन लाइव · Vaani Channel</span>
            </p>
            <h2 className="font-rozha text-lg sm:text-xl text-[#1C140D] dark:text-[#F5EFE6] leading-tight mt-0.5">
              YouTube वीडियो, प्रीमियर एवं लाइव संग्रह
            </h2>
          </div>
          <a
            href={`https://www.youtube.com/channel/${catalog.channelId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="h-9 px-3.5 rounded-full bg-[#FAF6EE] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-xs font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Tv className="w-3.5 h-3.5 text-amber-800 dark:text-[#FACC15]" />
            <span>Vaani चैनल खोलें</span>
            <ExternalLink className="w-3 h-3 opacity-70" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {catalog.liveStreams.map((live) => {
            const isOpen = activeLiveId === live.videoId;
            return (
              <div
                key={live.videoId}
                className="rounded-[16px] squircle-card bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] overflow-hidden flex flex-col"
              >
                {isOpen ? (
                  <VerifiedKirtanStage
                    videoId={live.videoId}
                    title={live.title}
                    subtitle={live.aiGenerated ? 'AI स्टूडियो' : 'मूल संकीर्तन'}
                    autoPlay
                  />
                ) : (
                  <div className="bg-[#1C140D] p-3.5 aspect-video flex flex-col justify-between text-[#FAF8F4] relative overflow-hidden">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-mono font-bold uppercase tracking-wider">
                        Live 24/7
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-[#FEF08A] text-[10px] font-serif">
                        {live.aiGenerated ? 'AI-सहायता प्राप्त' : 'मूल स्वर'}
                      </span>
                    </div>
                    <p className="font-serif font-bold text-sm leading-snug text-[#FAF8F4]">
                      {live.title}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveLiveId(live.videoId)}
                      className="self-start h-8 px-3.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>यहीं सुनें / देखें</span>
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-[11px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                    {live.orientation === 'vertical' ? '9:16 वर्टिकल लाइव' : '1080p HD क्षैतिज लाइव'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {isOpen && (
                      <button
                        type="button"
                        onClick={() => setActiveLiveId(null)}
                        className="text-[11px] font-serif text-[#6B5B4B] dark:text-[#C7BBAE] inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <X className="w-3 h-3" /> बंद करें
                      </button>
                    )}
                    <a
                      href={live.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-serif font-bold text-amber-800 dark:text-[#FACC15] inline-flex items-center gap-1"
                    >
                      <span>YouTube</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sub-Tabs & Search */}
      <div className="rounded-[20px] squircle-card bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] p-2.5 sm:p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['premieres', `प्रीमियर (${catalog.scheduledPremieres.length})`],
              ['rajendra', `राजेन्द्रदास जी (${catalog.rajendraDasJiBhajans.length})`],
              ['ai-drafts', `AI ड्राफ्ट (${catalog.aiVideoDrafts.length})`],
              ['upcoming', `आगामी लाइव (${catalog.upcomingStreams.length})`],
            ] as Array<[HubTab, string]>
          ).map(([id, label]) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`h-9 px-3.5 rounded-full text-xs font-serif cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                    : 'bg-[#FAF8F4] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#C7BBAE] border border-amber-900/10 dark:border-[#362C22]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <div className="flex-1 min-w-0 flex items-center gap-2 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] px-3 h-9">
            <Search className="w-3.5 h-3.5 text-amber-800 dark:text-[#FACC15] shrink-0" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="वीडियो, भजन, तारीख या बोल खोजें..."
              aria-label="YouTube संग्रह खोजें"
              className="flex-1 min-w-0 bg-transparent text-xs font-laila text-[#1C140D] dark:text-[#F5EFE6] placeholder:text-[#8C7A68] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="खोज हटाएँ"
                className="text-neutral-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {subTab === 'premieres' && (
            <div className="flex items-center gap-1 shrink-0">
              {(
                [
                  ['all', `सभी (${catalog.scheduledPremieres.length})`],
                  ['brahma_muhurta', `सुबह 4:00 AM (${morningCount})`],
                  ['sandhya', `शाम 6:30 PM (${eveningCount})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSlotFilter(id)}
                  className={`h-8 px-2.5 rounded-full text-[11px] font-serif cursor-pointer whitespace-nowrap ${
                    slotFilter === id
                      ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                      : 'bg-[#FAF8F4] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#C7BBAE] border border-amber-900/10 dark:border-[#362C22]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {subTab === 'rajendra' && (
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {Object.entries(DEITY_LABELS).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDeityFilter(id)}
                  className={`h-8 px-2.5 rounded-full text-[11px] font-serif cursor-pointer whitespace-nowrap shrink-0 ${
                    deityFilter === id
                      ? 'bg-[#FEF08A] text-[#422006] font-bold vrind-on-gold'
                      : 'bg-[#FAF8F4] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#C7BBAE] border border-amber-900/10 dark:border-[#362C22]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tab Content */}
      {subTab === 'premieres' && (
        <div className="space-y-2">
          {filteredPremieres.map((item) => {
            const linked = item.trackId ? TRACK_BY_ID.get(item.trackId) : undefined;
            const playKey = `prem:${item.videoId}`;
            const isBusy = busyKey === playKey;
            const isMorning = item.slot === 'brahma_muhurta';
            return (
              <div
                key={item.videoId}
                className="rounded-[18px] squircle-card p-3 bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10.5px] font-mono font-bold inline-flex items-center gap-1 ${
                        isMorning
                          ? 'bg-[#FEF08A] text-[#422006] vrind-on-gold'
                          : 'bg-[#FAF6EE] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#D6CCBE] border border-amber-900/10 dark:border-[#362C22]'
                      }`}
                    >
                      <Clock className="w-2.5 h-2.5" />
                      {item.scheduledDate} · {item.scheduledTimeIst} IST
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-serif bg-amber-900/5 dark:bg-white/[0.06] text-[#6B5B4B] dark:text-[#C7BBAE] inline-flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5" /> AI-सहायता प्राप्त
                    </span>
                  </div>
                  <p className="font-serif font-bold text-[14px] text-[#1C140D] dark:text-[#F5EFE6] leading-snug">
                    {item.title}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {linked && (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-busy={isBusy}
                      onClick={() => void handlePlay(linked.id, playKey)}
                      className="h-8 px-3 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11.5px] font-serif font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-65"
                    >
                      {isBusy ? <IOSSpinner size="xs" theme="current" /> : <Play className="w-3 h-3 fill-current" />}
                      <span>ऑडियो सुनें</span>
                    </button>
                  )}
                  {item.albumSlug && onSelectAlbum && (
                    <button
                      type="button"
                      onClick={() => onSelectAlbum(item.albumSlug!)}
                      className="h-8 px-3 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-[11.5px] font-serif text-[#5C4B3B] dark:text-[#D6CCBE] cursor-pointer"
                    >
                      संग्रह
                    </button>
                  )}
                  <a
                    href={item.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-[11.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1"
                  >
                    <span>YouTube</span>
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'rajendra' && (
        <div className="space-y-2.5">
          <div className="rounded-[18px] p-3 bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] flex flex-wrap items-center justify-between gap-2 text-xs font-serif">
            <span className="text-[#5C4B3B] dark:text-[#D6CCBE]">
              परम पूज्य श्री राजेन्द्रदास जी महाराज (सुर श्याम गौशाला) · मूल स्वर · सभी 71 वीडियो व पोस्टर Drive पर सुरक्षित
            </span>
            <div className="flex items-center gap-2">
              <a
                href={catalog.driveLinks.videos}
                target="_blank"
                rel="noopener noreferrer"
                className="h-7 px-2.5 rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#362C22] text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1"
              >
                <FolderOpen className="w-3 h-3 text-amber-800 dark:text-[#FACC15]" />
                <span>Videos (Drive)</span>
              </a>
              <a
                href={catalog.driveLinks.posters}
                target="_blank"
                rel="noopener noreferrer"
                className="h-7 px-2.5 rounded-full bg-white dark:bg-[#1E1914] border border-amber-900/12 dark:border-[#362C22] text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1"
              >
                <FolderOpen className="w-3 h-3 text-amber-800 dark:text-[#FACC15]" />
                <span>Posters (Drive)</span>
              </a>
            </div>
          </div>

          {filteredRdgm.map((item) => {
            const isOpen = expandedLyricsNum === item.num;
            const copyKey = `copy:${item.num}`;
            const isCopied = copiedKey === copyKey;
            const isCopying = busyKey === copyKey;
            return (
              <div
                key={item.num}
                className="rounded-[18px] squircle-card p-3 bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] space-y-2"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <span className="w-8 h-8 rounded-[6px] bg-[#FAF6EE] dark:bg-[#28211A] border border-amber-900/10 dark:border-[#362C22] text-xs font-mono font-bold text-[#5C4B3B] dark:text-[#FACC15] flex items-center justify-center shrink-0">
                      {String(item.num).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-serif font-bold text-[14.5px] text-[#1C140D] dark:text-[#F5EFE6] leading-snug">
                        {item.titleDevanagari}
                      </p>
                      <p className="text-[11.5px] font-laila text-[#6B5B4B] dark:text-[#B8AE9F] truncate">
                        {DEITY_LABELS[item.deity] || item.deity} · {item.title.split('|')[0].trim()} · मूल स्वर
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setExpandedLyricsNum(isOpen ? null : item.num)}
                      className="h-8 px-3 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11.5px] font-serif font-bold cursor-pointer"
                    >
                      {isOpen ? 'बोल छुपाएँ' : 'संपूर्ण बोल'}
                    </button>
                    <button
                      type="button"
                      disabled={isCopying}
                      aria-busy={isCopying}
                      onClick={() => void handleCopyLyrics(item)}
                      className="h-8 px-2.5 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-[11.5px] font-serif text-[#5C4B3B] dark:text-[#D6CCBE] inline-flex items-center gap-1 cursor-pointer disabled:opacity-65"
                    >
                      {isCopying ? (
                        <IOSSpinner size="xs" theme="current" />
                      ) : isCopied ? (
                        <Check className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{isCopied ? 'कॉपी' : 'बोल'}</span>
                    </button>
                    <a
                      href={item.youtubeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-8 px-2.5 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-[11.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1"
                    >
                      <span>Draft</span>
                      <ExternalLink className="w-3 h-3 opacity-70" />
                    </a>
                  </div>
                </div>
                {isOpen && item.lyrics && (
                  <div className="rounded-[6px] bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/8 dark:border-[#362C22] p-3.5 text-[14px] leading-[1.85] font-laila text-[#2C2016] dark:text-[#F5EFE6] whitespace-pre-wrap">
                    {item.lyrics}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'ai-drafts' && (
        <div className="space-y-2">
          {filteredDrafts.map((item) => {
            const linked = item.trackId ? TRACK_BY_ID.get(item.trackId) : undefined;
            const playKey = `draft:${item.videoId}`;
            const isBusy = busyKey === playKey;
            return (
              <div
                key={item.videoId}
                className="rounded-[18px] squircle-card p-3 bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded-full text-[10.5px] font-mono bg-[#FAF6EE] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#D6CCBE] border border-amber-900/10 dark:border-[#362C22]">
                      {item.duration}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-serif bg-amber-900/5 dark:bg-white/[0.06] text-[#6B5B4B] dark:text-[#C7BBAE] inline-flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5" /> AI-सहायता प्राप्त स्टूडियो ड्राफ्ट
                    </span>
                  </div>
                  <p className="font-serif font-bold text-[14px] text-[#1C140D] dark:text-[#F5EFE6] leading-snug">
                    {item.title}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {linked && (
                    <button
                      type="button"
                      disabled={isBusy}
                      aria-busy={isBusy}
                      onClick={() => void handlePlay(linked.id, playKey)}
                      className="h-8 px-3 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[11.5px] font-serif font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-65"
                    >
                      {isBusy ? <IOSSpinner size="xs" theme="current" /> : <Play className="w-3 h-3 fill-current" />}
                      <span>ऑडियो सुनें</span>
                    </button>
                  )}
                  <a
                    href={item.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-[11.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1"
                  >
                    <span>YouTube</span>
                    <ExternalLink className="w-3 h-3 opacity-70" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subTab === 'upcoming' && (
        <div className="space-y-2">
          {catalog.upcomingStreams.map((s) => (
            <div
              key={s.videoId}
              className="rounded-[18px] squircle-card p-3 bg-white dark:bg-[#1E1914] border border-amber-900/10 dark:border-[#362C22] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full text-[10.5px] font-mono bg-[#FAF6EE] dark:bg-[#28211A] text-[#5C4B3B] dark:text-[#FACC15] border border-amber-900/10 dark:border-[#362C22]">
                    {s.scheduled}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-serif bg-amber-900/5 dark:bg-white/[0.06] text-[#6B5B4B] dark:text-[#C7BBAE]">
                    {s.aiGenerated ? 'AI-सहायता प्राप्त' : 'मूल संकीर्तन'}
                  </span>
                </div>
                <p className="font-serif font-bold text-[14px] text-[#1C140D] dark:text-[#F5EFE6] leading-snug">
                  {s.title}
                </p>
              </div>
              <a
                href={`https://www.youtube.com/watch?v=${s.videoId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-3 rounded-full bg-[#FAF8F4] dark:bg-[#28211A] border border-amber-900/12 dark:border-[#362C22] text-[11.5px] font-serif font-bold text-[#1C140D] dark:text-[#F5EFE6] inline-flex items-center gap-1 shrink-0"
              >
                <span>YouTube रिमाइंडर</span>
                <ExternalLink className="w-3 h-3 opacity-70" />
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
