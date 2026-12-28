#!/usr/bin/env python3
"""Vaani Shorts Automation Studio — Standalone Local GUI (zero npm, zero Vrindopnisad site merge).

Runs at http://127.0.0.1:4321 and drives the ENTIRE Shorts automation suite live:
  - Produce tab: search/filter all 114 Hindi-titled tracks, choose style/bucket/caption mode,
    render Shorts with live progress log & instant inline <video> preview.
  - Locks tab: inspect, freeze, unlock, or bump versions of every pipeline segment (reads/writes locks.json live!).
  - Library tab: preview all rendered MP4s in scratch/shorts/auto/, inspect beat telemetry, upload via Data API v3.
  - Geeta tab: inspect all 10 documented styles & EQ curves from presets.json + check Oracle 24/7 stream status.

Usage:
  python3 scripts/youtube-shorts/studio_gui.py
  python3 scripts/youtube-shorts/studio_gui.py --port 4321 --no-browser
"""
from __future__ import annotations

import argparse
import json
import mimetypes
import os
import subprocess
import sys
import threading
import time
import urllib.parse
import webbrowser
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
LOCKS_FILE = HERE / "locks.json"
CATALOG_FILE = HERE / "shorts-catalog.json"
PRESETS_FILE = HERE / "presets.json"
POOL_FILE = HERE / "curated_portrait_pool.json"
OUT_DIR = ROOT / "scratch" / "shorts" / "auto"
SRT_DIR = ROOT / "scratch" / "production-videos"

JOBS_LOCK = threading.Lock()
JOBS: dict[str, dict] = {}


def load_json(p: Path, default):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return default


def find_matching_srt(track_id: str) -> str:
    if not SRT_DIR.exists():
        return ""
    clean = track_id.lower()
    # Strip wave prefix like w7-01-
    parts = [x for x in clean.split("-") if len(x) >= 4 and not x.startswith("w")]
    best, best_score = "", 0
    for f in SRT_DIR.glob("*.srt"):
        fn = f.name.lower()
        score = sum(1 for tok in parts if tok in fn)
        if score >= 2 and score > best_score:
            best, best_score = str(f), score
    return best


def start_job(kind: str, label: str, cmds: list[list[str]]) -> str:
    jid = f"job-{int(time.time()*1000)}"
    with JOBS_LOCK:
        JOBS[jid] = {"id": jid, "kind": kind, "label": label, "status": "running", "log": [], "startedAt": datetime.now().strftime("%H:%M:%S")}

    def worker():
        try:
            for cmd in cmds:
                with JOBS_LOCK:
                    JOBS[jid]["log"].append("$ " + " ".join(Path(x).name if "/" in x and len(x) > 36 else x for x in cmd))
                proc = subprocess.Popen(cmd, cwd=str(ROOT), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1)
                assert proc.stdout is not None
                for line in proc.stdout:
                    line = line.rstrip()
                    if line:
                        with JOBS_LOCK:
                            JOBS[jid]["log"].append(line)
                            JOBS[jid]["log"] = JOBS[jid]["log"][-140:]
                rc = proc.wait()
                if rc != 0:
                    with JOBS_LOCK:
                        JOBS[jid]["status"] = "failed"
                        JOBS[jid]["log"].append(f"[ERROR] Exit code {rc}")
                    return
            with JOBS_LOCK:
                JOBS[jid]["status"] = "done"
                JOBS[jid]["log"].append("[OK] Completed cleanly.")
        except Exception as e:
            with JOBS_LOCK:
                JOBS[jid]["status"] = "failed"
                JOBS[jid]["log"].append(f"[EXCEPTION] {e}")

    threading.Thread(target=worker, daemon=True).start()
    return jid


HTML = r"""<!doctype html>
<html lang="hi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Vaani Shorts Automation Studio</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Laila:wght@500;600;700&display=swap" rel="stylesheet">
<style>
  :root {
    --bg: #FAF6EE;
    --surface: #FFFDF9;
    --ink: #1C140D;
    --muted: #6E5D4E;
    --line: rgba(28, 20, 13, 0.10);
    --gold: #FEF08A;
    --gold-ink: #1C140D;
    --accent: #A16207;
    --ok: #14532D;
    --ok-bg: #DCFCE7;
    --warn: #7C2D12;
    --warn-bg: #FFEDD5;
    --ease: cubic-bezier(0.22, 1, 0.36, 1);
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    background: var(--bg); color: var(--ink);
    font-family: 'Laila', -apple-system, BlinkMacSystemFont, sans-serif;
    line-height: 1.45; min-height: 100vh; padding-bottom: 56px;
  }
  .shell { max-width: 1180px; margin: 0 auto; padding: 20px 18px; }
  header {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px;
    padding-bottom: 18px; border-bottom: 1px solid var(--line); margin-bottom: 20px;
  }
  .brand h1 { font-size: 22px; font-weight: 700; letter-spacing: -0.01em; }
  .brand p { font-size: 13px; color: var(--muted); }
  .pill-nav {
    position: relative; display: inline-flex; padding: 5px; gap: 4px;
    background: var(--surface); border: 1px solid var(--line); border-radius: 999px;
  }
  .pill-track {
    position: absolute; top: 5px; bottom: 5px; left: 5px; width: 90px;
    background: var(--gold); border-radius: 999px;
    transition: transform 300ms var(--ease), width 300ms var(--ease);
    z-index: 0; pointer-events: none;
  }
  .tab-btn {
    position: relative; z-index: 1; border: 0; background: transparent; cursor: pointer;
    font: inherit; font-size: 13.5px; font-weight: 600; color: var(--muted);
    padding: 8px 18px; border-radius: 999px; white-space: nowrap;
    transition: color 200ms var(--ease);
  }
  .tab-btn.active { color: var(--gold-ink); }
  .card {
    background: var(--surface); border: 1px solid var(--line);
    border-radius: 24px; padding: 20px;
  }
  .grid-2 { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 18px; align-items: start; }
  .grid-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(310px, 1fr)); gap: 14px; }
  @media (max-width: 860px) { .grid-2 { grid-template-columns: 1fr; } }
  .search-row { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
  input, select, textarea {
    font: inherit; font-size: 14px; color: var(--ink);
    background: var(--bg); border: 1px solid var(--line);
    border-radius: 999px; padding: 9px 16px; outline: none;
  }
  textarea { border-radius: 16px; width: 100%; resize: vertical; }
  input:focus, select:focus { border-color: rgba(28, 20, 13, 0.35); }
  .track-list { max-height: 510px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding-right: 4px; }
  .track-item {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 12px 16px; border-radius: 16px; border: 1px solid var(--line);
    background: var(--bg); cursor: pointer; text-align: left; font: inherit;
    transition: background 180ms var(--ease), border-color 180ms var(--ease);
  }
  .track-item.sel { background: var(--gold); border-color: rgba(28,20,13,0.18); }
  .track-title { font-size: 14.5px; font-weight: 700; color: var(--ink); }
  .track-meta { font-size: 12px; color: var(--muted); }
  .chip {
    display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 600;
    padding: 4px 11px; border-radius: 999px; background: var(--surface); border: 1px solid var(--line);
    white-space: nowrap;
  }
  .chip.locked { background: var(--ok-bg); color: var(--ok); border-color: rgba(20,83,45,0.2); }
  .chip.open { background: var(--warn-bg); color: var(--warn); border-color: rgba(124,45,18,0.18); }
  .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 12px 0; }
  .field label { display: block; font-size: 11.5px; font-weight: 600; color: var(--muted); margin-bottom: 4px; padding-left: 8px; }
  .field input, .field select { width: 100%; }
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    border: 0; border-radius: 999px; padding: 11px 22px; font: inherit; font-size: 14px; font-weight: 700;
    cursor: pointer; background: var(--ink); color: var(--surface);
    transition: opacity 150ms var(--ease), transform 120ms var(--ease);
  }
  .btn:active { transform: scale(0.97); }
  .btn[disabled] { opacity: 0.6; cursor: not-allowed; }
  .btn.ghost { background: var(--bg); color: var(--ink); border: 1px solid var(--line); }
  .btn.sm { padding: 7px 14px; font-size: 12.5px; }
  .spin {
    width: 14px; height: 14px; border: 2px solid currentColor; border-top-color: transparent;
    border-radius: 999px; animation: rot 0.7s linear infinite; display: inline-block;
  }
  @keyframes rot { to { transform: rotate(360deg); } }
  .logbox {
    margin-top: 12px; background: #1C140D; color: #F5E9D3; font-family: ui-monospace, SFMono-Regular, monospace;
    font-size: 11.5px; line-height: 1.5; border-radius: 16px; padding: 12px 14px;
    max-height: 220px; overflow-y: auto; white-space: pre-wrap; word-break: break-word;
  }
  .vid-card {
    background: var(--bg); border: 1px solid var(--line); border-radius: 20px; padding: 12px;
    display: flex; flex-direction: column; gap: 10px;
  }
  .vid-card video { width: 100%; border-radius: 12px; background: #000; max-height: 360px; }
  .hidden { display: none !important; }
  .status-line { font-size: 12.5px; color: var(--muted); }
  .lock-card {
    background: var(--bg); border: 1px solid var(--line); border-radius: 20px; padding: 16px;
    display: flex; flex-direction: column; gap: 10px; justify-content: space-between;
  }
</style>
</head>
<body>
<div class="shell">
  <header>
    <div class="brand">
      <h1>वृन्दोपनिषद् वाणी · Shorts Studio</h1>
      <p id="summaryLine">Loading catalog & locked versions...</p>
    </div>
    <nav class="pill-nav" role="tablist" id="tabNav">
      <div class="pill-track" id="tabTrack"></div>
      <button class="tab-btn active" role="tab" data-tab="produce">Produce</button>
      <button class="tab-btn" role="tab" data-tab="locks">Locks</button>
      <button class="tab-btn" role="tab" data-tab="library">Library</button>
      <button class="tab-btn" role="tab" data-tab="geeta">Geeta</button>
    </nav>
  </header>

  <section id="tab-produce" class="grid-2">
    <div class="card">
      <div class="search-row">
        <input id="q" type="search" placeholder="Search 114 tracks (Hindi / English)..." style="flex:1;min-width:180px" />
        <select id="fBucket">
          <option value="">All Deities</option>
          <option value="radha_krishna">radha_krishna</option>
          <option value="bal_krishna">bal_krishna</option>
          <option value="temple_vrindavan">temple_vrindavan</option>
          <option value="shiva">shiva</option>
        </select>
        <select id="fStyle">
          <option value="">All Styles</option>
          <option value="gold-heritage">gold-heritage</option>
          <option value="story-bw">story-bw</option>
        </select>
      </div>
      <div class="track-list" id="trackList"></div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
        <h2 style="font-size:17px" id="selTitle">Select a track</h2>
        <span class="chip locked" id="srtChip">No SRT</span>
      </div>
      <p class="status-line" id="selSub"></p>
      <div class="form-grid">
        <div class="field" style="grid-column:span 2"><label>Hindi Opener Title</label><input id="inHookTop" /></div>
        <div class="field" style="grid-column:span 2"><label>Subtitle / Poet Credit</label><input id="inHookSub" /></div>
        <div class="field"><label>Style</label><select id="inStyle"><option value="gold-heritage">gold-heritage</option><option value="story-bw">story-bw</option></select></div>
        <div class="field"><label>Deity Bucket</label><select id="inBucket"><option value="radha_krishna">radha_krishna</option><option value="bal_krishna">bal_krishna</option><option value="temple_vrindavan">temple_vrindavan</option><option value="shiva">shiva</option></select></div>
        <div class="field"><label>Hook Start (s)</label><input id="inStart" type="number" step="0.5" value="32" /></div>
        <div class="field"><label>Duration (s)</label><input id="inDur" type="number" step="1" min="10" max="90" value="24" /></div>
        <div class="field" style="grid-column:span 2"><label>Caption Mode (isotropic blur, zero bounce)</label>
          <select id="inCapMode">
            <option value="none">No captions (clean visual Short)</option>
            <option value="lyric">lyric — LOCKED pill (uses matching SRT)</option>
            <option value="phrase">phrase — NO BG balanced text</option>
            <option value="word">word — NO BG hero chant</option>
          </select>
        </div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <button class="btn" id="btnRender">Render Short</button>
        <span class="status-line" id="jobStatus"></span>
      </div>
      <div class="logbox hidden" id="jobLog"></div>
    </div>
  </section>

  <section id="tab-locks" class="card hidden">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
      <div>
        <h2 style="font-size:18px">Frozen / Locked Pipeline Segments</h2>
        <p class="status-line">Reads & writes <code>scripts/youtube-shorts/locks.json</code> live — synced whenever you freeze a version here or in chat.</p>
      </div>
      <button class="btn ghost sm" id="btnRefreshLocks">Refresh</button>
    </div>
    <div class="grid-cards" id="locksGrid"></div>
  </section>

  <section id="tab-library" class="card hidden">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
      <div>
        <h2 style="font-size:18px">Rendered Shorts Library</h2>
        <p class="status-line">Preview finished 1080×1920 MP4s from <code>scratch/shorts/auto/</code></p>
      </div>
      <button class="btn ghost sm" id="btnRefreshLib">Refresh</button>
    </div>
    <div class="grid-cards" id="libGrid"></div>
  </section>

  <section id="tab-geeta" class="card hidden">
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px">
      <div>
        <h2 style="font-size:18px">Reference Geeta — 10 Presets & Oracle 24/7 Status</h2>
        <p class="status-line">Channel lock: <code>UCSIwFMnCtIpZQC7u-gwOj5A</code> (Vaani)</p>
      </div>
      <button class="btn ghost sm" id="btnCheckOracle">Check Oracle Live</button>
    </div>
    <div id="oracleStatus" class="logbox hidden" style="margin-bottom:14px"></div>
    <div class="grid-cards" id="geetaGrid"></div>
  </section>
</div>

<script>
let state = { tracks: [], selected: null, locks: { segments: {} }, presets: {}, activeJob: null, pollTimer: null };

function moveIndicator(btn) {
  const track = document.getElementById('tabTrack');
  if (!btn || !track) return;
  track.style.width = btn.offsetWidth + 'px';
  track.style.transform = `translate3d(${btn.offsetLeft - 5}px, 0, 0)`;
}

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    moveIndicator(btn);
    const id = btn.dataset.tab;
    ['produce', 'locks', 'library', 'geeta'].forEach((t) => {
      document.getElementById('tab-' + t).classList.toggle('hidden', t !== id);
    });
    if (id === 'library') loadLibrary();
    if (id === 'locks') loadLocks();
    if (id === 'geeta') loadGeeta();
  });
});

window.addEventListener('resize', () => moveIndicator(document.querySelector('.tab-btn.active')));

async function withBusy(btn, busyLabel, fn) {
  const orig = btn.innerHTML;
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.innerHTML = `<span class="spin"></span><span>${busyLabel}</span>`;
  try { await fn(); } finally {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.innerHTML = orig;
  }
}

function renderTracks() {
  const q = document.getElementById('q').value.trim().toLowerCase();
  const b = document.getElementById('fBucket').value;
  const s = document.getElementById('fStyle').value;
  const box = document.getElementById('trackList');
  const filtered = state.tracks.filter((t) => {
    if (b && t.bucket !== b) return false;
    if (s && t.style !== s) return false;
    if (q && !(t.id + ' ' + t.title + ' ' + t.hookTop + ' ' + t.hookSub).toLowerCase().includes(q)) return false;
    return true;
  });
  box.innerHTML = filtered.map((t) => `
    <button class="track-item ${state.selected && state.selected.id === t.id ? 'sel' : ''}" data-id="${t.id}">
      <div style="min-width:0">
        <div class="track-title">${t.hookTop}</div>
        <div class="track-meta">${t.hookSub} · ${t.bpm} BPM · hook ${t.hookStart}s</div>
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0">
        <span class="chip">${t.style === 'gold-heritage' ? 'gold' : 'bw'}</span>
        ${t.hasSrt ? '<span class="chip locked">SRT</span>' : ''}
      </div>
    </button>
  `).join('') || '<p class="status-line">No matching tracks.</p>';

  box.querySelectorAll('.track-item').forEach((el) => {
    el.onclick = () => selectTrack(state.tracks.find((x) => x.id === el.dataset.id));
  });
}

function selectTrack(t) {
  if (!t) return;
  state.selected = t;
  document.getElementById('selTitle').textContent = t.hookTop;
  document.getElementById('selSub').textContent = `${t.id} · ${t.audio}`;
  document.getElementById('inHookTop').value = t.hookTop;
  document.getElementById('inHookSub').value = t.hookSub;
  document.getElementById('inStyle').value = t.style;
  document.getElementById('inBucket').value = t.bucket;
  document.getElementById('inStart').value = t.hookStart;
  document.getElementById('inDur').value = t.clipDuration;
  const chip = document.getElementById('srtChip');
  chip.textContent = t.hasSrt ? 'Synced SRT Ready' : 'No SRT';
  chip.className = 'chip ' + (t.hasSrt ? 'locked' : 'open');
  document.getElementById('inCapMode').value = t.hasSrt ? 'lyric' : 'none';
  renderTracks();
}

async function pollJob(jid) {
  clearTimeout(state.pollTimer);
  const res = await fetch('/api/job?id=' + encodeURIComponent(jid));
  const j = await res.json();
  const logEl = document.getElementById('jobLog');
  logEl.classList.remove('hidden');
  logEl.textContent = (j.log || []).join('\n');
  logEl.scrollTop = logEl.scrollHeight;
  document.getElementById('jobStatus').textContent = `${j.label} — ${j.status}`;
  if (j.status === 'running') {
    state.pollTimer = setTimeout(() => pollJob(jid), 1500);
  } else if (j.status === 'done') {
    loadLibrary();
  }
}

document.getElementById('btnRender').addEventListener('click', function () {
  if (!state.selected) return;
  withBusy(this, 'Starting...', async () => {
    const payload = {
      id: state.selected.id,
      audio: state.selected.audio,
      hookTop: document.getElementById('inHookTop').value,
      hookSub: document.getElementById('inHookSub').value,
      style: document.getElementById('inStyle').value,
      bucket: document.getElementById('inBucket').value,
      start: Number(document.getElementById('inStart').value),
      duration: Number(document.getElementById('inDur').value),
      captionMode: document.getElementById('inCapMode').value,
      srtPath: state.selected.srtPath || '',
    };
    const res = await fetch('/api/render', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json();
    if (data.jobId) pollJob(data.jobId);
  });
});

async function loadLocks() {
  const res = await fetch('/api/locks');
  state.locks = await res.json();
  const segs = state.locks.segments || {};
  const lockedCount = Object.values(segs).filter((x) => x.locked).length;
  document.getElementById('summaryLine').textContent = `${state.tracks.length} tracks · ${lockedCount}/${Object.keys(segs).length} segments locked · Vaani UCSIwFMnCtIpZQC7u-gwOj5A`;
  const grid = document.getElementById('locksGrid');
  grid.innerHTML = Object.entries(segs).map(([key, v]) => `
    <div class="lock-card">
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
          <strong style="font-size:14.5px">${v.label}</strong>
          <span class="chip ${v.locked ? 'locked' : 'open'}">${v.locked ? 'LOCKED' : 'OPEN'} ${v.version}</span>
        </div>
        <p class="status-line">${v.spec}</p>
      </div>
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn sm ${v.locked ? 'ghost' : ''}" data-lock="${key}" data-next="${!v.locked}">${v.locked ? 'Unlock' : 'Freeze / Lock'}</button>
        <button class="btn ghost sm" data-bump="${key}">Bump Version</button>
      </div>
    </div>
  `).join('');
  grid.querySelectorAll('[data-lock]').forEach((btn) => {
    btn.onclick = () => withBusy(btn, 'Saving...', async () => {
      await fetch('/api/locks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: btn.dataset.lock, locked: btn.dataset.next === 'true' }) });
      await loadLocks();
    });
  });
  grid.querySelectorAll('[data-bump]').forEach((btn) => {
    btn.onclick = () => withBusy(btn, 'Bumping...', async () => {
      await fetch('/api/locks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: btn.dataset.bump, bump: true }) });
      await loadLocks();
    });
  });
}

async function loadLibrary() {
  const res = await fetch('/api/library');
  const data = await res.json();
  const grid = document.getElementById('libGrid');
  grid.innerHTML = (data.videos || []).map((v) => `
    <div class="vid-card">
      <video controls preload="metadata" src="/media/${encodeURIComponent(v.name)}"></video>
      <div style="font-size:13.5px;font-weight:700;word-break:break-word">${v.name}</div>
      <div class="status-line">${v.sizeMb} MB ${v.bpm ? `· ${v.bpm} BPM · ${v.shots} shots` : ''}</div>
    </div>
  `).join('') || '<p class="status-line">No rendered MP4s yet.</p>';
}

async function loadGeeta() {
  const res = await fetch('/api/presets');
  const data = await res.json();
  const grid = document.getElementById('geetaGrid');
  grid.innerHTML = Object.entries(data.variations || {}).map(([id, v]) => `
    <div class="lock-card">
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:6px">
          <strong style="font-size:14.5px">#${v.id} · ${id}</strong>
          <span class="chip">${v.eqProfile}</span>
        </div>
        <p class="status-line">${v.useFor}</p>
        <p class="status-line" style="margin-top:4px">Source: ${v.source} · cuts: ${v.cuts}</p>
      </div>
    </div>
  `).join('');
}

document.getElementById('btnRefreshLocks').onclick = function () { withBusy(this, 'Refreshing', loadLocks); };
document.getElementById('btnRefreshLib').onclick = function () { withBusy(this, 'Refreshing', loadLibrary); };
document.getElementById('btnCheckOracle').onclick = function () {
  withBusy(this, 'Checking...', async () => {
    const res = await fetch('/api/oracle-status');
    const data = await res.json();
    const box = document.getElementById('oracleStatus');
    box.classList.remove('hidden');
    box.textContent = data.output || data.error || 'No response';
  });
};

['q', 'fBucket', 'fStyle'].forEach((id) => document.getElementById(id).addEventListener('input', renderTracks));

async function init() {
  const res = await fetch('/api/catalog');
  const data = await res.json();
  state.tracks = data.tracks || [];
  await loadLocks();
  if (state.tracks.length) selectTrack(state.tracks.find((t) => t.id.includes('w7-01')) || state.tracks[0]);
  requestAnimationFrame(() => moveIndicator(document.querySelector('.tab-btn.active')));
}
init();
</script>
</body>
</html>
"""


class StudioHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        return  # quiet console

    def send_json(self, obj, code=200):
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        p = parsed.path
        qs = urllib.parse.parse_qs(parsed.query)

        if p == "/":
            raw = HTML.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return

        if p == "/api/catalog":
            cat = load_json(CATALOG_FILE, {"tracks": []})
            for t in cat.get("tracks", []):
                srt = find_matching_srt(t["id"])
                t["hasSrt"] = bool(srt)
                t["srtPath"] = srt
            self.send_json(cat)
            return

        if p == "/api/locks":
            self.send_json(load_json(LOCKS_FILE, {"segments": {}}))
            return

        if p == "/api/presets":
            self.send_json(load_json(PRESETS_FILE, {"variations": {}}))
            return

        if p == "/api/library":
            OUT_DIR.mkdir(parents=True, exist_ok=True)
            vids = []
            for f in sorted(OUT_DIR.glob("*.mp4"), key=lambda x: x.stat().st_mtime, reverse=True):
                beats_f = f.with_suffix(".beats.json")
                bpm, shots = None, None
                if beats_f.exists():
                    bd = load_json(beats_f, {})
                    bpm = bd.get("detectedBPM")
                    shots = len(bd.get("shots", []))
                vids.append({"name": f.name, "sizeMb": round(f.stat().st_size / (1024 * 1024), 1), "bpm": bpm, "shots": shots})
            self.send_json({"videos": vids})
            return

        if p == "/api/job":
            jid = (qs.get("id") or [""])[0]
            with JOBS_LOCK:
                self.send_json(JOBS.get(jid, {"status": "missing", "log": []}))
            return

        if p == "/api/oracle-status":
            key = Path.home() / ".ssh" / "oci-vaani.key"
            if not key.exists():
                self.send_json({"error": "SSH key not found at ~/.ssh/oci-vaani.key"})
                return
            try:
                out = subprocess.check_output(
                    ["ssh", "-i", str(key), "-o", "BatchMode=yes", "-o", "ConnectTimeout=5",
                     "ubuntu@129.203.20.231",
                     "for s in vaani-live vaani-vertical vaani-posters; do printf '%-16s %s\\n' \"$s:\" \"$(systemctl is-active $s.service)\"; done; free -h | head -n 2"],
                    text=True, stderr=subprocess.STDOUT, timeout=10,
                )
                self.send_json({"output": out.strip()})
            except Exception as e:
                self.send_json({"error": str(e)})
            return

        if p.startswith("/media/"):
            fname = urllib.parse.unquote(p[len("/media/") :])
            if "/" in fname or ".." in fname:
                self.send_response(403); self.end_headers(); return
            fp = OUT_DIR / fname
            if not fp.exists():
                self.send_response(404); self.end_headers(); return
            sz = fp.stat().st_size
            rng = self.headers.get("Range")
            if rng and rng.startswith("bytes="):
                a, b = rng[6:].split("-", 1)
                start = int(a) if a else 0
                end = int(b) if b else sz - 1
                end = min(end, sz - 1)
                self.send_response(206)
                self.send_header("Content-Type", mimetypes.guess_type(str(fp))[0] or "video/mp4")
                self.send_header("Content-Range", f"bytes {start}-{end}/{sz}")
                self.send_header("Content-Length", str(end - start + 1))
                self.send_header("Accept-Ranges", "bytes")
                self.end_headers()
                with fp.open("rb") as fh:
                    fh.seek(start)
                    self.wfile.write(fh.read(end - start + 1))
            else:
                self.send_response(200)
                self.send_header("Content-Type", mimetypes.guess_type(str(fp))[0] or "video/mp4")
                self.send_header("Content-Length", str(sz))
                self.send_header("Accept-Ranges", "bytes")
                self.end_headers()
                with fp.open("rb") as fh:
                    self.wfile.write(fh.read())
            return

        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        ln = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(ln).decode("utf-8") or "{}")

        if parsed.path == "/api/locks":
            data = load_json(LOCKS_FILE, {"segments": {}})
            key = body.get("key")
            seg = data.get("segments", {}).get(key)
            if not seg:
                self.send_json({"error": "unknown segment"}, 404); return
            if "locked" in body:
                seg["locked"] = bool(body["locked"])
            if body.get("bump"):
                m = seg.get("version", "v1.0").lstrip("v").split(".")
                maj, mn = int(m[0]), int(m[1]) if len(m) > 1 else 0
                seg["version"] = f"v{maj}.{mn + 1}"
            if "spec" in body and isinstance(body["spec"], str):
                seg["spec"] = body["spec"]
            data["updatedAt"] = datetime.now().isoformat(timespec="seconds")
            LOCKS_FILE.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            self.send_json(data)
            return

        if parsed.path == "/api/render":
            OUT_DIR.mkdir(parents=True, exist_ok=True)
            tid = body["id"]
            base_mp4 = OUT_DIR / f"{tid}.mp4"
            cmds = [[
                sys.executable, str(HERE / "make_montage_short.py"),
                "--pool", str(POOL_FILE),
                "--bucket", body.get("bucket", "radha_krishna"),
                "--audio", str(ROOT / body["audio"]),
                "--start", str(body.get("start", 20)),
                "--duration", str(body.get("duration", 24)),
                "--style", body.get("style", "gold-heritage"),
                "--hook-top", body.get("hookTop", "श्री राधे"),
                "--hook-sub", body.get("hookSub", ""),
                "--hw",
                "--output", str(base_mp4),
            ]]
            cap_mode = body.get("captionMode", "none")
            srt_path = body.get("srtPath", "")
            if cap_mode != "none" and srt_path and Path(srt_path).exists():
                cap_mp4 = OUT_DIR / f"{tid}-{cap_mode}.mp4"
                vibe = "tandav" if body.get("bucket") == "shiva" else ("serene" if body.get("style") == "story-bw" else "ecstatic")
                cmds.append([
                    sys.executable, str(HERE / "add_animated_captions.py"),
                    "--input", str(base_mp4),
                    "--srt", srt_path,
                    "--clip-start", str(body.get("start", 20)),
                    "--mode", cap_mode,
                    "--vibe", vibe,
                    "--hw",
                    "--output", str(cap_mp4),
                ])
            jid = start_job("render", tid, cmds)
            self.send_json({"jobId": jid})
            return

        self.send_json({"error": "not found"}, 404)


def main() -> int:
    ap = argparse.ArgumentParser(description="Vaani Shorts Automation Studio GUI")
    ap.add_argument("--port", type=int, default=4321)
    ap.add_argument("--no-browser", action="store_true")
    args = ap.parse_args()

    srv = ThreadingHTTPServer(("127.0.0.1", args.port), StudioHandler)
    url = f"http://127.0.0.1:{args.port}"
    print(f"[studio-gui] Vaani Shorts Studio LIVE at {url} (Ctrl+C to stop)")
    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n[studio-gui] Stopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
