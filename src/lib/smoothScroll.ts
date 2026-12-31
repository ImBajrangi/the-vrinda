/**
 * Buttery Lenis-grade smooth wheel inertia engine (exact adamperlis.com architecture):
 * - lerp = 0.09 (frame-rate independent across 60Hz/90Hz/120Hz ProMotion displays)
 * - wheelMultiplier = 1.0 (full 1:1 trackpad & mouse wheel travel distance — zero sluggishness!)
 * - Uses `window.scrollTo({ top, behavior: 'instant' })` + Lenis-style native scroll guard
 *   (`Math.abs(window.scrollY - lastWrittenY) > 28`) so asynchronous browser `scroll` events
 *   NEVER cancel active smooth easing, while scrollbar drags, keyboard scrolling, and external
 *   programmatic `window.scrollTo()` jumps still yield instantaneously!
 */

let active = false;
let paused = false;
let easing = false;
let targetY = 0;
let currentY = 0;
let lastWrittenY = 0;
let velocity = 0;
let rafId = 0;
let prevTs = 0;

const LERP = 0.09;
const WHEEL_MULT = 1.0;

function maxScrollY(): number {
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

function hasScrollableAncestor(el: EventTarget | null, deltaY: number): boolean {
  let node = el instanceof HTMLElement ? el : null;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.hasAttribute('data-no-smooth')) return true;
    const tag = node.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    const style = window.getComputedStyle(node);
    const ovY = style.overflowY;
    if ((ovY === 'auto' || ovY === 'scroll' || ovY === 'overlay') && node.scrollHeight > node.clientHeight + 2) {
      const canUp = deltaY < 0 && node.scrollTop > 1;
      const canDown = deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1;
      if (canUp || canDown) return true;
    }
    node = node.parentElement;
  }
  return false;
}

function normalizeDeltaY(e: WheelEvent): number {
  if (e.deltaMode === 1) return e.deltaY * 24;
  if (e.deltaMode === 2) return e.deltaY * window.innerHeight * 0.85;
  return e.deltaY;
}

function onWheel(e: WheelEvent) {
  if (!active || paused) return;
  if (e.ctrlKey || e.metaKey) return;
  // Let horizontal trackpad gestures pass directly to carousels & dials
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) return;
  if (document.body.style.overflow === 'hidden') return;
  if (hasScrollableAncestor(e.target, e.deltaY)) return;

  e.preventDefault();
  const dy = normalizeDeltaY(e) * WHEEL_MULT;
  if (!easing) {
    currentY = window.scrollY;
    targetY = window.scrollY;
    lastWrittenY = window.scrollY;
    easing = true;
  }
  targetY = Math.max(0, Math.min(maxScrollY(), targetY + dy));
}

function onNativeScroll() {
  if (!active) return;
  const sy = window.scrollY;
  // While smooth-easing, browser dispatches async `scroll` events from our own scrollTo().
  // Ignore our own writes; only yield if user dragged scrollbar / pressed keys / jumped externally.
  if (easing) {
    if (Math.abs(sy - lastWrittenY) > 28) {
      easing = false;
      currentY = targetY = lastWrittenY = sy;
      velocity = 0;
    }
    return;
  }
  currentY = targetY = lastWrittenY = sy;
}

function onKeyOrBar() {
  if (!active) return;
  if (easing) {
    easing = false;
    currentY = targetY = lastWrittenY = window.scrollY;
    velocity = 0;
  }
}

function tick(now: number) {
  if (!active) return;
  rafId = requestAnimationFrame(tick);
  const dt = Math.min(0.05, Math.max(0.001, (now - prevTs) / 1000));
  prevTs = now;

  if (!easing || paused || document.hidden) {
    velocity *= Math.pow(0.84, dt * 60);
    if (Math.abs(velocity) < 0.01) velocity = 0;
    return;
  }

  const max = maxScrollY();
  if (targetY > max) targetY = max;
  if (targetY < 0) targetY = 0;

  const diff = targetY - currentY;
  if (Math.abs(diff) > 0.4) {
    const k = 1 - Math.pow(1 - LERP, dt * 60);
    const step = diff * k;
    currentY += step;
    velocity = step / (dt * 60);
    lastWrittenY = currentY;
    window.scrollTo({ top: currentY, behavior: 'instant' as ScrollBehavior });
  } else {
    currentY = targetY;
    lastWrittenY = currentY;
    window.scrollTo({ top: currentY, behavior: 'instant' as ScrollBehavior });
    easing = false;
    velocity = 0;
  }
}

export function startSmoothScroll(): () => void {
  if (typeof window === 'undefined') return () => {};
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  if (reduced || coarse || active) return () => {};

  active = true;
  paused = false;
  easing = false;
  currentY = targetY = lastWrittenY = window.scrollY;
  velocity = 0;
  prevTs = performance.now();

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('scroll', onNativeScroll, { passive: true });
  window.addEventListener('keydown', onKeyOrBar, { passive: true });
  rafId = requestAnimationFrame(tick);

  return () => {
    active = false;
    easing = false;
    cancelAnimationFrame(rafId);
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('scroll', onNativeScroll);
    window.removeEventListener('keydown', onKeyOrBar);
  };
}

export function pauseSmoothScroll(nextPaused: boolean) {
  paused = nextPaused;
  easing = false;
  if (!nextPaused && typeof window !== 'undefined') {
    currentY = targetY = lastWrittenY = window.scrollY;
  }
}

export function scrollToSmooth(y: number) {
  if (typeof window === 'undefined') return;
  const clamped = Math.max(0, Math.min(maxScrollY(), y));
  if (!active || paused) {
    window.scrollTo({ top: clamped, behavior: 'smooth' });
    return;
  }
  currentY = lastWrittenY = window.scrollY;
  targetY = clamped;
  easing = true;
}

export function getSmoothScrollVelocity(): number {
  return velocity;
}
