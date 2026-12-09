/**
 * AdminMusicCmsView — Role-Gated In-House Music & Content Mapping CMS (`/admin/music`)
 *
 * Features:
 * - Strict RBAC verification (`GET /api/admin/music/me` -> admin/editor required)
 * - Track Library: R2 audio & WebP cover uploads (format/size/LUFS validation),
 *   inline preview audio player, metadata/tag editor, prominent License Compliance Flags
 *   (blocks publishing any track missing license metadata), and Bulk Operations.
 * - Playlists Manager: System & Editorial playlists with track selection & publish toggle.
 * - Content-to-Music Rules Engine Manager: Hierarchical rules (Platform Default / Prahar /
 *   Mood-Tag / Category / Grantha / Chapter / Stanza Range / Content Item / Sacred Silence),
 *   Live Rule Resolution Simulator, and Versioned Draft -> Publish flow.
 * - Privacy-Respecting Analytics Dashboard: Plays, listen minutes, skip rate, top tracks/playlists.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  FlaskConical,
  ListMusic,
  Lock,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Route,
  ShieldCheck,
  Trash2,
  Upload,
  VolumeX,
} from 'lucide-react';
import { resolveMusicForContext } from '../../audio/musicRulesEngine';
import { getBuiltinCatalogBundle } from '../../audio/musicCatalog';
import { musicEngine } from '../../audio/musicEngine';
import { suggestBreathSegmentsForStanzas } from '../../audio/breathPaceEngine';
import { PRE_REGISTERED_EXPERIMENTS, validateExperimentSpec } from '../../audio/musicExperiments';
import { EVIDENCE_REGISTER } from '../../audio/evidenceRegistry';
import { useSlidingIndicator } from '../../hooks/useSlidingIndicator';
import { IOSSpinner } from '../common/IOSActivityIndicator';
import {
  validateTrackForPublish,
  validateTrackLicense,
  type ContentMusicMapping,
  type MappingScopeLevel,
  type MusicAnalyticsSummary,
  type MusicLicenseType,
  type MusicMood,
  type MusicPlaylist,
  type MusicTrack,
} from '../../types/music';

export interface AdminMusicCmsViewProps {
  onNavigateHome: () => void;
  onOpenAuthModal: () => void;
}

type CmsTab = 'tracks' | 'playlists' | 'mappings' | 'analytics' | 'science';

interface AdminSessionInfo {
  checked: boolean;
  authenticated: boolean;
  email: string;
  role: 'user' | 'editor' | 'admin';
  canManageMusic: boolean;
  token: string | null;
}

export const AdminMusicCmsView: React.FC<AdminMusicCmsViewProps> = ({
  onNavigateHome,
  onOpenAuthModal,
}) => {
  const [session, setSession] = useState<AdminSessionInfo>({
    checked: false,
    authenticated: false,
    email: '',
    role: 'user',
    canManageMusic: false,
    token: null,
  });
  const [activeTab, setActiveTab] = useState<CmsTab>('tracks');
  const [tracks, setTracks] = useState<MusicTrack[]>(() => getBuiltinCatalogBundle().tracks);
  const [playlists, setPlaylists] = useState<MusicPlaylist[]>(() => getBuiltinCatalogBundle().playlists);
  const [mappings, setMappings] = useState<ContentMusicMapping[]>(() => getBuiltinCatalogBundle().mappings);
  const [analytics, setAnalytics] = useState<MusicAnalyticsSummary | null>(null);

  const [selectedTrackIds, setSelectedTrackIds] = useState<string[]>([]);
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);

  // Science v2 Admin helpers: Stanza Breath-Segment Marker & Scholar Mood Vector Editor
  const [breathPadId, setBreathPadId] = useState('hit-chaurasi-pad-1');
  const [breathLufs, setBreathLufs] = useState(-16.0);
  const [breathRawLines, setBreathRawLines] = useState('जोई जोई प्यारो करै सोई मोहि भावै\nभावै मोहि जोई सोई सोई करै प्यारे');
  const [moodVecId, setMoodVecId] = useState('mv-hit-chaurasi-1');
  const [moodVecGrantha, setMoodVecGrantha] = useState('hit-chaurasi');
  const [moodVecDevotion, setMoodVecDevotion] = useState(0.85);
  const [moodVecCalm, setMoodVecCalm] = useState(0.75);
  const [moodVecApproved, setMoodVecApproved] = useState(false);

  // Track editor form
  const [trackForm, setTrackForm] = useState<{
    title: string;
    titleDevanagari: string;
    artist: string;
    album: string;
    mood: MusicMood;
    raga: string;
    instruments: string;
    tags: string;
    durationSec: number;
    loudnessLufs: number;
    loopable: boolean;
    licenseType: MusicLicenseType;
    licenseSource: string;
    rightsHolder: string;
    licenseUrl: string;
    status: 'draft' | 'published';
    audioUrl: string;
    coverArtUrl: string;
  }>({
    title: '',
    titleDevanagari: '',
    artist: '',
    album: 'Vrindopnishad Sanctuary',
    mood: 'devotional',
    raga: '',
    instruments: 'Bansuri, Tanpura',
    tags: 'bhakti, peaceful',
    durationSec: 300,
    loudnessLufs: -18,
    loopable: true,
    licenseType: 'original',
    licenseSource: '',
    rightsHolder: '',
    licenseUrl: '',
    status: 'draft',
    audioUrl: '',
    coverArtUrl: '/assets/darshan/radhavallabh-phool.webp',
  });

  // Mapping editor & live rule preview simulator state
  const [mappingForm, setMappingForm] = useState<{
    name: string;
    scopeLevel: MappingScopeLevel;
    granthaId: string;
    chapterId: string;
    contentId: string;
    stanzaStart: string;
    stanzaEnd: string;
    matchMood: MusicMood | '';
    matchTags: string;
    trackId: string;
    playlistId: string;
    isSilent: boolean;
    priority: number;
    status: 'draft' | 'published';
  }>({
    name: '',
    scopeLevel: 'grantha',
    granthaId: 'hit-chaurasi',
    chapterId: '',
    contentId: '',
    stanzaStart: '',
    stanzaEnd: '',
    matchMood: '',
    matchTags: '',
    trackId: 'vrind-nikunj-bilaval',
    playlistId: '',
    isSilent: false,
    priority: 75,
    status: 'draft',
  });

  const [simGrantha, setSimGrantha] = useState('hit-chaurasi');
  const [simContentId, setSimContentId] = useState('');
  const [simStanza, setSimStanza] = useState('1');
  const [simIncludeDrafts, setSimIncludeDrafts] = useState(true);

  const { containerRef, setItemRef, pillStyle } = useSlidingIndicator<CmsTab>(activeTab, [session.canManageMusic]);

  const loadAllCmsData = useCallback(async (token: string) => {
    setBusyAction('refresh');
    try {
      const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' };
      const [tRes, pRes, mRes, aRes] = await Promise.all([
        fetch('/api/admin/music/tracks', { headers }),
        fetch('/api/admin/music/playlists', { headers }),
        fetch('/api/admin/music/mappings', { headers }),
        fetch('/api/admin/music/analytics', { headers }),
      ]);
      if (tRes.ok) {
        const d = await tRes.json();
        if (Array.isArray(d.tracks)) setTracks(d.tracks);
      }
      if (pRes.ok) {
        const d = await pRes.json();
        if (Array.isArray(d.playlists)) setPlaylists([...getBuiltinCatalogBundle().playlists, ...d.playlists]);
      }
      if (mRes.ok) {
        const d = await mRes.json();
        if (Array.isArray(d.mappings)) setMappings([...getBuiltinCatalogBundle().mappings, ...d.mappings]);
      }
      if (aRes.ok) {
        setAnalytics(await aRes.json());
      }
    } finally {
      setBusyAction(null);
    }
  }, []);

  const verifyAccess = useCallback(async () => {
    try {
      const { supabase } = await import('../../services/supabaseClient');
      const { data } = await supabase.auth.getSession();
      const token = data?.session?.access_token || null;
      if (!token) {
        setSession({ checked: true, authenticated: false, email: '', role: 'user', canManageMusic: false, token: null });
        return;
      }
      const meRes = await fetch('/api/admin/music/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!meRes.ok) {
        setSession({
          checked: true,
          authenticated: true,
          email: data.session?.user?.email || '',
          role: 'user',
          canManageMusic: false,
          token,
        });
        return;
      }
      const me = await meRes.json();
      setSession({
        checked: true,
        authenticated: true,
        email: me.email || data.session?.user?.email || '',
        role: me.role || 'user',
        canManageMusic: Boolean(me.canManageMusic),
        token,
      });
      if (me.canManageMusic) {
        void loadAllCmsData(token);
      }
    } catch {
      setSession({ checked: true, authenticated: false, email: '', role: 'user', canManageMusic: false, token: null });
    }
  }, [loadAllCmsData]);

  useEffect(() => {
    void verifyAccess();
  }, [verifyAccess]);

  const unlicensedDrafts = useMemo(
    () => tracks.filter((t) => !validateTrackLicense(t).valid),
    [tracks]
  );

  const simulatedResolution = useMemo(() => {
    const bundle = {
      version: 'sim',
      tracks,
      playlists,
      mappings,
      fetchedAt: Date.now(),
      source: 'draft-preview' as const,
    };
    return resolveMusicForContext(
      {
        surface: 'padavali',
        granthaId: simGrantha || undefined,
        contentId: simContentId || undefined,
        stanzaIndex: simStanza ? Math.max(0, Number(simStanza) - 1) : undefined,
      },
      bundle,
      { includeDrafts: simIncludeDrafts, useTimeOfDay: true }
    );
  }, [tracks, playlists, mappings, simGrantha, simContentId, simStanza, simIncludeDrafts]);

  const handleUploadFile = async (file: File, kind: 'audio' | 'cover') => {
    if (!session.token) return;
    setBusyAction(`upload:${kind}`);
    setFeedback(null);
    try {
      const slug =
        (trackForm.title || file.name.replace(/\.[^.]+$/, ''))
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, '-')
          .replace(/^-|-$/g, '') || `track-${Date.now()}`;
      const fd = new FormData();
      fd.append('file', file);
      fd.append('kind', kind);
      fd.append('slug', slug);
      fd.append('bitrate', '128k');

      const res = await fetch('/api/admin/music/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` },
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: json.error || 'Upload failed' });
        return;
      }
      if (kind === 'audio') {
        setTrackForm((prev) => ({ ...prev, audioUrl: json.url }));
      } else {
        setTrackForm((prev) => ({ ...prev, coverArtUrl: json.url }));
      }
      setFeedback({ kind: 'ok', text: `Uploaded cleanly to R2: ${json.url} (${Math.round((json.bytes || 0) / 1024)} KB)` });
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Upload error' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session.token || busyAction) return;
    setBusyAction('save-track');
    setFeedback(null);
    try {
      const slug = trackForm.title.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || `track-${Date.now()}`;
      const payload: Partial<MusicTrack> = {
        slug,
        title: trackForm.title.trim(),
        titleDevanagari: (trackForm.titleDevanagari || trackForm.title).trim(),
        artist: trackForm.artist.trim(),
        album: trackForm.album.trim(),
        durationSec: Number(trackForm.durationSec) || 0,
        mood: trackForm.mood,
        raga: trackForm.raga.trim() || undefined,
        instruments: trackForm.instruments.split(',').map((s) => s.trim()).filter(Boolean),
        language: 'Instrumental',
        tags: trackForm.tags.split(',').map((s) => s.trim()).filter(Boolean),
        loopable: trackForm.loopable,
        loudnessLufs: Number(trackForm.loudnessLufs) || -18,
        audioVariants: trackForm.audioUrl
          ? {
              standard: {
                [trackForm.audioUrl.endsWith('.webm') ? 'opus' : trackForm.audioUrl.endsWith('.m4a') ? 'aac' : 'mp3']:
                  trackForm.audioUrl,
                kbps: 128,
              },
            }
          : {},
        coverArtUrl: trackForm.coverArtUrl,
        licenseType: trackForm.licenseType,
        licenseSource: trackForm.licenseSource.trim(),
        rightsHolder: trackForm.rightsHolder.trim(),
        licenseUrl: trackForm.licenseUrl.trim() || undefined,
        status: trackForm.status,
      };

      const res = await fetch('/api/admin/music/tracks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: json.error || 'Track save rejected.' });
        return;
      }
      setFeedback({ kind: 'ok', text: `Track saved (${json.track?.status || payload.status}).` });
      await loadAllCmsData(session.token);
      await musicEngine.refreshCatalog({ previewDrafts: true, authToken: session.token });
    } finally {
      setBusyAction(null);
    }
  };

  const handleBulkAction = async (action: 'publish' | 'unpublish' | 'delete' | 'add_tag') => {
    if (!session.token || selectedTrackIds.length === 0 || busyAction) return;
    setBusyAction(`bulk:${action}`);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/music/tracks/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
        body: JSON.stringify({ action, trackIds: selectedTrackIds, tag: bulkTagInput.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: json.error || 'Bulk action failed' });
        return;
      }
      setSelectedTrackIds([]);
      setBulkTagInput('');
      setFeedback({ kind: 'ok', text: `Bulk ${action} applied to ${json.affected} track(s).` });
      await loadAllCmsData(session.token);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session.token || busyAction) return;
    setBusyAction('save-mapping');
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/music/mappings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
        body: JSON.stringify({
          name: mappingForm.name.trim() || `${mappingForm.scopeLevel} rule`,
          scopeLevel: mappingForm.scopeLevel,
          granthaId: mappingForm.granthaId.trim() || undefined,
          chapterId: mappingForm.chapterId.trim() || undefined,
          contentId: mappingForm.contentId.trim() || undefined,
          stanzaStart: mappingForm.stanzaStart ? Number(mappingForm.stanzaStart) : undefined,
          stanzaEnd: mappingForm.stanzaEnd ? Number(mappingForm.stanzaEnd) : undefined,
          matchMood: mappingForm.matchMood || undefined,
          matchTags: mappingForm.matchTags.split(',').map((s) => s.trim()).filter(Boolean),
          trackId: mappingForm.isSilent ? undefined : mappingForm.trackId || undefined,
          playlistId: mappingForm.isSilent ? undefined : mappingForm.playlistId || undefined,
          isSilent: mappingForm.isSilent,
          priority: mappingForm.priority,
          version: 1,
          status: mappingForm.status,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ kind: 'err', text: json.error || 'Mapping save failed' });
        return;
      }
      setFeedback({ kind: 'ok', text: `Mapping saved (${mappingForm.status}).` });
      await loadAllCmsData(session.token);
    } finally {
      setBusyAction(null);
    }
  };

  const handleTogglePreview = async (trackId: string) => {
    if (previewTrackId === trackId) {
      musicEngine.pause();
      setPreviewTrackId(null);
    } else {
      setPreviewTrackId(trackId);
      await musicEngine.playTrack(trackId, { userInitiated: true });
    }
  };

  return (
    <div data-testid="admin-music-cms" className="w-full max-w-6xl mx-auto px-3 sm:px-6 pt-5 pb-28 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onNavigateHome}
            className="inline-flex items-center gap-1.5 text-xs font-serif text-amber-800 dark:text-[#FACC15] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>वृन्दोपनिषद् मुख्य पृष्ठ</span>
          </button>
          <h1 className="font-serif font-bold text-xl sm:text-2xl text-[#1C140D] dark:text-[#F5EFE6] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-700 dark:text-[#FACC15]" />
            <span>Vrindopnishad Music & Ambience CMS</span>
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {session.authenticated && (
            <span className="px-3 py-1 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/10 text-xs font-mono text-[#5C4B3B] dark:text-[#C4B9A8]">
              {session.email} • {session.role}
            </span>
          )}
          <button
            type="button"
            onClick={() => void verifyAccess()}
            className="h-9 px-3 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/15 text-xs font-serif inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>रिफ्रेश</span>
          </button>
        </div>
      </div>

      {/* RBAC Access Gate */}
      {!session.checked ? (
        <div className="py-16 flex flex-col items-center gap-3">
          <IOSSpinner size="md" theme="amber" />
          <p className="text-xs font-serif text-neutral-500">भूमिका एवं अधिकार सत्यापित किए जा रहे हैं...</p>
        </div>
      ) : !session.canManageMusic ? (
        <div
          data-testid="admin-cms-rbac-gate"
          className="rounded-[26px] bg-white dark:bg-[#191410] border border-amber-900/15 dark:border-[#3A3024] p-8 text-center space-y-4 max-w-lg mx-auto"
        >
          <div className="w-12 h-12 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] mx-auto flex items-center justify-center text-amber-800 dark:text-[#FACC15]">
            <Lock className="w-5 h-5" />
          </div>
          <h2 className="font-serif font-bold text-lg text-[#1C140D] dark:text-[#F5EFE6]">
            {session.authenticated ? 'एडमिन / संपादक अधिकार आवश्यक' : 'प्रबंधक साइन-इन आवश्यक'}
          </h2>
          <p className="text-xs sm:text-sm font-laila text-neutral-600 dark:text-[#B8AE9F]">
            {session.authenticated
              ? `वर्तमान खाता (${session.email}) भूमिका "${session.role}" पर है। संगीत अपलोड, लाइसेंस प्रकाशन एवं सामग्री नियम प्रबंधन हेतु Supabase user_roles में admin या editor भूमिका आवश्यक है।`
              : 'संगीत लाइब्रेरी, लाइसेंस प्रबंधन, सामग्री नियम और विश्लेषण पैनल खोलने हेतु कृपया अपने अधिकृत खाते से साइन-इन करें।'}
          </p>
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="h-10 px-5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold cursor-pointer"
          >
            साइन-इन / खाता बदलें
          </button>
        </div>
      ) : (
        <>
          {feedback && (
            <div
              role={feedback.kind === 'err' ? 'alert' : 'status'}
              className={`rounded-[16px] px-4 py-2.5 text-xs font-medium ${
                feedback.kind === 'err'
                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-900'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-900'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {unlicensedDrafts.length > 0 && (
            <div className="rounded-[16px] px-4 py-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-300/60 dark:border-amber-800 flex items-center gap-2 text-xs text-amber-950 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {unlicensedDrafts.length} track(s) flagged with incomplete license metadata — publishing is strictly blocked until copyright fields are verified.
              </span>
            </div>
          )}

          {/* Sliding Matte CMS Tabs */}
          <div
            ref={containerRef}
            role="tablist"
            aria-label="Music CMS Sections"
            className="relative inline-flex p-1 rounded-full bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/10 dark:border-[#3A3024]"
          >
            {pillStyle.ready && (
              <span
                aria-hidden="true"
                className="absolute top-1 bottom-1 left-0 rounded-full bg-[#FEF08A] pointer-events-none transition-[transform,width] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: `${pillStyle.width}px`,
                  transform: `translate3d(${pillStyle.left}px, 0, 0)`,
                }}
              />
            )}
            {(
              [
                { id: 'tracks', label: 'ट्रैक लाइब्रेरी', icon: Music },
                { id: 'playlists', label: 'प्लेलिस्ट', icon: ListMusic },
                { id: 'mappings', label: 'सामग्री नियम', icon: Route },
                { id: 'analytics', label: 'विश्लेषण', icon: BarChart3 },
                { id: 'science', label: 'Science & A/B', icon: FlaskConical },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                ref={setItemRef(id)}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={`relative z-10 px-4 py-1.5 rounded-full text-xs font-serif font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  activeTab === id ? 'text-[#422006] font-bold vrind-on-gold' : 'text-[#5C4B3B] dark:text-[#B8AE9F]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* 1. TRACKS TAB */}
          {activeTab === 'tracks' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={handleSaveTrack}
                className="lg:col-span-5 rounded-[24px] bg-white dark:bg-[#191410] border border-amber-900/15 dark:border-[#3A3024] p-4 space-y-3"
              >
                <h2 className="font-serif font-bold text-sm text-[#1C140D] dark:text-[#F5EFE6]">
                  Upload / Register Licensed Track
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    required
                    placeholder="Title (English)"
                    value={trackForm.title}
                    onChange={(e) => setTrackForm((p) => ({ ...p, title: e.target.value }))}
                    className="h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  />
                  <input
                    placeholder="शीर्षक (Devanagari)"
                    value={trackForm.titleDevanagari}
                    onChange={(e) => setTrackForm((p) => ({ ...p, titleDevanagari: e.target.value }))}
                    className="h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  />
                  <input
                    required
                    placeholder="Artist / Composer"
                    value={trackForm.artist}
                    onChange={(e) => setTrackForm((p) => ({ ...p, artist: e.target.value }))}
                    className="h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  />
                  <select
                    value={trackForm.mood}
                    onChange={(e) => setTrackForm((p) => ({ ...p, mood: e.target.value as MusicMood }))}
                    className="h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  >
                    {(['devotional', 'morning', 'evening', 'meditation', 'kirtan', 'focus', 'night', 'peaceful'] as const).map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                  <input
                    placeholder="Raga (e.g. यमन, भैरव)"
                    value={trackForm.raga}
                    onChange={(e) => setTrackForm((p) => ({ ...p, raga: e.target.value }))}
                    className="h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  />
                  <input
                    type="number"
                    step="0.5"
                    placeholder="Loudness LUFS (-18)"
                    value={trackForm.loudnessLufs}
                    onChange={(e) => setTrackForm((p) => ({ ...p, loudnessLufs: Number(e.target.value) }))}
                    className="h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  />
                </div>

                {/* Audio + WebP Cover R2 Uploads */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="h-9 px-3 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/15 text-xs font-serif flex items-center justify-center gap-1.5 cursor-pointer">
                    {busyAction === 'upload:audio' ? <IOSSpinner size="xs" theme="amber" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>Audio (R2)</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && void handleUploadFile(e.target.files[0], 'audio')}
                    />
                  </label>
                  <label className="h-9 px-3 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] border border-amber-900/15 text-xs font-serif flex items-center justify-center gap-1.5 cursor-pointer">
                    {busyAction === 'upload:cover' ? <IOSSpinner size="xs" theme="amber" /> : <Upload className="w-3.5 h-3.5" />}
                    <span>Cover WebP</span>
                    <input
                      type="file"
                      accept="image/webp"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && void handleUploadFile(e.target.files[0], 'cover')}
                    />
                  </label>
                </div>

                {/* Mandatory License Metadata Block */}
                <div className="rounded-[14px] bg-[#FAF6EE] dark:bg-[#221B14] p-3 space-y-2 border border-amber-900/10">
                  <p className="text-[11px] font-mono font-bold text-amber-900 dark:text-[#FACC15]">
                    Mandatory Rights & License Verification
                  </p>
                  <select
                    value={trackForm.licenseType}
                    onChange={(e) => setTrackForm((p) => ({ ...p, licenseType: e.target.value as MusicLicenseType }))}
                    className="w-full h-8 px-2.5 rounded-[10px] bg-white dark:bg-[#14100C] border border-amber-900/15 text-xs"
                  >
                    <option value="original">Original In-House Recording</option>
                    <option value="commissioned">Commissioned Exclusive</option>
                    <option value="cc0">CC0 Public Domain</option>
                    <option value="cc-by">CC-BY Attribution</option>
                    <option value="royalty-free-commercial">Royalty-Free Commercial License</option>
                  </select>
                  <input
                    placeholder="License Source / Agreement Ref *"
                    value={trackForm.licenseSource}
                    onChange={(e) => setTrackForm((p) => ({ ...p, licenseSource: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded-[10px] bg-white dark:bg-[#14100C] border border-amber-900/15 text-xs"
                  />
                  <input
                    placeholder="Rights Holder Name *"
                    value={trackForm.rightsHolder}
                    onChange={(e) => setTrackForm((p) => ({ ...p, rightsHolder: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded-[10px] bg-white dark:bg-[#14100C] border border-amber-900/15 text-xs"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <select
                    value={trackForm.status}
                    onChange={(e) => setTrackForm((p) => ({ ...p, status: e.target.value as 'draft' | 'published' }))}
                    className="h-9 px-3 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] text-xs font-semibold"
                  >
                    <option value="draft">Save as Draft</option>
                    <option value="published">Publish Immediately</option>
                  </select>

                  <button
                    type="submit"
                    disabled={busyAction === 'save-track'}
                    aria-busy={busyAction === 'save-track'}
                    className="h-9 px-5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === 'save-track' ? <IOSSpinner size="xs" theme="current" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>Save Track</span>
                  </button>
                </div>
              </form>

              <div className="lg:col-span-7 rounded-[24px] bg-white dark:bg-[#191410] border border-amber-900/15 dark:border-[#3A3024] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-serif font-bold text-sm text-[#1C140D] dark:text-[#F5EFE6]">
                    Catalog ({tracks.length})
                  </h2>
                  {selectedTrackIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleBulkAction('publish')}
                        className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Bulk Publish ({selectedTrackIds.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBulkAction('unpublish')}
                        className="px-2.5 py-1 rounded-full bg-amber-200 text-[#422006] vrind-on-gold text-[11px] font-bold cursor-pointer"
                      >
                        Unpublish
                      </button>
                      <input
                        value={bulkTagInput}
                        onChange={(e) => setBulkTagInput(e.target.value)}
                        placeholder="Tag..."
                        className="h-7 w-24 px-2 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleBulkAction('add_tag')}
                        className="px-2.5 py-1 rounded-full bg-[#1C140D] text-[#FEF08A] text-[11px] cursor-pointer"
                      >
                        +Tag
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBulkAction('delete')}
                        className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[11px] cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1 custom-scroll">
                  {tracks.map((t) => {
                    const lic = validateTrackLicense(t);
                    const checked = selectedTrackIds.includes(t.id);
                    return (
                      <div
                        key={t.id}
                        className="rounded-[14px] p-2.5 bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/10 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedTrackIds((prev) =>
                                e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id)
                              )
                            }
                            aria-label={`Select ${t.title}`}
                            className="accent-amber-600 cursor-pointer"
                          />
                          <button
                            type="button"
                            onClick={() => void handleTogglePreview(t.id)}
                            aria-label={`Preview ${t.title}`}
                            className="w-8 h-8 rounded-full bg-white dark:bg-[#14100C] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            {previewTrackId === t.id ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                          </button>
                          <div className="min-w-0 flex-1">
                            <p className="font-serif font-bold text-xs text-[#1C140D] dark:text-[#F5EFE6] truncate">
                              {t.titleDevanagari || t.title}
                            </p>
                            <p className="text-[10.5px] text-neutral-500 truncate">
                              {t.artist} • {t.mood} • {t.loudnessLufs} LUFS • {t.rightsHolder || 'MISSING RIGHTS'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {lic.valid ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 text-[10px] font-mono inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              {t.licenseType}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 text-[10px] font-mono inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              Missing License
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[10px] font-mono font-bold">
                            {t.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 2. PLAYLISTS TAB */}
          {activeTab === 'playlists' && (
            <div className="rounded-[24px] bg-white dark:bg-[#191410] border border-amber-900/15 p-4 space-y-3">
              <h2 className="font-serif font-bold text-sm">System & Editorial Playlists ({playlists.length})</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {playlists.map((pl) => (
                  <div key={pl.id} className="rounded-[16px] bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/10 p-3 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[10px] font-mono font-bold">
                        {pl.kind} • {pl.status}
                      </span>
                      <span className="text-[11px] font-mono text-neutral-500">{pl.trackIds.length} tracks</span>
                    </div>
                    <p className="font-serif font-bold text-sm text-[#1C140D] dark:text-[#F5EFE6]">{pl.titleDevanagari}</p>
                    <p className="text-xs text-neutral-500">{pl.description || pl.title}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. CONTENT MAPPINGS & LIVE SIMULATOR TAB */}
          {activeTab === 'mappings' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={handleSaveMapping}
                className="lg:col-span-5 rounded-[24px] bg-white dark:bg-[#191410] border border-amber-900/15 p-4 space-y-3"
              >
                <h2 className="font-serif font-bold text-sm">Create Content-to-Music Rule</h2>
                <input
                  required
                  placeholder="Rule Name (e.g. Gopi Geet Silent / Evening Yaman)"
                  value={mappingForm.name}
                  onChange={(e) => setMappingForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={mappingForm.scopeLevel}
                    onChange={(e) => setMappingForm((p) => ({ ...p, scopeLevel: e.target.value as MappingScopeLevel }))}
                    className="h-9 px-2.5 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  >
                    <option value="content_item">Content Item</option>
                    <option value="stanza_range">Stanza Range</option>
                    <option value="chapter">Chapter</option>
                    <option value="grantha">Book / Grantha</option>
                    <option value="category">Category / Section</option>
                    <option value="mood_tag">Mood / Tag Pool</option>
                    <option value="prahar">Ashtayama Prahar</option>
                    <option value="platform_default">Platform Default</option>
                  </select>
                  <input
                    placeholder="Grantha ID (e.g. hit-chaurasi)"
                    value={mappingForm.granthaId}
                    onChange={(e) => setMappingForm((p) => ({ ...p, granthaId: e.target.value }))}
                    className="h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  />
                  <input
                    placeholder="Content ID / Slug"
                    value={mappingForm.contentId}
                    onChange={(e) => setMappingForm((p) => ({ ...p, contentId: e.target.value }))}
                    className="h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Priority (10-100)"
                    value={mappingForm.priority}
                    onChange={(e) => setMappingForm((p) => ({ ...p, priority: Number(e.target.value) }))}
                    className="h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-serif px-3 py-2 rounded-[12px] bg-[#FAF6EE] dark:bg-[#241D15] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mappingForm.isSilent}
                    onChange={(e) => setMappingForm((p) => ({ ...p, isSilent: e.target.checked }))}
                    className="accent-amber-600"
                  />
                  <VolumeX className="w-3.5 h-3.5 text-amber-800" />
                  <span>Mark as Sacred Silence (No Music Allowed)</span>
                </label>

                {!mappingForm.isSilent && (
                  <select
                    value={mappingForm.trackId}
                    onChange={(e) => setMappingForm((p) => ({ ...p, trackId: e.target.value }))}
                    className="w-full h-9 px-3 rounded-[12px] bg-[#FAF8F4] dark:bg-[#241D15] border border-amber-900/15 text-xs"
                  >
                    {tracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.titleDevanagari} ({t.status})
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center justify-between">
                  <select
                    value={mappingForm.status}
                    onChange={(e) => setMappingForm((p) => ({ ...p, status: e.target.value as 'draft' | 'published' }))}
                    className="h-9 px-3 rounded-full bg-[#FAF6EE] dark:bg-[#241D15] text-xs"
                  >
                    <option value="draft">Save Draft (Previewable)</option>
                    <option value="published">Publish Rule</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busyAction === 'save-mapping'}
                    aria-busy={busyAction === 'save-mapping'}
                    className="h-9 px-4 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {busyAction === 'save-mapping' && <IOSSpinner size="xs" theme="current" />}
                    <span>Save Mapping</span>
                  </button>
                </div>
              </form>

              <div className="lg:col-span-7 space-y-4">
                {/* Live Resolution Simulator */}
                <div className="rounded-[24px] bg-[#FAF6EE] dark:bg-[#221B14] border border-amber-900/15 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif font-bold text-sm">Live Rule Preview Simulator</h3>
                    <label className="text-xs inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={simIncludeDrafts}
                        onChange={(e) => setSimIncludeDrafts(e.target.checked)}
                        className="accent-amber-600"
                      />
                      <span>Include Drafts</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={simGrantha}
                      onChange={(e) => setSimGrantha(e.target.value)}
                      placeholder="granthaId"
                      className="h-8 px-2.5 rounded-[10px] bg-white dark:bg-[#14100C] text-xs"
                    />
                    <input
                      value={simContentId}
                      onChange={(e) => setSimContentId(e.target.value)}
                      placeholder="contentId (e.g. gayatri-mantra)"
                      className="h-8 px-2.5 rounded-[10px] bg-white dark:bg-[#14100C] text-xs"
                    />
                    <input
                      value={simStanza}
                      onChange={(e) => setSimStanza(e.target.value)}
                      placeholder="stanza #"
                      className="h-8 px-2.5 rounded-[10px] bg-white dark:bg-[#14100C] text-xs"
                    />
                  </div>
                  <div className="rounded-[12px] bg-white dark:bg-[#14100C] p-3 text-xs font-mono space-y-1">
                    <p>Source: <strong>{simulatedResolution.source}</strong> | Silent: <strong>{String(simulatedResolution.isSilent)}</strong></p>
                    <p>Track: <strong>{simulatedResolution.trackId || 'None'}</strong> ({simulatedResolution.reason})</p>
                  </div>
                </div>

                {/* Active Rules List */}
                <div className="rounded-[24px] bg-white dark:bg-[#191410] border border-amber-900/15 p-4 space-y-2 max-h-[300px] overflow-y-auto custom-scroll">
                  {mappings.map((m) => (
                    <div key={m.id} className="rounded-[12px] bg-[#FAF8F4] dark:bg-[#221B14] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-serif font-bold truncate">{m.name}</p>
                        <p className="text-[10.5px] font-mono text-neutral-500">
                          {m.scopeLevel} • p={m.priority} • v{m.version} • {m.isSilent ? 'SILENT' : m.trackId || m.playlistId}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[10px] font-mono font-bold">
                          {m.status}
                        </span>
                        {!m.id.startsWith('map-') && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (!session.token) return;
                              await fetch(`/api/admin/music/mappings?id=${encodeURIComponent(m.id)}`, {
                                method: 'DELETE',
                                headers: { Authorization: `Bearer ${session.token}` },
                              });
                              await loadAllCmsData(session.token);
                            }}
                            className="text-neutral-400 hover:text-rose-600 cursor-pointer"
                            aria-label={`Delete ${m.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 4. ANALYTICS TAB */}
          {activeTab === 'analytics' && (
            <div className="rounded-[24px] bg-white dark:bg-[#191410] border border-amber-900/15 p-5 space-y-4">
              <h2 className="font-serif font-bold text-sm">Privacy-Respecting Aggregate Listening Metrics</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Total Plays', val: analytics?.totalPlays ?? 0 },
                  { label: 'Listen Minutes', val: analytics?.totalListenMinutes ?? 0 },
                  { label: 'Skip Rate', val: `${analytics?.skipRatePct ?? 0}%` },
                  { label: 'Unlicensed Drafts', val: analytics?.unlicensedDraftCount ?? unlicensedDrafts.length },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-[16px] bg-[#FAF8F4] dark:bg-[#221B14] p-3 text-center">
                    <p className="text-[11px] text-neutral-500">{stat.label}</p>
                    <p className="text-xl font-mono font-bold text-[#1C140D] dark:text-[#FEF08A] mt-1">{stat.val}</p>
                  </div>
                ))}
              </div>
              {analytics && analytics.topTracks.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-serif font-bold">Most-Used Tracks</p>
                  {analytics.topTracks.map((tr) => (
                    <div key={tr.trackId} className="flex justify-between text-xs px-3 py-1.5 rounded-[10px] bg-[#FAF8F4] dark:bg-[#221B14]">
                      <span>{tr.title}</span>
                      <span className="font-mono text-neutral-500">{tr.plays} plays • {tr.listenMinutes}m • {tr.skips} skips</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. SCIENCE, EVIDENCE REGISTER, BREATH SEGMENTS, SCHOLAR MOOD VECTORS & SILENCE-CONTROLLED A/B */}
          {activeTab === 'science' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Pre-Registered Silence-Controlled A/B Experiments */}
              <div className="rounded-[24px] bg-white dark:bg-[#191410] border border-amber-900/15 p-5 space-y-3">
                <h2 className="font-serif font-bold text-sm">Silence-Controlled A/B Experiments (Guardrails Armed)</h2>
                <div className="space-y-2 max-h-[360px] overflow-y-auto custom-scroll">
                  {PRE_REGISTERED_EXPERIMENTS.map((exp) => {
                    const check = validateExperimentSpec(exp);
                    return (
                      <div key={exp.id} className="rounded-[14px] bg-[#FAF8F4] dark:bg-[#221B14] p-3 space-y-1 text-xs border border-amber-900/10">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-serif font-bold">{exp.title}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#FEF08A] text-[#422006] vrind-on-gold text-[10px] font-mono font-bold">
                            {exp.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#5C4B3B] dark:text-[#C4B9A8]">{exp.hypothesis}</p>
                        <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400">
                          {check.valid ? '✓ Mandatory silence_control verified' : check.errors.join(' · ')} · Stop: +
                          {Math.round(exp.guardrails.maxMusicOffRateDelta * 100)}% music-off /{' '}
                          {Math.round(exp.guardrails.maxComplaintRate * 100)}% complaints
                        </p>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10.5px] font-mono text-neutral-500">
                  Evidence Register Entries: {Object.keys(EVIDENCE_REGISTER).length} tracked in docs/evidence.md · Publish guard active ({tracks.filter((t) => !validateTrackForPublish(t).valid).length} blocked).
                </p>
              </div>

              {/* Admin Stanza Breath-Segment Marker + Scholar Mood Vector Editor */}
              <div className="space-y-4">
                <div className="rounded-[24px] bg-white dark:bg-[#191410] border border-amber-900/15 p-5 space-y-3">
                  <h2 className="font-serif font-bold text-sm">Stanza Breath-Segment Marker &amp; Narration BS.1770 LUFS</h2>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <input
                      type="text"
                      value={breathPadId}
                      onChange={(e) => setBreathPadId(e.target.value)}
                      placeholder="Pad ID (e.g. hit-chaurasi-pad-1)"
                      className="px-3 py-1.5 rounded-[10px] bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/15"
                    />
                    <input
                      type="number"
                      step={0.5}
                      value={breathLufs}
                      onChange={(e) => setBreathLufs(Number(e.target.value))}
                      placeholder="Narration LUFS (-16.0)"
                      className="px-3 py-1.5 rounded-[10px] bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/15 font-mono"
                    />
                  </div>
                  <textarea
                    rows={3}
                    value={breathRawLines}
                    onChange={(e) => setBreathRawLines(e.target.value)}
                    placeholder="One stanza per line..."
                    className="w-full px-3 py-2 rounded-[12px] bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/15 text-xs font-serif"
                  />
                  <button
                    type="button"
                    disabled={busyAction === 'save-breath'}
                    aria-busy={busyAction === 'save-breath'}
                    onClick={async () => {
                      if (!session.token) return;
                      setBusyAction('save-breath');
                      try {
                        const segments = suggestBreathSegmentsForStanzas(
                          breathRawLines.split('\n').map((s) => s.trim()).filter(Boolean),
                          6.0
                        );
                        const res = await fetch('/api/admin/music/narration-metadata', {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
                          body: JSON.stringify({ padId: breathPadId, integratedLufs: breathLufs, breathSegments: segments }),
                        });
                        setFeedback({
                          kind: res.ok ? 'ok' : 'err',
                          text: res.ok
                            ? `Saved ${segments.length} breath segments (~10s cycle) & ${breathLufs} LUFS for ${breathPadId}.`
                            : 'Failed to save narration metadata.',
                        });
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    className="px-4 py-1.5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {busyAction === 'save-breath' && <IOSSpinner size="xs" theme="current" />}
                    <span>Save Breath Segments &amp; LUFS</span>
                  </button>
                </div>

                <div className="rounded-[24px] bg-white dark:bg-[#191410] border border-amber-900/15 p-5 space-y-3">
                  <h2 className="font-serif font-bold text-sm">Scholar-Reviewed Content Mood Vector (Never Unreviewed AI)</h2>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <input
                      type="text"
                      value={moodVecId}
                      onChange={(e) => setMoodVecId(e.target.value)}
                      placeholder="Vector ID"
                      className="px-3 py-1.5 rounded-[10px] bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/15"
                    />
                    <input
                      type="text"
                      value={moodVecGrantha}
                      onChange={(e) => setMoodVecGrantha(e.target.value)}
                      placeholder="Grantha ID"
                      className="px-3 py-1.5 rounded-[10px] bg-[#FAF8F4] dark:bg-[#221B14] border border-amber-900/15"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                    <label>
                      Calm ({moodVecCalm.toFixed(2)})
                      <input type="range" min={0} max={1} step={0.05} value={moodVecCalm} onChange={(e) => setMoodVecCalm(Number(e.target.value))} className="w-full accent-amber-600" />
                    </label>
                    <label>
                      Devotion ({moodVecDevotion.toFixed(2)})
                      <input type="range" min={0} max={1} step={0.05} value={moodVecDevotion} onChange={(e) => setMoodVecDevotion(Number(e.target.value))} className="w-full accent-amber-600" />
                    </label>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-serif cursor-pointer">
                    <input type="checkbox" checked={moodVecApproved} onChange={(e) => setMoodVecApproved(e.target.checked)} className="accent-amber-600" />
                    <span>Mark as Scholar-Reviewed (required before adaptive stems apply this mood vector)</span>
                  </label>
                  <button
                    type="button"
                    disabled={busyAction === 'save-mood'}
                    aria-busy={busyAction === 'save-mood'}
                    onClick={async () => {
                      if (!session.token) return;
                      setBusyAction('save-mood');
                      try {
                        const res = await fetch('/api/admin/music/mood-vectors', {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
                          body: JSON.stringify({
                            id: moodVecId,
                            scopeLevel: 'grantha',
                            granthaId: moodVecGrantha,
                            vector: { calm: moodVecCalm, devotion: moodVecDevotion, contemplation: 0.75, reverence: 0.85, energy: 0.2 },
                            reviewStatus: moodVecApproved ? 'scholar_reviewed' : 'draft',
                          }),
                        });
                        setFeedback({
                          kind: res.ok ? 'ok' : 'err',
                          text: res.ok
                            ? `Saved mood vector "${moodVecId}" (${moodVecApproved ? 'scholar_reviewed' : 'draft'}).`
                            : 'Failed to save mood vector.',
                        });
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    className="px-4 py-1.5 rounded-full bg-[#1C140D] text-[#FEF08A] dark:bg-[#FEF08A] dark:text-[#422006] dark:vrind-on-gold text-xs font-serif font-bold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    {busyAction === 'save-mood' && <IOSSpinner size="xs" theme="current" />}
                    <span>Save Mood Vector</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
