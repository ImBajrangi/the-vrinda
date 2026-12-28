/**
 * Vaani Studio — Minimal, Calm & Responsive Client Engine
 * Standalone local creative studio (strictly separate from official Vrindopnisad app).
 */

const $ = (id) => document.getElementById(id);

const state = {
  mode: 'poster', // 'poster' | 'video' | 'srt'
  bootstrap: null,
  project: {
    slug: 'zihaal-e-miskeen-khusrau-ghazal',
    titleDevanagari: 'ज़े-हाल-ए-मिस्कीं मकुन तग़ाफ़ुल',
    artist: 'हज़रत अमीर ख़ुसरो',
    raga: 'यमन',
    style: 'mehfil-shama',
    mood: 'mehfil_shama',
    line1: 'ज़े-हाल-ए-मिस्कीं',
    line2: 'मकुन तग़ाफ़ुल',
    sub: 'अमीर ख़ुसरो • राग यमन',
    badge: '',
    invocation: '॥ श्री राधावल्लभ लाल की जय ॥',
    mantra: 'राधे',
    brandText: 'वृन्दोपनिषद्',
    showBrand: true,
    showInvocation: true,
    textSide: 'left',
    textTone: 'light',
    heroImage: 'scratch/production-videos/assets/pinterest-plates/pin-b3-temple-arch-devotion.webp',
    rawRelPath: '',
    masterSettings: {
      heroSide: 'right',
      mode: 'auto',
      gradHex: '#180A05',
      gradAlpha: 0.90,
      bgBright: -0.05,
      featherRatio: 0.36,
      focalY: 0.22,
      cropBottomPct: 0,
    },
    extractedSwatches: [],
    overrides: {},
    audioPath: '',
    audioDurationSec: 180,
    scenes: [],
    cues: [],
    canonicalLyrics: '',
    includeIntro: true,
    includeOutro: true,
    showOpeningTitleCard: true,
    kenBurns: true,
    showWatermark: true,
    showRagaWhisper: true,
    captionStyle: {
      singAlongSweep: true,
      showPrevNext: true,
      showAccentBar: true,
      showFlourish: true,
      fontFamily: 'Laila',
      fontSizePx: 60,
      side: 'auto',
      insetX: 96,
      offsetY: 0,
      maxWidthPx: 740,
      scrimOpacity: 0.62,
      litColor: '',
      baseColor: '',
      accentColor: '',
    },
    seo: { title: '', tags: '', hashtags: '', pinnedComment: '' },
  },
  isPlaying: false,
  currentTime: 0,
  totalDuration: 188,
  rafId: null,
};

async function withSpinner(btn, label, fn) {
  if (!btn || btn.disabled) return;
  const orig = btn.innerHTML;
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${label}</span>`;
  try {
    return await fn();
  } finally {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.innerHTML = orig;
  }
}

function setStatus(msg, pct = null) {
  $('status-text').textContent = msg;
  const wrap = $('progress-wrap');
  const fill = $('progress-fill');
  if (pct === null) wrap.classList.add('hidden');
  else {
    wrap.classList.remove('hidden');
    fill.style.width = `${Math.max(2, Math.min(100, pct))}%`;
  }
}

function setupSlidingTrack(trackEl, onSelect) {
  const pill = trackEl.querySelector('.sliding-pill');
  const buttons = Array.from(trackEl.querySelectorAll('.sliding-btn'));
  const move = () => {
    const active = buttons.find((b) => b.classList.contains('active')) || buttons[0];
    if (!active || !pill) return;
    pill.style.width = `${active.offsetWidth}px`;
    pill.style.transform = `translate3d(${active.offsetLeft}px, 0, 0)`;
  };
  buttons.forEach((b) => {
    b.addEventListener('click', () => {
      buttons.forEach((x) => { x.classList.remove('active'); x.setAttribute('aria-selected', 'false'); });
      b.classList.add('active');
      b.setAttribute('aria-selected', 'true');
      move();
      onSelect(b.dataset.mode || b.dataset.val);
    });
  });
  new ResizeObserver(move).observe(trackEl);
  requestAnimationFrame(move);
  return {
    setActive(val) {
      buttons.forEach((x) => {
        const match = (x.dataset.mode || x.dataset.val) === val;
        x.classList.toggle('active', match);
        x.setAttribute('aria-selected', String(match));
      });
      move();
    },
  };
}

function fitStageFrames() {
  const w = $('stage-viewport')?.clientWidth || 0;
  if (w <= 0) return;
  $('poster-iframe').style.transform = `scale(${(w / 1280).toFixed(5)})`;
  $('cinema-iframe').style.transform = `scale(${(w / 1920).toFixed(5)})`;
}

let posterTimer = null;
const schedulePoster = () => { clearTimeout(posterTimer); posterTimer = setTimeout(refreshPoster, 90); };

async function refreshPoster() {
  const p = state.project;
  const res = await fetch('/api/poster/preview-html', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      slug: p.slug,
      style: p.style,
      textSide: p.textSide,
      textTone: p.textTone,
      heroImage: p.heroImage,
      thumbnailLine1: p.line1,
      thumbnailLine2: p.line2,
      thumbnailSubline: p.sub,
      thumbnailBadge: p.badge,
      invocation: p.invocation,
      mantra: p.mantra,
      brandText: p.brandText,
      showBrand: p.showBrand,
      showInvocation: p.showInvocation,
      overrides: p.overrides,
    }),
  });
  $('poster-iframe').srcdoc = await res.text();
}

let cinemaTimer = null;
const scheduleCinema = () => { clearTimeout(cinemaTimer); cinemaTimer = setTimeout(refreshCinema, 160); };

async function refreshCinema() {
  const res = await fetch('/api/recipe/build', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(state.project),
  });
  const { recipe } = await res.json();
  state.totalDuration = Number(recipe.specs?.durationSeconds || 120);
  const iframe = $('cinema-iframe');
  if (iframe.contentWindow) {
    let previewT = state.currentTime;
    if (previewT < 0.2 && recipe.cues?.length) {
      const c0 = recipe.cues[0];
      previewT = Number((c0.startSec + (c0.endSec - c0.startSec) * 0.52).toFixed(2));
      state.currentTime = previewT;
    }
    iframe.contentWindow.postMessage({ type: 'studio:init', recipe, t: previewT }, '*');
  }
  updateTransport();
}

function seekCinema(t, syncAudio = true) {
  const clamped = Math.max(0, Math.min(state.totalDuration || 100, Number(t || 0)));
  state.currentTime = clamped;
  $('cinema-iframe').contentWindow?.postMessage({ type: 'studio:seek', t: clamped }, '*');
  if (syncAudio) {
    const audio = $('studio-audio');
    const audioStart = state.project.includeIntro !== false ? 3.4 : 0;
    if (audio.src && isFinite(audio.duration)) {
      const target = Math.max(0, Math.min(audio.duration - 0.1, clamped - audioStart));
      if (Math.abs(audio.currentTime - target) > 0.18) audio.currentTime = target;
    }
  }
  updateTransport();
  highlightActiveCue();
}

const fmtTime = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function updateTransport() {
  const pct = state.totalDuration > 0 ? (state.currentTime / state.totalDuration) * 100 : 0;
  $('m3-played').style.width = `${Math.max(0, Math.min(100, pct)).toFixed(2)}%`;
  $('m3-scrubber').setAttribute('aria-valuenow', String(Math.round(pct)));
  $('time-readout').textContent = `${fmtTime(state.currentTime)} / ${fmtTime(state.totalDuration)}`;
}

function togglePlayback() {
  const audio = $('studio-audio');
  const btn = $('btn-play-pause');
  if (state.isPlaying) {
    state.isPlaying = false;
    audio.pause();
    cancelAnimationFrame(state.rafId);
    btn.textContent = '▶ Play';
    return;
  }
  state.isPlaying = true;
  btn.textContent = '⏸ Pause';
  const audioStart = state.project.includeIntro !== false ? 3.4 : 0;
  let lastWall = performance.now();
  if (audio.src && state.currentTime >= audioStart) {
    audio.currentTime = Math.max(0, state.currentTime - audioStart);
    audio.play().catch(() => {});
  }
  const tick = (now) => {
    if (!state.isPlaying) return;
    const dt = (now - lastWall) / 1000;
    lastWall = now;
    if (audio.src && state.currentTime >= audioStart && !audio.paused && isFinite(audio.currentTime)) {
      state.currentTime = audioStart + audio.currentTime;
    } else {
      state.currentTime += dt;
      if (audio.src && state.currentTime >= audioStart && audio.paused && state.currentTime < audioStart + (audio.duration || 0)) {
        audio.currentTime = Math.max(0, state.currentTime - audioStart);
        audio.play().catch(() => {});
      }
    }
    if (state.currentTime >= state.totalDuration) {
      state.currentTime = 0;
      togglePlayback();
      seekCinema(0, true);
      return;
    }
    seekCinema(state.currentTime, false);
    state.rafId = requestAnimationFrame(tick);
  };
  state.rafId = requestAnimationFrame(tick);
}

let heroSideCtrl, posterAlignCtrl, capSideCtrl;

function syncUI() {
  const p = state.project;
  $('p-line1').value = p.line1 || '';
  $('p-line2').value = p.line2 || '';
  $('p-sub').value = p.sub || '';
  $('p-brand-text').value = p.brandText || 'वृन्दोपनिषद्';
  $('p-show-brand').checked = p.showBrand !== false;
  $('p-show-inv').checked = p.showInvocation !== false;
  $('p-invocation').value = p.invocation || '॥ श्री राधावल्लभ लाल की जय ॥';

  document.querySelectorAll('.style-chip').forEach((c) => c.classList.toggle('active', c.dataset.style === p.style));

  const ov = p.overrides || {};
  $('ov-font-l1').value = ov.fontL1 || '';
  $('ov-font-l2').value = ov.fontL2 || '';
  $('ov-size-l1').value = ov.sizeL1 || 72;
  $('val-size-l1').textContent = ov.sizeL1 ? `${ov.sizeL1}px` : 'Auto';
  $('ov-size-l2').value = ov.sizeL2 || 106;
  $('val-size-l2').textContent = ov.sizeL2 ? `${ov.sizeL2}px` : 'Auto';
  $('ov-off-x').value = ov.offsetX || 0;
  $('val-off-x').textContent = `${ov.offsetX || 0}px`;
  $('ov-off-y').value = ov.offsetY || 0;
  $('val-off-y').textContent = `${ov.offsetY || 0}px`;
  $('ov-veil-op').value = Math.round((ov.veilOpacity ?? 1) * 100);
  $('val-veil-op').textContent = `${Math.round((ov.veilOpacity ?? 1) * 100)}%`;
  posterAlignCtrl?.setActive(ov.textAlign || 'center');

  $('c-mood').value = p.mood || 'mehfil_shama';
  $('c-intro').checked = p.includeIntro !== false;
  $('c-outro').checked = p.includeOutro !== false;
  $('c-title-card').checked = p.showOpeningTitleCard !== false;
  $('c-kenburns').checked = p.kenBurns !== false;

  const cs = p.captionStyle || {};
  $('cs-font').value = cs.fontFamily || 'Laila';
  $('cs-size').value = cs.fontSizePx || 60;
  $('val-cs-size').textContent = `${cs.fontSizePx || 60}px`;
  $('cs-width').value = cs.maxWidthPx || 740;
  $('val-cs-width').textContent = `${cs.maxWidthPx || 740}px`;
  $('cs-x').value = cs.insetX ?? 96;
  $('val-cs-x').textContent = `${cs.insetX ?? 96}px`;
  $('cs-y').value = cs.offsetY ?? 0;
  $('val-cs-y').textContent = `${cs.offsetY ?? 0}px`;
  $('cs-scrim').value = Math.round((cs.scrimOpacity ?? 0.62) * 100);
  $('val-cs-scrim').textContent = `${Math.round((cs.scrimOpacity ?? 0.62) * 100)}%`;
  $('cs-sweep').checked = cs.singAlongSweep !== false;
  $('cs-prevnext').checked = cs.showPrevNext !== false;
  $('cs-accentbar').checked = cs.showAccentBar !== false;
  $('cs-flourish').checked = cs.showFlourish !== false;
  capSideCtrl?.setActive(cs.side || 'auto');

  const audio = $('studio-audio');
  if (p.audioPath) {
    const u = '/' + p.audioPath.replace(/^\/+/, '');
    if (!audio.src.endsWith(u)) audio.src = u;
    $('audio-file-label').textContent = `${p.audioPath.split('/').pop()} (${fmtTime(p.audioDurationSec)})`;
  } else {
    audio.removeAttribute('src');
    $('audio-file-label').textContent = 'No audio loaded';
  }

  $('input-canonical-lyrics').value = p.canonicalLyrics || (p.cues || []).map((c) => c.devanagari.replace(/\n/g, ' ')).join('\n');
  renderScenes();
  renderCues();
  highlightPlate();
}

function renderPlates(filter = '') {
  const q = filter.trim().toLowerCase();
  const plates = (state.bootstrap?.plates || []).filter((pl) => !q || pl.name.toLowerCase().includes(q) || pl.group.toLowerCase().includes(q));
  $('plate-count').textContent = String(plates.length);
  const grid = $('plate-grid');
  grid.innerHTML = '';
  for (const pl of plates) {
    const div = document.createElement('div');
    div.className = `plate-thumb${state.project.heroImage === pl.src ? ' active' : ''}`;
    div.title = pl.name;
    div.dataset.src = pl.src;
    div.innerHTML = `<img src="/${pl.src}" loading="lazy" alt="${pl.name}"/>`;
    div.addEventListener('click', () => {
      state.project.heroImage = pl.src;
      state.project.textSide = pl.textSide || 'left';
      state.project.textTone = pl.textTone || 'light';
      if (state.project.scenes.length === 0) state.project.scenes.push({ src: pl.src, textSide: pl.textSide, textTone: pl.textTone });
      else if (state.mode === 'poster') state.project.scenes[0] = { src: pl.src, textSide: pl.textSide, textTone: pl.textTone };
      else state.project.scenes.push({ src: pl.src, textSide: pl.textSide, textTone: pl.textTone });
      highlightPlate();
      renderScenes();
      schedulePoster();
      if (state.mode !== 'poster') scheduleCinema();
      setStatus(`Picture selected: ${pl.name}`);
    });
    grid.appendChild(div);
  }
}

const highlightPlate = () => {
  document.querySelectorAll('.plate-thumb').forEach((el) => el.classList.toggle('active', el.dataset.src === state.project.heroImage));
};

function renderScenes() {
  const deck = $('scene-deck');
  deck.innerHTML = '';
  (state.project.scenes || []).forEach((sc, idx) => {
    const div = document.createElement('div');
    div.className = 'scene-item';
    div.innerHTML = `<img src="/${sc.src}" alt="Scene ${idx + 1}"/><button class="rm-scene" title="Remove">×</button>`;
    div.querySelector('.rm-scene').addEventListener('click', () => {
      if (state.project.scenes.length <= 1) return setStatus('Keep at least 1 scene.');
      state.project.scenes.splice(idx, 1);
      renderScenes();
      scheduleCinema();
    });
    deck.appendChild(div);
  });
}

function renderCues() {
  const list = $('cue-list');
  list.innerHTML = '';
  (state.project.cues || []).forEach((c, idx) => {
    const row = document.createElement('div');
    row.className = 'cue-row';
    row.dataset.idx = String(idx);
    row.innerHTML = `
      <input type="number" step="0.1" value="${c.startSec}" title="Start (s)" />
      <input type="number" step="0.1" value="${c.endSec}" title="End (s)" />
      <input type="text" class="hindi" value="${String(c.devanagari || '').replace(/"/g, '&quot;').replace(/\n/g, ' / ')}" title="Use / for line break" />
      <button class="btn btn-sm" style="padding:0;height:30px;" title="Delete">✕</button>
    `;
    const [a, b, txt] = row.querySelectorAll('input');
    row.addEventListener('click', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      seekCinema(Number(c.startSec) + Math.min(1.0, (Number(c.endSec) - Number(c.startSec)) * 0.4), true);
    });
    a.addEventListener('change', () => { c.startSec = Number(a.value); scheduleCinema(); });
    b.addEventListener('change', () => { c.endSec = Number(b.value); scheduleCinema(); });
    txt.addEventListener('change', () => { c.devanagari = txt.value.split(/\s*\/\s*/).join('\n').trim(); scheduleCinema(); });
    row.querySelector('button').addEventListener('click', () => { state.project.cues.splice(idx, 1); renderCues(); scheduleCinema(); });
    list.appendChild(row);
  });
}

function highlightActiveCue() {
  const t = state.currentTime;
  document.querySelectorAll('.cue-row').forEach((row) => {
    const c = state.project.cues[Number(row.dataset.idx)];
    row.classList.toggle('active', Boolean(c && t >= c.startSec && t <= c.endSec));
  });
}

function switchMode(newMode) {
  state.mode = newMode;
  const isPoster = newMode === 'poster';
  const isSrt = newMode === 'srt';

  $('poster-iframe').classList.toggle('hidden', !isPoster);
  $('cinema-iframe').classList.toggle('hidden', isPoster);
  $('poster-actions').classList.toggle('hidden', !isPoster);
  $('video-actions').classList.toggle('hidden', isPoster);
  $('cinema-transport').classList.toggle('hidden', isPoster);
  $('srt-workbench').classList.toggle('hidden', !isSrt);
  $('sec-poster').classList.toggle('hidden', !isPoster);
  $('sec-video').classList.toggle('hidden', isPoster);

  fitStageFrames();
  if (isPoster) schedulePoster();
  else refreshCinema();
}

async function handleImageUpload(file) {
  if (!file) return;
  await withSpinner($('btn-upload-img'), 'Filling...', async () => {
    setStatus(`Auto-filling "${file.name}" to 16:9...`, 40);
    const buf = await file.arrayBuffer();
    const res = await fetch('/api/upload-image', {
      method: 'POST',
      headers: { 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': 'application/octet-stream' },
      body: buf,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');

    state.bootstrap.plates = data.plates;
    state.project.rawRelPath = data.rawRelPath;
    state.project.heroImage = data.plateRelPath;
    state.project.textTone = data.analysis.textTone;
    state.project.textSide = data.masterSettings.heroSide === 'left' ? 'right' : 'left';
    state.project.style = data.analysis.recommendedStyle;
    state.project.mood = data.analysis.recommendedMood;
    state.project.masterSettings = data.masterSettings;
    state.project.extractedSwatches = data.analysis.swatches || [];
    state.project.overrides = {};
    if (state.project.scenes.length === 0) state.project.scenes = [{ src: data.plateRelPath, textSide: state.project.textSide, textTone: state.project.textTone }];
    else state.project.scenes[0] = { src: data.plateRelPath, textSide: state.project.textSide, textTone: state.project.textTone };

    $('raw-master-controls').classList.remove('hidden');
    $('raw-dims-label').textContent = `${data.analysis.width}×${data.analysis.height} → 1080p`;
    $('input-grad-hex').value = data.analysis.autoGradHex;
    heroSideCtrl?.setActive(data.masterSettings.heroSide);
    renderSwatches();
    renderPlates($('plate-search').value);
    syncUI();
    await refreshPoster();
    if (state.mode !== 'poster') await refreshCinema();
    setStatus(`Auto-filled "${file.name}" & matched colors.`, null);
  }).catch((e) => setStatus(`Error: ${e.message}`, null));
}

function renderSwatches() {
  const row = $('swatch-row');
  const picker = $('input-grad-hex');
  row.innerHTML = '';
  for (const hex of state.project.extractedSwatches || []) {
    const dot = document.createElement('button');
    dot.className = `swatch-dot${state.project.masterSettings.gradHex.toUpperCase() === hex.toUpperCase() ? ' active' : ''}`;
    dot.style.background = hex;
    dot.title = hex;
    dot.addEventListener('click', () => {
      state.project.masterSettings.gradHex = hex;
      picker.value = hex;
      renderSwatches();
      remasterPlate();
    });
    row.appendChild(dot);
  }
  row.appendChild(picker);
}

async function remasterPlate() {
  if (!state.project.rawRelPath) return;
  await withSpinner($('btn-remaster-now'), 'Applying...', async () => {
    setStatus('Updating gradient fill...', 55);
    const ms = state.project.masterSettings;
    const res = await fetch('/api/remaster-plate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawRelPath: state.project.rawRelPath, ...ms }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    state.project.heroImage = data.plateRelPath;
    state.project.textSide = ms.heroSide === 'left' ? 'right' : 'left';
    if (state.project.scenes.length) {
      state.project.scenes[0].src = data.plateRelPath;
      state.project.scenes[0].textSide = state.project.textSide;
    }
    renderScenes();
    await refreshPoster();
    if (state.mode !== 'poster') await refreshCinema();
    setStatus(`Gradient updated (${data.mastered.kb} KB).`, null);
  }).catch((e) => setStatus(`Error: ${e.message}`, null));
}

async function handleAudioUpload(file) {
  if (!file) return;
  await withSpinner($('btn-upload-audio'), 'Uploading...', async () => {
    const buf = await file.arrayBuffer();
    const res = await fetch('/api/upload-audio', {
      method: 'POST',
      headers: { 'X-File-Name': encodeURIComponent(file.name), 'Content-Type': 'application/octet-stream' },
      body: buf,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    state.project.audioPath = data.audioRelPath;
    state.project.audioDurationSec = data.durationSec;
    syncUI();
    if (state.mode !== 'poster') await refreshCinema();
    setStatus(`Audio loaded: ${file.name} (${fmtTime(data.durationSec)})`);
  }).catch((e) => setStatus(`Error: ${e.message}`));
}

async function loadTrack(slug) {
  if (slug === '__new__') {
    Object.assign(state.project, {
      slug: 'new-project',
      line1: 'वृन्दावन धाम',
      line2: 'श्री राधा कृष्ण',
      sub: 'वृन्दोपनिषद् प्रस्तुति',
      audioPath: '',
      cues: [{ id: 'cue-01', startSec: 6.0, endSec: 12.0, devanagari: 'श्री राधा वल्लभ लाल की जय\nवृन्दावन नित्य निकुंज रस' }],
      overrides: {},
      rawRelPath: '',
    });
    $('raw-master-controls').classList.add('hidden');
    syncUI();
    refreshPoster();
    if (state.mode !== 'poster') refreshCinema();
    setStatus('Ready — drop any photo to begin.');
    return;
  }
  const res = await fetch(`/api/track/${encodeURIComponent(slug)}`);
  const d = await res.json();
  Object.assign(state.project, {
    slug: d.slug,
    titleDevanagari: d.titleDevanagari,
    artist: d.artist,
    raga: d.raga,
    line1: d.line1,
    line2: d.line2,
    sub: d.sub,
    badge: d.badge,
    heroImage: d.heroImage,
    textSide: d.textSide,
    textTone: d.textTone,
    mood: d.mood,
    audioPath: d.audioPath,
    audioDurationSec: d.audioDurationSec,
    scenes: d.scenes,
    cues: d.cues,
    seo: d.seo,
    overrides: {},
    rawRelPath: '',
  });
  if (d.slug.includes('ghazal') || d.slug.includes('ghalib') || d.slug.includes('khusrau') || d.slug.includes('mir') || d.slug.includes('zafar')) state.project.style = 'mehfil-shama';
  else if (d.slug.includes('bhijat') || d.slug.includes('shyama-ju-ke') || d.slug.includes('muztar') || d.slug.includes('nain-bhari')) state.project.style = 'malhar-megh';
  else if (d.textTone === 'dark') state.project.style = 'braj-pothi';
  else state.project.style = 'nikunj-shringar';

  $('raw-master-controls').classList.add('hidden');
  state.currentTime = 0;
  syncUI();
  await refreshPoster();
  if (state.mode !== 'poster') await refreshCinema();
  setStatus(`Loaded ${d.line1} ${d.line2}`.trim());
}

async function init() {
  state.bootstrap = await (await fetch('/api/bootstrap')).json();

  const catSel = $('catalog-select');
  for (const t of state.bootstrap.tracks || []) {
    const opt = document.createElement('option');
    opt.value = t.slug;
    opt.textContent = `#${t.num} · ${t.line1} ${t.line2}`.trim();
    catSel.appendChild(opt);
  }

  const styleGrid = $('style-grid');
  for (const st of state.bootstrap.styles) {
    const btn = document.createElement('button');
    btn.className = 'style-chip';
    btn.dataset.style = st.id;
    btn.textContent = st.hindi;
    btn.title = st.name;
    btn.addEventListener('click', () => {
      state.project.style = st.id;
      state.project.textTone = st.tone === 'light' ? 'dark' : 'light';
      document.querySelectorAll('.style-chip').forEach((x) => x.classList.toggle('active', x.dataset.style === st.id));
      schedulePoster();
    });
    styleGrid.appendChild(btn);
  }

  const fillSelect = (el, items, autoOpt = false) => {
    el.innerHTML = autoOpt ? '<option value="">Default</option>' : '';
    for (const it of items) {
      const o = document.createElement('option');
      o.value = it.id ?? it.text;
      o.textContent = it.label ?? it.name ?? it.text;
      el.appendChild(o);
    }
  };
  fillSelect($('ov-font-l1'), state.bootstrap.fonts, true);
  fillSelect($('ov-font-l2'), state.bootstrap.fonts, true);
  fillSelect($('cs-font'), state.bootstrap.fonts, false);
  fillSelect($('c-mood'), state.bootstrap.moods, false);
  fillSelect($('p-invocation'), state.bootstrap.invocations.map((x) => ({ id: x.text, label: x.label })), false);

  setupSlidingTrack($('mode-tabs'), switchMode);
  heroSideCtrl = setupSlidingTrack($('hero-side-track'), (val) => { state.project.masterSettings.heroSide = val; remasterPlate(); });
  posterAlignCtrl = setupSlidingTrack($('poster-align-track'), (val) => { state.project.overrides.textAlign = val; schedulePoster(); });
  capSideCtrl = setupSlidingTrack($('cap-side-track'), (val) => { state.project.captionStyle.side = val; scheduleCinema(); });

  new ResizeObserver(fitStageFrames).observe($('stage-viewport'));
  fitStageFrames();

  const vp = $('stage-viewport');
  vp.addEventListener('dragover', (e) => { e.preventDefault(); vp.classList.add('drag-over'); });
  vp.addEventListener('dragleave', () => vp.classList.remove('drag-over'));
  vp.addEventListener('drop', (e) => {
    e.preventDefault();
    vp.classList.remove('drag-over');
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    if (f.type.startsWith('image/')) handleImageUpload(f);
    else if (f.type.startsWith('audio/')) handleAudioUpload(f);
    else if (f.name.endsWith('.srt')) f.text().then(importSrt);
  });

  $('btn-upload-img').addEventListener('click', () => $('file-image-input').click());
  $('file-image-input').addEventListener('change', (e) => { if (e.target.files?.[0]) handleImageUpload(e.target.files[0]); e.target.value = ''; });
  $('btn-upload-audio').addEventListener('click', () => $('file-audio-input').click());
  $('file-audio-input').addEventListener('change', (e) => { if (e.target.files?.[0]) handleAudioUpload(e.target.files[0]); e.target.value = ''; });
  $('btn-import-srt').addEventListener('click', () => $('file-srt-input').click());
  $('file-srt-input').addEventListener('change', (e) => { const f = e.target.files?.[0]; if (f) f.text().then(importSrt); e.target.value = ''; });

  $('btn-theme-toggle').addEventListener('click', () => document.documentElement.classList.toggle('dark'));
  catSel.addEventListener('change', () => loadTrack(catSel.value));
  $('plate-search').addEventListener('input', (e) => renderPlates(e.target.value));

  $('input-grad-hex').addEventListener('change', (e) => { state.project.masterSettings.gradHex = e.target.value; renderSwatches(); remasterPlate(); });
  $('select-master-mode').addEventListener('change', (e) => { state.project.masterSettings.mode = e.target.value; remasterPlate(); });
  $('range-grad-alpha').addEventListener('input', (e) => { state.project.masterSettings.gradAlpha = Number(e.target.value) / 100; $('val-grad-alpha').textContent = `${e.target.value}%`; });
  $('range-feather').addEventListener('input', (e) => { state.project.masterSettings.featherRatio = Number(e.target.value) / 100; $('val-feather').textContent = `${e.target.value}%`; });
  $('range-focal-y').addEventListener('input', (e) => { state.project.masterSettings.focalY = Number(e.target.value) / 100; $('val-focal-y').textContent = `${e.target.value}%`; });
  $('range-crop-bot').addEventListener('input', (e) => { state.project.masterSettings.cropBottomPct = Number(e.target.value) / 100; $('val-crop-bot').textContent = `${e.target.value}%`; });
  $('btn-remaster-now').addEventListener('click', remasterPlate);

  const bindText = (id, key) => $(id).addEventListener('input', (e) => { state.project[key] = e.target.value; schedulePoster(); });
  bindText('p-line1', 'line1');
  bindText('p-line2', 'line2');
  bindText('p-sub', 'sub');
  bindText('p-brand-text', 'brandText');
  $('p-invocation').addEventListener('change', (e) => { state.project.invocation = e.target.value; schedulePoster(); });
  $('p-show-brand').addEventListener('change', (e) => { state.project.showBrand = e.target.checked; schedulePoster(); });
  $('p-show-inv').addEventListener('change', (e) => { state.project.showInvocation = e.target.checked; schedulePoster(); });

  $('ov-font-l1').addEventListener('change', (e) => { state.project.overrides.fontL1 = e.target.value || undefined; schedulePoster(); });
  $('ov-font-l2').addEventListener('change', (e) => { state.project.overrides.fontL2 = e.target.value || undefined; schedulePoster(); });
  $('ov-size-l1').addEventListener('input', (e) => { state.project.overrides.sizeL1 = Number(e.target.value); $('val-size-l1').textContent = `${e.target.value}px`; schedulePoster(); });
  $('ov-size-l2').addEventListener('input', (e) => { state.project.overrides.sizeL2 = Number(e.target.value); $('val-size-l2').textContent = `${e.target.value}px`; schedulePoster(); });
  $('ov-off-x').addEventListener('input', (e) => { state.project.overrides.offsetX = Number(e.target.value); $('val-off-x').textContent = `${e.target.value}px`; schedulePoster(); });
  $('ov-off-y').addEventListener('input', (e) => { state.project.overrides.offsetY = Number(e.target.value); $('val-off-y').textContent = `${e.target.value}px`; schedulePoster(); });
  $('ov-veil-op').addEventListener('input', (e) => { state.project.overrides.veilOpacity = Number(e.target.value) / 100; $('val-veil-op').textContent = `${e.target.value}%`; schedulePoster(); });
  $('ov-l1-color').addEventListener('input', (e) => { state.project.overrides.l1Color = e.target.value; schedulePoster(); });
  $('ov-l2-color').addEventListener('input', (e) => { state.project.overrides.l2GradStart = '#FFFDF2'; state.project.overrides.l2GradMid = e.target.value; state.project.overrides.l2GradEnd = e.target.value; schedulePoster(); });
  $('btn-reset-poster-ov').addEventListener('click', () => { state.project.overrides = {}; syncUI(); schedulePoster(); });

  $('c-mood').addEventListener('change', (e) => { state.project.mood = e.target.value; scheduleCinema(); });
  $('c-intro').addEventListener('change', (e) => { state.project.includeIntro = e.target.checked; scheduleCinema(); });
  $('c-outro').addEventListener('change', (e) => { state.project.includeOutro = e.target.checked; scheduleCinema(); });
  $('c-title-card').addEventListener('change', (e) => { state.project.showOpeningTitleCard = e.target.checked; scheduleCinema(); });
  $('c-kenburns').addEventListener('change', (e) => { state.project.kenBurns = e.target.checked; scheduleCinema(); });
  $('btn-add-current-scene').addEventListener('click', () => {
    state.project.scenes.push({ src: state.project.heroImage, textSide: state.project.textSide, textTone: state.project.textTone });
    renderScenes();
    scheduleCinema();
  });

  $('cs-font').addEventListener('change', (e) => { state.project.captionStyle.fontFamily = e.target.value; scheduleCinema(); });
  $('cs-size').addEventListener('input', (e) => { state.project.captionStyle.fontSizePx = Number(e.target.value); $('val-cs-size').textContent = `${e.target.value}px`; scheduleCinema(); });
  $('cs-width').addEventListener('input', (e) => { state.project.captionStyle.maxWidthPx = Number(e.target.value); $('val-cs-width').textContent = `${e.target.value}px`; scheduleCinema(); });
  $('cs-x').addEventListener('input', (e) => { state.project.captionStyle.insetX = Number(e.target.value); $('val-cs-x').textContent = `${e.target.value}px`; scheduleCinema(); });
  $('cs-y').addEventListener('input', (e) => { state.project.captionStyle.offsetY = Number(e.target.value); $('val-cs-y').textContent = `${e.target.value}px`; scheduleCinema(); });
  $('cs-scrim').addEventListener('input', (e) => { state.project.captionStyle.scrimOpacity = Number(e.target.value) / 100; $('val-cs-scrim').textContent = `${e.target.value}%`; scheduleCinema(); });
  $('cs-sweep').addEventListener('change', (e) => { state.project.captionStyle.singAlongSweep = e.target.checked; scheduleCinema(); });
  $('cs-prevnext').addEventListener('change', (e) => { state.project.captionStyle.showPrevNext = e.target.checked; scheduleCinema(); });
  $('cs-accentbar').addEventListener('change', (e) => { state.project.captionStyle.showAccentBar = e.target.checked; scheduleCinema(); });
  $('cs-flourish').addEventListener('change', (e) => { state.project.captionStyle.showFlourish = e.target.checked; scheduleCinema(); });

  const scrub = $('m3-scrubber');
  const scrubAt = (cx) => {
    const r = scrub.getBoundingClientRect();
    seekCinema(Math.max(0, Math.min(1, (cx - r.left) / Math.max(1, r.width))) * (state.totalDuration || 100), true);
  };
  let drag = false;
  scrub.addEventListener('pointerdown', (e) => { drag = true; scrub.setPointerCapture(e.pointerId); scrubAt(e.clientX); });
  scrub.addEventListener('pointermove', (e) => { if (drag) scrubAt(e.clientX); });
  scrub.addEventListener('pointerup', () => { drag = false; });

  $('btn-play-pause').addEventListener('click', togglePlayback);
  document.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', () => {
    const c = state.project.cues[0];
    seekCinema(c ? c.startSec + (c.endSec - c.startSec) * 0.5 : 14, true);
  }));

  // One-click Auto Compose
  const autoCompose = async () => {
    const p = state.project;
    const res = await fetch('/api/auto-compose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: `${p.line1} ${p.line2}`.trim() || p.titleDevanagari, artist: p.artist, raga: p.raga, lyrics: $('input-canonical-lyrics').value }),
    });
    const d = await res.json();
    p.line1 = d.line1; p.line2 = d.line2; p.sub = d.sub; p.invocation = d.invocation; p.mantra = d.mantra; p.style = d.style; p.mood = d.mood; p.seo = { ...p.seo, ...d.seo };
    syncUI();
    await refreshPoster();
    if (state.mode !== 'poster') await refreshCinema();
    return d;
  };
  $('btn-auto-magic').addEventListener('click', () => withSpinner($('btn-auto-magic'), 'Auto...', async () => { await autoCompose(); setStatus('Auto-filled title, style, mood & SEO.'); }));
  $('btn-copy-seo').addEventListener('click', () => withSpinner($('btn-copy-seo'), 'Copying...', async () => {
    const seo = state.project.seo?.title ? state.project.seo : (await autoCompose()).seo;
    const block = `TITLE:\n${seo.title}\n\nHASHTAGS:\n${seo.hashtags}\n\nTAGS:\n${seo.tags}`;
    await navigator.clipboard?.writeText(block).catch(() => {});
    setStatus('Copied YouTube SEO (title, tags & hashtags).');
  }));

  // Poster Export
  const exportPoster = async (format, btn) => withSpinner(btn, 'Saving...', async () => {
    const p = state.project;
    const res = await fetch('/api/poster/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        format, slug: p.slug, style: p.style, textSide: p.textSide, textTone: p.textTone, heroImage: p.heroImage,
        thumbnailLine1: p.line1, thumbnailLine2: p.line2, thumbnailSubline: p.sub, thumbnailBadge: p.badge,
        invocation: p.invocation, mantra: p.mantra, brandText: p.brandText, showBrand: p.showBrand, showInvocation: p.showInvocation, overrides: p.overrides,
      }),
    });
    const d = await res.json();
    if (!res.ok) throw new Error(d.error || 'Export failed');
    const a = document.createElement('a'); a.href = '/' + d.relPath; a.download = d.fileName; a.click();
    setStatus(`Saved ${d.fileName} (${d.kb} KB).`);
  }).catch((e) => setStatus(`Error: ${e.message}`));
  $('btn-export-jpg').addEventListener('click', () => exportPoster('jpeg', $('btn-export-jpg')));
  $('btn-export-png').addEventListener('click', () => exportPoster('png', $('btn-export-png')));

  // SRT & Whisper
  async function importSrt(txt) {
    const { cues } = await (await fetch('/api/srt/parse', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ srtText: txt }) })).json();
    state.project.cues = cues || [];
    renderCues();
    scheduleCinema();
    setStatus(`Imported ${state.project.cues.length} cues.`);
  }
  $('btn-export-srt').addEventListener('click', async () => {
    const { srtText } = await (await fetch('/api/srt/serialize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cues: state.project.cues }) })).json();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([srtText], { type: 'text/plain;charset=utf-8' }));
    a.download = `${state.project.slug || 'vaani'}.srt`;
    a.click();
    setStatus(`Exported ${state.project.cues.length} cues to .SRT.`);
  });
  const nudge = (d) => {
    state.project.cues.forEach((c) => { c.startSec = Math.max(0, Number((c.startSec + d).toFixed(2))); c.endSec = Math.max(c.startSec + 0.5, Number((c.endSec + d).toFixed(2))); });
    renderCues(); scheduleCinema();
  };
  $('btn-nudge-minus').addEventListener('click', () => nudge(-0.2));
  $('btn-nudge-plus').addEventListener('click', () => nudge(0.2));
  $('btn-add-cue').addEventListener('click', () => {
    const last = state.project.cues.length ? state.project.cues[state.project.cues.length - 1].endSec : 6;
    state.project.cues.push({ id: `cue-${Date.now()}`, startSec: Number((last + 0.4).toFixed(2)), endSec: Number((last + 6.4).toFixed(2)), devanagari: 'नई पंक्ति' });
    renderCues(); scheduleCinema();
  });
  $('btn-even-cues').addEventListener('click', () => {
    const lines = $('input-canonical-lyrics').value.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return setStatus('Paste lyrics first.');
    const start = state.project.includeIntro !== false ? 7 : 2;
    const end = Math.max(start + lines.length * 4, (state.project.audioDurationSec || 120) + 1);
    const slot = (end - start) / lines.length;
    state.project.cues = lines.map((l, i) => ({ id: `cue-${i + 1}`, startSec: Number((start + i * slot).toFixed(2)), endSec: Number((start + (i + 1) * slot - 0.35).toFixed(2)), devanagari: l }));
    renderCues(); scheduleCinema();
    setStatus(`Spaced ${lines.length} lines evenly.`);
  });
  $('btn-whisper-align').addEventListener('click', () => withSpinner($('btn-whisper-align'), 'Syncing...', async () => {
    if (!state.project.audioPath) throw new Error('Upload an audio file first.');
    setStatus('Syncing vocals with Whisper Metal...', 12);
    const res = await fetch('/api/align-whisper', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audioPath: state.project.audioPath, canonicalLyrics: $('input-canonical-lyrics').value }) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Sync failed');
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const parts = buf.split('\n\n');
      buf = parts.pop() || '';
      for (const chunk of parts) {
        const ev = (chunk.match(/^event:\s*(.+)$/m) || [])[1];
        const ds = (chunk.match(/^data:\s*(.+)$/m) || [])[1];
        if (!ds) continue;
        const p = JSON.parse(ds);
        if (ev === 'progress') setStatus(p.message, p.pct);
        else if (ev === 'done') { state.project.cues = p.cues || []; renderCues(); await refreshCinema(); setStatus(`Synced ${state.project.cues.length} vocal cues.`, null); }
        else if (ev === 'error') throw new Error(p.message);
      }
    }
  }).catch((e) => setStatus(`Error: ${e.message}`, null)));

  // Render MP4 + SRT
  $('btn-render-mp4').addEventListener('click', () => withSpinner($('btn-render-mp4'), 'Rendering...', async () => {
    setStatus('Rendering 1080p MP4 + SRT...', 5);
    const { jobId, error } = await (await fetch('/api/video/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state.project) })).json();
    if (error || !jobId) throw new Error(error || 'Could not start render');
    await new Promise((resolve, reject) => {
      const es = new EventSource(`/api/video/job/${encodeURIComponent(jobId)}`);
      es.addEventListener('progress', (ev) => { const d = JSON.parse(ev.data); setStatus(d.message, d.pct); });
      es.addEventListener('done', (ev) => {
        const d = JSON.parse(ev.data); es.close();
        $('link-download-mp4').href = '/' + d.mp4RelPath; $('link-download-mp4').classList.remove('hidden');
        $('link-download-srt-file').href = '/' + d.srtRelPath; $('link-download-srt-file').classList.remove('hidden');
        setStatus(`Done — ${d.mb} MB MP4 + .SRT ready.`, null); resolve();
      });
      es.addEventListener('error', (ev) => { es.close(); reject(new Error(ev.data ? JSON.parse(ev.data).message : 'Render error')); });
    });
  }).catch((e) => setStatus(`Error: ${e.message}`, null)));

  renderPlates();
  const def = (state.bootstrap.tracks || []).find((t) => t.slug === 'zihaal-e-miskeen-khusrau-ghazal')?.slug || state.bootstrap.tracks?.[0]?.slug;
  if (def) { catSel.value = def; await loadTrack(def); }
  else { syncUI(); await refreshPoster(); }
}

init().catch((e) => setStatus(`Startup error: ${e.message}`));
