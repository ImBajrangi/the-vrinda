/**
 * Vrindopnishad Curated Sacred Music Catalog
 *
 * Ships with 8 original, copyright-cleared, zero-KB acoustic classical soundscapes
 * calibrated to -18 LUFS for serene reading & narration mixing, seamlessly augmented
 * by published R2 multi-bitrate recordings fetched from `/api/music/catalog`.
 *
 * STRICT LICENSING INVARIANT: Any track missing `licenseType`, `licenseSource`,
 * or `rightsHolder` is rejected from public playback and flagged for CMS review.
 */

import { get, set } from 'idb-keyval';
import { isMusicApiUnavailable, markMusicApiStatus } from './musicApiClient';
import {
  PUBLISHED_ALBUM_PLAYLISTS,
  PUBLISHED_ALBUM_TRACKS,
} from '../data/publishedMusicAlbums';
import {
  validateTrackForPublish,
  validateTrackLicense,
  type ContentMusicMapping,
  type MusicCatalogBundle,
  type MusicPlaylist,
  type MusicTrack,
} from '../types/music';

const CATALOG_CACHE_KEY = 'vrindopnisad_music_catalog_v2';
const CATALOG_TTL_MS = 10 * 60 * 1000;

export const BUILTIN_SACRED_TRACKS: MusicTrack[] = [
  {
    id: 'vrind-mangala-bhairav',
    slug: 'mangala-dawn-bansuri-bhairav',
    title: 'Mangala Dawn Bansuri (Raga Bhairav)',
    titleDevanagari: 'मंगला प्रभात वेणु • राग भैरव',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Ashtayama Pratah Sanctuary',
    durationSec: 480,
    mood: 'morning',
    raga: 'भैरव',
    instruments: ['Bansuri', 'Tanpura', 'Soft Swaramandal'],
    tempoBpm: 54,
    language: 'Instrumental',
    deityTheme: 'श्री राधाकृष्ण मंगला दर्शन',
    tags: ['morning', 'pratah', 'mangala', 'bhairav', 'bansuri', 'bhakti', 'devotional', 'peaceful'],
    loopable: true,
    loudnessLufs: -11.38, // Offline-rendered PCM ITU-R BS.1770-4 measured raw LUFS (trimmed to -18.0 LUFS by engine)
    arousalScore: 0.05,
    predictabilityScore: 0.92,
    hasLyrics: false,
    hasRhythmicPulse: false,
    soundProfile: 'calm',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'TRADITIONAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'tanpura-bansuri',
      baseHz: 146.83, // D (Safed 2)
      ragaName: 'भैरव',
      semitones: [0, 1, 4, 5, 7, 8, 11, 12],
      droneRatio: 1.498,
      warmthCutoffHz: 520,
      phraseIntervalSec: 4.8,
      shimmerLevel: 0.14,
    },
    coverArtUrl: '/assets/darshan/radharaman-venu.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad In-House Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: false,
  },
  {
    id: 'vrind-nikunj-bilaval',
    slug: 'nikunj-shringar-tanpura-bilaval',
    title: 'Nikunj Shringar Tanpura (Raga Bilaval)',
    titleDevanagari: 'निकुञ्ज शृंगार तानपूरा • राग बिलावल',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Rasik Padavali Sanctuary',
    durationSec: 540,
    mood: 'devotional',
    raga: 'बिलावल',
    instruments: ['Tanpura', 'Bansuri', 'Warm Strings'],
    tempoBpm: 58,
    language: 'Instrumental',
    deityTheme: 'श्री हित चौरासी व रसिक वाणी',
    tags: ['devotional', 'bhakti', 'padavali', 'hit-chaurasi', 'shringar', 'bilaval', 'rasik'],
    loopable: true,
    loudnessLufs: -11.39, // Offline-rendered PCM ITU-R BS.1770-4 measured raw LUFS (trimmed to -18.0 LUFS by engine)
    arousalScore: 0.05,
    predictabilityScore: 0.92,
    hasLyrics: false,
    hasRhythmicPulse: false,
    soundProfile: 'calm',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'RESEARCH-SUPPORTED',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'tanpura-bansuri',
      baseHz: 146.83,
      ragaName: 'बिलावल',
      semitones: [0, 2, 4, 5, 7, 9, 11, 12],
      droneRatio: 1.498,
      warmthCutoffHz: 480,
      phraseIntervalSec: 5.2,
      shimmerLevel: 0.12,
    },
    coverArtUrl: '/assets/darshan/radharaman-venu.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad In-House Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: true,
  },
  {
    id: 'vrind-yamuna-sarang',
    slug: 'yamuna-afternoon-calm-sarang',
    title: 'Yamuna Afternoon Stillness (Raga Sarang)',
    titleDevanagari: 'यमुना मध्यान प्रशान्ति • राग सारंग',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Svadhyaya Deep Focus',
    durationSec: 600,
    mood: 'focus',
    raga: 'सारंग',
    instruments: ['Venu Flute', 'Tanpura', 'Gentle Water Bed'],
    tempoBpm: 52,
    language: 'Instrumental',
    deityTheme: 'स्वाध्याय व महाग्रंथ पाठ',
    tags: ['focus', 'study', 'reading', 'rajbhog', 'sarang', 'yamuna', 'epic', 'gita', 'bhagavatam'],
    loopable: true,
    loudnessLufs: -11.53, // Offline-rendered PCM ITU-R BS.1770-4 measured raw LUFS
    arousalScore: 0.04,
    predictabilityScore: 0.92,
    hasLyrics: false,
    hasRhythmicPulse: false,
    soundProfile: 'focus',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'EXPERIMENTAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'venu-yamuna',
      baseHz: 138.59, // C# (Kali 1)
      ragaName: 'सारंग',
      semitones: [0, 2, 5, 7, 10, 11, 12, 14],
      droneRatio: 1.498,
      warmthCutoffHz: 440,
      phraseIntervalSec: 5.6,
      shimmerLevel: 0.11,
    },
    coverArtUrl: '/assets/temples/keshi-ghat.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad In-House Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: true,
  },
  {
    id: 'vrind-sandhya-yaman',
    slug: 'radha-vallabh-sandhya-yaman',
    title: 'Sandhya Aarti Glow (Raga Yaman Kalyan)',
    titleDevanagari: 'संध्या आरती आलोक • राग यमन कल्याण',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Ashtayama Sandhya',
    durationSec: 520,
    mood: 'evening',
    raga: 'कल्याण',
    instruments: ['Tanpura', 'Mandir Harmonium Pad', 'Bansuri'],
    tempoBpm: 60,
    language: 'Instrumental',
    deityTheme: 'संध्या आरती एवं स्तोत्र पाठ',
    tags: ['evening', 'sandhya', 'aarti', 'yaman', 'kalyan', 'stotra', 'ritual', 'bhakti', 'devotional'],
    loopable: true,
    loudnessLufs: -11.36, // Offline-rendered PCM ITU-R BS.1770-4 measured raw LUFS
    arousalScore: 0.05,
    predictabilityScore: 0.92,
    hasLyrics: false,
    hasRhythmicPulse: false,
    soundProfile: 'calm',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'TRADITIONAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'sandhya-choir',
      baseHz: 146.83,
      ragaName: 'कल्याण',
      semitones: [0, 2, 4, 6, 7, 9, 11, 12],
      droneRatio: 1.498,
      warmthCutoffHz: 540,
      phraseIntervalSec: 4.4,
      shimmerLevel: 0.16,
    },
    coverArtUrl: '/assets/darshan/radharaman-venu.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad In-House Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: false,
  },
  {
    id: 'vrind-kirtan-kedar',
    slug: 'vrindavan-kirtan-pulse-kedar',
    title: 'Vrindavan Sankirtan Pulse (Raga Kedar)',
    titleDevanagari: 'वृन्दावन संकीर्तन स्पंदन • राग केदार',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Nikunj Kirtan Flow',
    durationSec: 460,
    mood: 'kirtan',
    raga: 'केदार',
    instruments: ['Harmonium', 'Dholak', 'Tanpura'],
    tempoBpm: 68,
    language: 'Instrumental',
    deityTheme: 'संकीर्तन एवं पद गायन',
    tags: ['kirtan', 'sankirtan', 'bhajan', 'kedar', 'chaitanya', 'ras', 'joy', 'devotional'],
    loopable: true,
    loudnessLufs: -11.2, // Offline-rendered PCM ITU-R BS.1770-4 measured raw LUFS
    arousalScore: 0.62,
    predictabilityScore: 0.65,
    hasLyrics: false,
    hasRhythmicPulse: true,
    soundProfile: 'devotional_uplift',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'TRADITIONAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'kirtan-pulse',
      baseHz: 164.81, // E
      ragaName: 'केदार',
      semitones: [0, 4, 5, 6, 7, 9, 11, 12],
      droneRatio: 1.335,
      warmthCutoffHz: 560,
      phraseIntervalSec: 3.8,
      shimmerLevel: 0.15,
    },
    coverArtUrl: '/assets/darshan/radharaman-venu.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad In-House Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: false,
  },
  {
    id: 'vrind-dhyana-malkauns',
    slug: 'ekagra-dhyana-malkauns',
    title: 'Ekagra Dhyana Stillness (Raga Malkauns)',
    titleDevanagari: 'एकाग्र ध्यान निस्तरंग • राग मालकौंस',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Dhyana & Contemplation',
    durationSec: 660,
    mood: 'meditation',
    raga: 'मालकौंस',
    instruments: ['Deep Tanpura', '108Hz Harmonic Bed'],
    tempoBpm: 44,
    language: 'Instrumental',
    deityTheme: 'ध्यान एवं मानसी सेवा',
    tags: ['meditation', 'dhyana', 'manasi', 'malkauns', 'calm', 'deep', 'peaceful', 'silence'],
    loopable: true,
    loudnessLufs: -11.67, // Offline-rendered PCM ITU-R BS.1770-4 measured raw LUFS
    arousalScore: 0.04,
    predictabilityScore: 0.92,
    hasLyrics: false,
    hasRhythmicPulse: false,
    soundProfile: 'focus',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'EXPERIMENTAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'tanpura-deep',
      baseHz: 138.59,
      ragaName: 'मालकौंस',
      semitones: [0, 3, 5, 8, 10, 12, 15, 17],
      droneRatio: 1.335,
      warmthCutoffHz: 340,
      phraseIntervalSec: 7.2,
      shimmerLevel: 0.08,
    },
    coverArtUrl: '/assets/darshan/radharaman-neel.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad In-House Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: false,
  },
  {
    id: 'vrind-shayan-bageshri',
    slug: 'shayan-deep-nikunj-bageshri',
    title: 'Shayan Nikunj Rest (Raga Bageshri)',
    titleDevanagari: 'शयन निकुञ्ज विश्राम • राग बागेश्री',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Ashtayama Shayan',
    durationSec: 720,
    mood: 'night',
    raga: 'बागेश्री',
    instruments: ['Velvet Tanpura', 'Low Bansuri Breath'],
    tempoBpm: 46,
    language: 'Instrumental',
    deityTheme: 'शयन प्रहर एवं रात्रि स्वाध्याय',
    tags: ['night', 'shayan', 'sleep', 'bageshri', 'calm', 'peaceful', 'lullaby'],
    loopable: true,
    loudnessLufs: -11.79, // Offline-rendered PCM ITU-R BS.1770-4 measured raw LUFS
    arousalScore: 0.04,
    predictabilityScore: 0.93,
    hasLyrics: false,
    hasRhythmicPulse: false,
    soundProfile: 'sleep',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'EXPERIMENTAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'shayan-drone',
      baseHz: 138.59,
      ragaName: 'बागेश्री',
      semitones: [0, 3, 5, 9, 10, 12, 15, 17],
      droneRatio: 1.335,
      warmthCutoffHz: 310,
      phraseIntervalSec: 8.0,
      shimmerLevel: 0.06,
    },
    coverArtUrl: '/assets/darshan/radharaman-neel.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad In-House Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: false,
  },
  {
    id: 'vrind-braj-bhopali',
    slug: 'braj-van-peace-bhopali',
    title: 'Braj Van Serenity (Raga Bhopali)',
    titleDevanagari: 'ब्रज वन प्रशान्ति • राग भोपाली',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Braj Dham & Katha',
    durationSec: 540,
    mood: 'peaceful',
    raga: 'भोपाली',
    instruments: ['Bansuri', 'Tanpura', 'Soft Swaramandal'],
    tempoBpm: 56,
    language: 'Instrumental',
    deityTheme: 'ब्रज धाम, चरित्र व कथा',
    tags: ['peaceful', 'braj', 'vrindavan', 'place', 'story', 'katha', 'bio', 'bhopali', 'devotional'],
    loopable: true,
    loudnessLufs: -11.39, // Offline-rendered PCM ITU-R BS.1770-4 measured raw LUFS
    arousalScore: 0.05,
    predictabilityScore: 0.92,
    hasLyrics: false,
    hasRhythmicPulse: false,
    soundProfile: 'calm',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'TRADITIONAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'tanpura-bansuri',
      baseHz: 146.83,
      ragaName: 'भोपाली',
      semitones: [0, 2, 4, 7, 9, 12, 14, 16],
      droneRatio: 1.498,
      warmthCutoffHz: 470,
      phraseIntervalSec: 5.5,
      shimmerLevel: 0.12,
    },
    coverArtUrl: '/assets/darshan/radharaman-venu.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad In-House Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: false,
  },
  {
    id: 'vrind-sitar-tabla-yaman',
    slug: 'sitar-tabla-jugalbandi-yaman',
    title: 'Sitar & Tabla Jugalbandi (Raga Yaman)',
    titleDevanagari: 'सितार व तबला जुगलबन्दी • राग यमन',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Vrindopnishad Acoustic Ensembles',
    durationSec: 600,
    mood: 'devotional',
    raga: 'यमन',
    instruments: ['Sitar', 'Tabla', 'Harmonium BG', 'Tanpura'],
    tempoBpm: 76,
    language: 'Instrumental',
    deityTheme: 'सांध्य निकुञ्ज राग सेवा',
    tags: ['sitar', 'tabla', 'yaman', 'devotional', 'evening', 'jugalbandi', 'ensemble'],
    loopable: true,
    loudnessLufs: -12.0,
    arousalScore: 0.44,
    predictabilityScore: 0.78,
    hasLyrics: false,
    hasRhythmicPulse: true,
    soundProfile: 'calm',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'TRADITIONAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'ensemble-sitar-tabla',
      baseHz: 146.83,
      ragaName: 'यमन',
      semitones: [0, 2, 4, 7, 9, 11, 12],
      droneRatio: 1.5,
      warmthCutoffHz: 950,
      phraseIntervalSec: 3.2,
      shimmerLevel: 0.16,
    },
    coverArtUrl: '/assets/darshan/radhavallabh-peacock.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad Physical-Modeled Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: false,
  },
  {
    id: 'vrind-harmonium-dholak-bhajan',
    slug: 'harmonium-dholak-bhajan-bhopali',
    title: 'Harmonium & Dholak Bhajan Groove (Raga Bhopali)',
    titleDevanagari: 'हारमोनियम व ढोलक भजन • राग भोपाली',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Vrindopnishad Acoustic Ensembles',
    durationSec: 540,
    mood: 'kirtan',
    raga: 'भोपाली',
    instruments: ['Harmonium', 'Dholak', 'Tanpura'],
    tempoBpm: 84,
    language: 'Instrumental',
    deityTheme: 'ब्रज पद कीर्तन संगति',
    tags: ['harmonium', 'dholak', 'bhajan', 'kirtan', 'bhopali', 'kaherva', 'ensemble'],
    loopable: true,
    loudnessLufs: -12.2,
    arousalScore: 0.56,
    predictabilityScore: 0.80,
    hasLyrics: false,
    hasRhythmicPulse: true,
    soundProfile: 'devotional_uplift',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'TRADITIONAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'ensemble-harmonium-dholak',
      baseHz: 146.83,
      ragaName: 'भोपाली',
      semitones: [0, 2, 4, 7, 9, 12],
      droneRatio: 1.5,
      warmthCutoffHz: 880,
      phraseIntervalSec: 3.0,
      shimmerLevel: 0.15,
    },
    coverArtUrl: '/assets/darshan/radharaman-yugal.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad Physical-Modeled Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: false,
  },
  {
    id: 'vrind-shehnai-mangala-bilaval',
    slug: 'shehnai-tabla-prabhati-bilaval',
    title: 'Shehnai Mangala Prabhati (Raga Bilaval)',
    titleDevanagari: 'शहनाई मंगला प्रभात • राग बिलावल',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Vrindopnishad Acoustic Ensembles',
    durationSec: 520,
    mood: 'morning',
    raga: 'बिलावल',
    instruments: ['Shehnai', 'Tabla', 'Harmonium BG', 'Tanpura'],
    tempoBpm: 68,
    language: 'Instrumental',
    deityTheme: 'प्रातः मंगला दर्शन शहनाई',
    tags: ['shehnai', 'tabla', 'morning', 'mangala', 'bilaval', 'dadra', 'ensemble'],
    loopable: true,
    loudnessLufs: -12.4,
    arousalScore: 0.48,
    predictabilityScore: 0.78,
    hasLyrics: false,
    hasRhythmicPulse: true,
    soundProfile: 'calm',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'TRADITIONAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'ensemble-shehnai-tabla',
      baseHz: 146.83,
      ragaName: 'बिलावल',
      semitones: [0, 2, 4, 5, 7, 9, 11, 12],
      droneRatio: 1.5,
      warmthCutoffHz: 980,
      phraseIntervalSec: 3.5,
      shimmerLevel: 0.14,
    },
    coverArtUrl: '/assets/darshan/mandapa-aarti-seva.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad Physical-Modeled Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: false,
  },
  {
    id: 'vrind-guitar-bansuri-kafi',
    slug: 'acoustic-guitar-bansuri-kafi',
    title: 'Acoustic Guitar & Bansuri Sanctuary (Raga Kafi)',
    titleDevanagari: 'ध्वनिक गिटार व बांसुरी • राग काफी',
    artist: 'Vrindopnishad Naad Studio',
    album: 'Vrindopnishad Acoustic Ensembles',
    durationSec: 600,
    mood: 'peaceful',
    raga: 'काफी',
    instruments: ['Acoustic Guitar', 'Bansuri', 'Tabla', 'Tanpura'],
    tempoBpm: 72,
    language: 'Instrumental',
    deityTheme: 'निशीथ यमुना तट शान्ति',
    tags: ['guitar', 'bansuri', 'tabla', 'kafi', 'peaceful', 'fingerstyle', 'ensemble'],
    loopable: true,
    loudnessLufs: -12.5,
    arousalScore: 0.40,
    predictabilityScore: 0.82,
    hasLyrics: false,
    hasRhythmicPulse: true,
    soundProfile: 'calm',
    referencePitchHz: 440,
    loopCodec: 'procedural',
    stems: { procedural: true },
    evidenceTag: 'TRADITIONAL',
    containsAiVocals: false,
    audioVariants: {},
    synthesisPreset: {
      kind: 'ensemble-guitar-flute',
      baseHz: 146.83,
      ragaName: 'काफी',
      semitones: [0, 2, 3, 5, 7, 9, 10, 12],
      droneRatio: 1.5,
      warmthCutoffHz: 920,
      phraseIntervalSec: 3.4,
      shimmerLevel: 0.14,
    },
    coverArtUrl: '/assets/temples/keshi-ghat.webp',
    licenseType: 'original',
    licenseSource: 'Vrindopnishad Physical-Modeled Acoustic Synthesis',
    rightsHolder: 'Vrindopnishad Sanctuary',
    status: 'published',
    isDefaultFallback: false,
  },
  ...PUBLISHED_ALBUM_TRACKS,
];

export const BUILTIN_SYSTEM_PLAYLISTS: MusicPlaylist[] = [
  ...PUBLISHED_ALBUM_PLAYLISTS,
  {
    id: 'sys-morning',
    slug: 'morning-mangala',
    title: 'Morning Sanctuary',
    titleDevanagari: 'प्रातः मंगला',
    description: 'प्रभातकालीन मंगला व शृंगार प्रहर हेतु शांत राग भैरव एवं बिलावल वाद्य',
    kind: 'system',
    mood: 'morning',
    praharSlot: 'mangala',
    coverArtUrl: '/assets/darshan/radharaman-venu.webp',
    trackIds: ['vrind-mangala-bhairav', 'vrind-shehnai-mangala-bilaval', 'vrind-nikunj-bilaval', 'vrind-braj-bhopali'],
    status: 'published',
  },
  {
    id: 'sys-evening',
    slug: 'evening-sandhya',
    title: 'Evening Sandhya',
    titleDevanagari: 'संध्या आरती',
    description: 'गोधूलि व संध्या उपासना हेतु राग यमन कल्याण तथा भोपाली स्वर-माधुरी',
    kind: 'system',
    mood: 'evening',
    praharSlot: 'sandhya',
    coverArtUrl: '/assets/darshan/radharaman-venu.webp',
    trackIds: ['vrind-sandhya-yaman', 'vrind-sitar-tabla-yaman', 'vrind-guitar-bansuri-kafi', 'vrind-braj-bhopali'],
    status: 'published',
  },
  {
    id: 'sys-meditation',
    slug: 'meditation-dhyana',
    title: 'Deep Meditation',
    titleDevanagari: 'एकाग्र ध्यान',
    description: 'मानसी सेवा व गहन ध्यान के लिए राग मालकौंस और बागेश्री की सूक्ष्म तानपूरा गुंजन',
    kind: 'system',
    mood: 'meditation',
    coverArtUrl: '/assets/darshan/radharaman-neel.webp',
    trackIds: ['vrind-dhyana-malkauns', 'vrind-shayan-bageshri', 'vrind-yamuna-sarang'],
    status: 'published',
  },
  {
    id: 'sys-kirtan',
    slug: 'kirtan-ras',
    title: 'Kirtan & Ras',
    titleDevanagari: 'संकीर्तन भाव',
    description: 'रसिक पदावली एवं संकीर्तन पाठ हेतु राग केदार व बिलावल का भक्ति-प्रवाह',
    kind: 'system',
    mood: 'kirtan',
    coverArtUrl: '/assets/darshan/radharaman-venu.webp',
    trackIds: ['vrind-harmonium-dholak-bhajan', 'vrind-kirtan-kedar', 'vrind-sitar-tabla-yaman', 'vrind-nikunj-bilaval'],
    status: 'published',
  },
  {
    id: 'sys-focus',
    slug: 'svadhyaya-focus',
    title: 'Scripture Focus',
    titleDevanagari: 'स्वाध्याय एकाग्रता',
    description: 'गीता, भागवत व रामायण के दीर्घ पठन हेतु शांत, अविचल वाद्य पृष्ठभूमि',
    kind: 'system',
    mood: 'focus',
    praharSlot: 'rajbhog',
    coverArtUrl: '/assets/temples/keshi-ghat.webp',
    trackIds: ['vrind-yamuna-sarang', 'vrind-nikunj-bilaval', 'vrind-dhyana-malkauns'],
    status: 'published',
  },
  {
    id: 'sys-night',
    slug: 'shayan-night',
    title: 'Shayan Night Peace',
    titleDevanagari: 'शयन विश्राम',
    description: 'रात्रि पठन एवं शयन प्रहर के लिए अत्यंत मृदु राग बागेश्री व मालकौंस',
    kind: 'system',
    mood: 'night',
    praharSlot: 'shayan',
    coverArtUrl: '/assets/darshan/radharaman-neel.webp',
    trackIds: ['vrind-shayan-bageshri', 'vrind-dhyana-malkauns'],
    status: 'published',
  },
];

export const BUILTIN_CONTENT_MAPPINGS: ContentMusicMapping[] = [
  // Sacred silence example: strict Vaidik Gayatri mantra recitation stays completely silent by default
  {
    id: 'map-silent-gayatri',
    name: 'Vaidik Gayatri Mantra — Sacred Silence',
    scopeLevel: 'content_item',
    contentType: 'ritual',
    contentId: 'gayatri-mantra',
    isSilent: true,
    priority: 100,
    version: 1,
    status: 'published',
  },
  {
    id: 'map-silent-maa-gayatri',
    name: 'Maa Gayatri Mantra (Canonical Slug) — Sacred Silence',
    scopeLevel: 'content_item',
    contentType: 'ritual',
    contentId: 'maa-gayatri',
    isSilent: true,
    priority: 100,
    version: 1,
    status: 'published',
  },
  // Grantha-level mappings
  {
    id: 'map-grantha-hit-chaurasi',
    name: 'Shri Hit Chaurasi — Nikunj Ras',
    scopeLevel: 'grantha',
    granthaId: 'hit-chaurasi',
    playlistId: 'sys-kirtan',
    trackId: 'vrind-nikunj-bilaval',
    isSilent: false,
    priority: 80,
    version: 1,
    status: 'published',
  },
  {
    id: 'map-grantha-bhagavad-gita',
    name: 'Shrimad Bhagavad Gita — Deep Focus',
    scopeLevel: 'grantha',
    granthaId: 'bhagavad-gita',
    playlistId: 'sys-focus',
    trackId: 'vrind-yamuna-sarang',
    isSilent: false,
    priority: 80,
    version: 1,
    status: 'published',
  },
  {
    id: 'map-grantha-shrimad-bhagavatam',
    name: 'Shrimad Bhagavatam — Contemplative Reading',
    scopeLevel: 'grantha',
    granthaId: 'shrimad-bhagavatam',
    playlistId: 'sys-focus',
    trackId: 'vrind-braj-bhopali',
    isSilent: false,
    priority: 75,
    version: 1,
    status: 'published',
  },
  {
    id: 'map-grantha-stotras',
    name: 'Braj & Rasik Stotras — Evening Glow',
    scopeLevel: 'grantha',
    granthaId: 'stotras',
    playlistId: 'sys-evening',
    trackId: 'vrind-sandhya-yaman',
    isSilent: false,
    priority: 75,
    version: 1,
    status: 'published',
  },
  // Category-level mappings
  {
    id: 'map-cat-dhyana',
    name: 'Dhyana Focus Mode — Deep Meditation',
    scopeLevel: 'category',
    category: 'dhyana',
    playlistId: 'sys-meditation',
    trackId: 'vrind-dhyana-malkauns',
    isSilent: false,
    priority: 70,
    version: 1,
    status: 'published',
  },
  {
    id: 'map-cat-rituals',
    name: 'Nitya Upasana & Aarti — Sandhya Ambience',
    scopeLevel: 'category',
    category: 'ritual',
    playlistId: 'sys-evening',
    trackId: 'vrind-sandhya-yaman',
    isSilent: false,
    priority: 65,
    version: 1,
    status: 'published',
  },
  {
    id: 'map-cat-places-stories',
    name: 'Braj Dham, Katha & Saint Charitra',
    scopeLevel: 'category',
    category: 'place',
    playlistId: 'sys-morning',
    trackId: 'vrind-braj-bhopali',
    isSilent: false,
    priority: 60,
    version: 1,
    status: 'published',
  },
  // Ashtayama Time-of-Day Prahar mappings
  {
    id: 'map-prahar-mangala',
    name: 'Mangala / Shringar Prahar — Morning Bansuri',
    scopeLevel: 'prahar',
    praharSlot: 'mangala',
    playlistId: 'sys-morning',
    trackId: 'vrind-mangala-bhairav',
    isSilent: false,
    priority: 40,
    version: 1,
    status: 'published',
  },
  {
    id: 'map-prahar-shringar',
    name: 'Shringar Prahar — Nikunj Bilaval',
    scopeLevel: 'prahar',
    praharSlot: 'shringar',
    playlistId: 'sys-morning',
    trackId: 'vrind-nikunj-bilaval',
    isSilent: false,
    priority: 40,
    version: 1,
    status: 'published',
  },
  {
    id: 'map-prahar-rajbhog',
    name: 'Rajbhog / Afternoon — Yamuna Sarang',
    scopeLevel: 'prahar',
    praharSlot: 'rajbhog',
    playlistId: 'sys-focus',
    trackId: 'vrind-yamuna-sarang',
    isSilent: false,
    priority: 40,
    version: 1,
    status: 'published',
  },
  {
    id: 'map-prahar-sandhya',
    name: 'Sandhya Aarti Prahar — Raga Yaman',
    scopeLevel: 'prahar',
    praharSlot: 'sandhya',
    playlistId: 'sys-evening',
    trackId: 'vrind-sandhya-yaman',
    isSilent: false,
    priority: 40,
    version: 1,
    status: 'published',
  },
  {
    id: 'map-prahar-shayan',
    name: 'Shayan Night Prahar — Soft Bageshri',
    scopeLevel: 'prahar',
    praharSlot: 'shayan',
    playlistId: 'sys-night',
    trackId: 'vrind-shayan-bageshri',
    isSilent: false,
    priority: 40,
    version: 1,
    status: 'published',
  },
  // Platform default fallback
  {
    id: 'map-platform-default',
    name: 'Vrindopnishad Default Serene Ambience',
    scopeLevel: 'platform_default',
    playlistId: 'sys-focus',
    trackId: 'vrind-nikunj-bilaval',
    isSilent: false,
    priority: 10,
    version: 1,
    status: 'published',
  },
];

let memoryCatalog: MusicCatalogBundle | null = null;
let inflightFetch: Promise<MusicCatalogBundle> | null = null;

export function getBuiltinCatalogBundle(): MusicCatalogBundle {
  return {
    version: 'builtin-2',
    tracks: BUILTIN_SACRED_TRACKS.filter((t) => validateTrackLicense(t).valid && validateTrackForPublish(t).valid),
    playlists: [...BUILTIN_SYSTEM_PLAYLISTS],
    mappings: [...BUILTIN_CONTENT_MAPPINGS],
    fetchedAt: Date.now(),
    source: 'builtin',
  };
}

export function getCatalogSync(): MusicCatalogBundle {
  if (memoryCatalog) return memoryCatalog;
  memoryCatalog = getBuiltinCatalogBundle();
  return memoryCatalog;
}

/**
 * Merges remote Edge/Supabase catalog entries cleanly atop built-in original tracks,
 * rejecting any published track missing required copyright/licensing fields.
 */
export function mergeCatalogBundles(
  base: MusicCatalogBundle,
  remote: Partial<MusicCatalogBundle> | null | undefined,
  options?: { allowDrafts?: boolean }
): MusicCatalogBundle {
  if (!remote) return base;
  const allowDrafts = Boolean(options?.allowDrafts);

  const trackById = new Map<string, MusicTrack>();
  for (const t of base.tracks) trackById.set(t.id, t);
  if (Array.isArray(remote.tracks)) {
    for (const rawTrack of remote.tracks) {
      if (!rawTrack || !rawTrack.id) continue;
      if (!allowDrafts && rawTrack.status !== 'published') continue;
      // FAIL-CLOSED: Preserve null/undefined psychoacoustic scores on unrated remote tracks
      // so they are strictly excluded from Reading Mode until explicitly measured/reviewed!
      const t: MusicTrack = {
        ...rawTrack,
        arousalScore:
          typeof rawTrack.arousalScore === 'number' && Number.isFinite(rawTrack.arousalScore)
            ? rawTrack.arousalScore
            : null,
        predictabilityScore:
          typeof rawTrack.predictabilityScore === 'number' && Number.isFinite(rawTrack.predictabilityScore)
            ? rawTrack.predictabilityScore
            : null,
        hasLyrics: typeof rawTrack.hasLyrics === 'boolean' ? rawTrack.hasLyrics : null,
        hasRhythmicPulse: typeof rawTrack.hasRhythmicPulse === 'boolean' ? rawTrack.hasRhythmicPulse : null,
        soundProfile:
          rawTrack.soundProfile ||
          (rawTrack.mood === 'kirtan'
            ? 'devotional_uplift'
            : rawTrack.mood === 'focus' || rawTrack.mood === 'meditation'
              ? 'focus'
              : rawTrack.mood === 'night'
                ? 'sleep'
                : 'calm'),
        referencePitchHz: rawTrack.referencePitchHz === 432 ? 432 : 440,
        loopCodec: rawTrack.loopCodec || (rawTrack.synthesisPreset ? 'procedural' : undefined),
        evidenceTag: rawTrack.evidenceTag || 'TRADITIONAL',
        containsAiVocals: Boolean(rawTrack.containsAiVocals),
      };
      if (t.status === 'published' && (!validateTrackLicense(t).valid || !validateTrackForPublish(t).valid)) continue;
      trackById.set(t.id, t);
    }
  }

  const playlistById = new Map<string, MusicPlaylist>();
  for (const p of base.playlists) playlistById.set(p.id, p);
  if (Array.isArray(remote.playlists)) {
    for (const p of remote.playlists) {
      if (!p || !p.id) continue;
      if (!allowDrafts && p.status !== 'published') continue;
      playlistById.set(p.id, p);
    }
  }

  const mappingById = new Map<string, ContentMusicMapping>();
  for (const m of base.mappings) mappingById.set(m.id, m);
  if (Array.isArray(remote.mappings)) {
    for (const m of remote.mappings) {
      if (!m || !m.id) continue;
      if (!allowDrafts && m.status !== 'published') continue;
      mappingById.set(m.id, m);
    }
  }

  return {
    version: remote.version || base.version,
    tracks: Array.from(trackById.values()),
    playlists: Array.from(playlistById.values()),
    mappings: Array.from(mappingById.values()),
    fetchedAt: Date.now(),
    source: allowDrafts ? 'draft-preview' : 'edge',
  };
}

export async function loadMusicCatalog(options?: {
  forceRefresh?: boolean;
  previewDrafts?: boolean;
  authToken?: string;
}): Promise<MusicCatalogBundle> {
  const builtin = getBuiltinCatalogBundle();

  if (typeof window === 'undefined') {
    return builtin;
  }

  const previewDrafts =
    Boolean(options?.previewDrafts) ||
    new URLSearchParams(window.location.search).get('musicPreview') === 'draft';

  if (!options?.forceRefresh && !previewDrafts && memoryCatalog && Date.now() - memoryCatalog.fetchedAt < CATALOG_TTL_MS && memoryCatalog.source === 'edge') {
    return memoryCatalog;
  }

  // Hydrate IDB cached catalog first for instant offline/cold startup
  if (!options?.forceRefresh && !previewDrafts) {
    try {
      const cached = await get<MusicCatalogBundle>(CATALOG_CACHE_KEY);
      if (cached && Array.isArray(cached.tracks) && Date.now() - (cached.fetchedAt || 0) < CATALOG_TTL_MS) {
        memoryCatalog = mergeCatalogBundles(builtin, cached);
        return memoryCatalog;
      }
    } catch {}
  }

  if (inflightFetch && !options?.forceRefresh) {
    return inflightFetch;
  }

  inflightFetch = (async () => {
    try {
      if (isMusicApiUnavailable() && !options?.forceRefresh) {
        memoryCatalog = memoryCatalog || builtin;
        return memoryCatalog;
      }
      const url = previewDrafts ? '/api/music/catalog?preview=draft' : '/api/music/catalog';
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (options?.authToken) {
        headers.Authorization = `Bearer ${options.authToken}`;
      }
      const res = await fetch(url, { headers });
      markMusicApiStatus(res.status);
      if (!res.ok) {
        memoryCatalog = memoryCatalog || builtin;
        return memoryCatalog;
      }
      const data = (await res.json()) as Partial<MusicCatalogBundle>;
      const merged = mergeCatalogBundles(builtin, data, { allowDrafts: previewDrafts });
      memoryCatalog = merged;
      if (!previewDrafts) {
        try {
          await set(CATALOG_CACHE_KEY, merged);
        } catch {}
      }
      return merged;
    } catch {
      memoryCatalog = memoryCatalog || builtin;
      return memoryCatalog;
    } finally {
      inflightFetch = null;
    }
  })();

  return inflightFetch;
}

export function resetCatalogCache(): void {
  memoryCatalog = null;
}
