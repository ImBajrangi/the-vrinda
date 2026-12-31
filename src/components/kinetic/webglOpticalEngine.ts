/**
 * True 2-Pass WebGL1 Curved-Ribbon & Luminous Side-Edge Glass Refraction Engine
 * Direct mathematical 1:1 port of adamperlis.com's engine.B48XLon6.js — ZERO Three.js bloat.
 *
 * Pass 1 (Offscreen FBO):
 *   4 repeating copies of an infinite ribbon of 24x1 subdivided curved 3D card meshes.
 *   Each card curves away from center with perspective warp:
 *     uTurn  = -sign(ne) * pow(|ne|, 1.4) * (turnDeg * PI / 180)
 *     z      = px * sin(uTurn), k = focal / (focal - z)
 *     pos    = (px * cos(uTurn) * k, py * k)
 *   Center boost (smoothstep 0.30) + velocity shrink (1 - 0.08 * Ve).
 *   Rounded box SDF alpha clipping (sdRoundBox) + exact image cover crop.
 *
 * Pass 2 (Fullscreen Quad -> Screen):
 *   Samples the Pass 1 FBO through the giant elliptical discLens shader:
 *     sizeX = (w/h)/2 * 1.02, sizeY = 1.4, rimStart = 0.62,
 *     rimTangential = 0.18, rimInward = 0.12, dispersion = 16, samples = 8.
 *   Luminous content-masked cyan glass rim & aura (`uBlueRing = 5.0`, `uGlow = 4.2`,
 *   `uRingOnContent = 1.0`, `uShimmer = 1.0`, `uBlueColor = #009dff`):
 *     Empty background stays 100% pure & spotless; cards entering/leaving the left and
 *     right edges warp in fluid glass waves and glow with shimmering cyan + RGB dispersion!
 */

export interface OpticalCarouselItem {
  src: string;
  objectPos?: string;
}

export interface OpticalCarouselConfig {
  aspect?: number;
  radius?: number;
  panelH?: number;
  maxPanelW?: number;
  gap?: number;
  centerBoost?: number;
  boostFalloff?: number;
  turn?: number;
  turnFalloff?: number;
  focal?: number;
  ease?: number;
  touchEase?: number;
  wheel?: number;
  drag?: number;
  touchDrag?: number;
  friction?: number;
  flickIdleMs?: number;
  clickSlop?: number;
  touchClickSlop?: number;
  driftMs?: number;
  dispersion?: number;
  zoom?: number;
  glow?: number;
  blueRing?: number;
  ringOnContent?: boolean;
  ringRadius?: number;
  ringWidth?: number;
  shimmer?: boolean;
  shimmerFreq?: number;
  shimmerSpeed?: number;
  shimmerDepth?: number;
  blueColor?: [number, number, number];
  rimStart?: number;
  rimTangential?: number;
  rimInward?: number;
  rimFreq1?: number;
  rimFreq2?: number;
  fitScale?: number;
  interactive?: boolean;
  clearColor?: [number, number, number];
  placeholderColor?: [number, number, number];
  autoEntry?: boolean;
  onSelect?: (index: number) => void;
  onActiveChange?: (index: number) => void;
  getBackdropRgb?: () => [number, number, number] | null;
}

export interface OpticalCarouselHandle {
  step: (dir: number) => void;
  goTo: (index: number) => void;
  /** Lock ribbon 1:1 to a continuous floating-point index (used by draggable Rotary Dial). */
  setContinuousIndex: (floatIndex: number) => void;
  playEntry: () => void;
  setClearColor: (rgb: [number, number, number], placeholder?: [number, number, number]) => void;
  destroy: () => void;
}

const CARD_VERT = `
attribute vec2 aPos;
attribute vec2 aUv;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform vec2 uSize;
uniform float uTurn;
uniform float uFocal;
varying vec2 vUv;
void main() {
  vUv = aUv;
  vec2 p = aPos * uSize;
  float z = p.x * sin(uTurn);
  float denom = max(0.25, uFocal - z);
  float k = uFocal / denom;
  vec2 warped = vec2(p.x * cos(uTurn) * k, p.y * k) + uCenter;
  vec2 clip = warped / (uRes * 0.5);
  gl_Position = vec4(clip, 0.0, 1.0);
}`;

const CARD_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uMap;
uniform float uHasMap;
uniform vec2 uSize;
uniform float uRadius;
uniform vec2 uCover;
uniform float uImageZoom;
uniform vec3 uPlaceholder;
uniform vec3 uBack;

float sdRoundBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

void main() {
  vec2 p = (vUv - 0.5) * uSize;
  float d = sdRoundBox(p, uSize * 0.5, uRadius);
  float a = clamp(0.5 - d, 0.0, 1.0);
  if (a <= 0.0) discard;
  vec2 uv = (vUv - 0.5) * uCover / uImageZoom + 0.5;
  uv = clamp(uv, 0.001, 0.999);
  vec4 t = texture2D(uMap, uv);
  vec3 c = uHasMap > 0.5 ? mix(uBack, t.rgb, t.a) : uPlaceholder;
  gl_FragColor = vec4(c, a);
}`;

const LENS_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const LENS_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uAspect;
uniform float uSizeX;
uniform float uSizeY;
uniform float uZoom;
uniform float uDispersion;
uniform float uGlow;
uniform float uBlueRing;
uniform float uRingRadius;
uniform float uRingWidth;
uniform float uRingOnContent;
uniform float uShimmer;
uniform float uShimmerFreq;
uniform float uShimmerSpeed;
uniform float uShimmerDepth;
uniform float uTime;
uniform vec3  uBlueColor;
uniform vec3  uInkRef;
uniform float uRimStart;
uniform float uRimTangential;
uniform float uRimInward;
uniform float uRimFreq1;
uniform float uRimFreq2;
uniform float uLensBloom;

void main() {
  vec2 center = vec2(0.5, 0.5);
  vec2 p = vUv - center;
  p.x *= uAspect;
  vec2 halfSize = vec2(max(0.05, uSizeX), max(0.05, uSizeY));
  float dist = length(p / halfSize);

  // Outside the optical cylinder lens, blend cleanly into the page/dial backdrop (uInkRef)
  // so raw un-curved neighbor card corners NEVER leak as sharp slivers at canvas edges!
  if (dist > 1.0) {
    gl_FragColor = vec4(uInkRef, 1.0);
    return;
  }

  float shapeND = clamp(dist, 0.0, 1.0);
  float nd = shapeND;

  // Exact engine.B48XLon6.js unscaled UV offset for authentic curved glass side pull
  vec2 offset = vUv - center;
  vec2 radialDir = normalize(offset + vec2(1e-6, 0.0));
  vec2 tangentDir = vec2(-radialDir.y, radialDir.x);
  float angle = atan(p.y, p.x);

  // Inward pull + fluid rim wave distortion on left & right sides
  float pull = uZoom * uLensBloom * 0.30 * (nd * nd);
  float rimStrength = smoothstep(uRimStart, 1.0, nd);
  float fluidWave = sin(angle * uRimFreq1) * 0.55 + sin(angle * uRimFreq2) * 0.25;
  float rScreen = (uSizeX + uSizeY) * 0.5;
  vec2 rimOff = tangentDir * fluidWave * rimStrength * rScreen * (uRimTangential * uLensBloom);
  vec2 rimPull = -radialDir * rimStrength * rScreen * (uRimInward * uLensBloom);
  vec2 baseUV = center + offset * (1.0 - pull) + rimOff + rimPull;

  // Weighted 8-tap Gaussian RGB chromatic dispersion
  float rimMask = smoothstep(0.55, 1.0, nd);
  vec2 dispDir = offset * (uDispersion * uLensBloom) * 0.004 * rimMask;
  vec3 col = vec3(0.0);
  vec3 caW = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float t = float(i) / 7.0;
    vec2 sUV = clamp(baseUV + dispDir * (t - 0.5), 0.001, 0.999);
    vec3 s = texture2D(uTex, sUV).rgb;
    vec3 w = vec3(
      exp(-pow((t - 0.00) / 0.38, 2.0)),
      exp(-pow((t - 0.50) / 0.38, 2.0)),
      exp(-pow((t - 1.00) / 0.38, 2.0))
    );
    col += s * w;
    caW += w;
  }
  col /= max(caW, vec3(0.001));

  // Delicate luminous side-edge glass ring + shimmering cyan aura strictly masked to passing content!
  float dC = shapeND * 0.5;
  float tR = clamp(uRingRadius, 0.1, 0.49);
  float rW = max(uRingWidth, 0.003);
  float ring = exp(-pow((dC - tR) / rW, 2.0));
  ring *= (uBlueRing * uLensBloom) * (uGlow / 17.0) * 1.8;
  if (uShimmer > 0.5) {
    ring *= sin(angle * uShimmerFreq + uTime * uShimmerSpeed) * uShimmerDepth + (1.0 - uShimmerDepth);
  }
  float ringAura = exp(-pow((dC - tR) / (rW * 6.0), 2.0)) * 0.28 * (uBlueRing * uLensBloom) * (uGlow / 17.0);

  vec3 off = abs(col - uInkRef);
  float ink = max(off.r, max(off.g, off.b));
  float onContent = mix(1.0, smoothstep(0.03, 0.35, ink), uRingOnContent);
  float auraStrength = (ring + ringAura) * onContent;
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  // Exact engine.js translucent additive glass glow on dark/mid pixels; subtle cyan tint on very bright pixels
  vec3 addGlow = col + uBlueColor * auraStrength;
  vec3 brightGlass = mix(col, uBlueColor * 0.95 + vec3(0.22, 0.35, 0.42), clamp(auraStrength * 0.26, 0.0, 0.42)) + uBlueColor * auraStrength * 0.45;
  col = mix(addGlow, brightGlass, smoothstep(0.62, 0.95, lum));

  float outA = smoothstep(1.0, 0.91, shapeND);
  vec3 outc = mix(uInkRef, col, outA);
  gl_FragColor = vec4(outc, 1.0);
}`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function linkProgram(gl: WebGLRenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function buildSubdividedPlane(segsX: number): { pos: Float32Array; uv: Float32Array; idx: Uint16Array } {
  const cols = segsX + 1;
  const pos = new Float32Array(cols * 2 * 2);
  const uv = new Float32Array(cols * 2 * 2);
  const idx = new Uint16Array(segsX * 6);
  for (let i = 0; i <= segsX; i++) {
    const u = i / segsX;
    const x = u - 0.5;
    const ti = i * 4;
    pos[ti] = x;
    pos[ti + 1] = 0.5;
    uv[ti] = u;
    uv[ti + 1] = 1.0;
    pos[ti + 2] = x;
    pos[ti + 3] = -0.5;
    uv[ti + 2] = u;
    uv[ti + 3] = 0.0;
  }
  for (let i = 0; i < segsX; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    const o = i * 6;
    idx[o] = a;
    idx[o + 1] = b;
    idx[o + 2] = c;
    idx[o + 3] = c;
    idx[o + 4] = b;
    idx[o + 5] = d;
  }
  return { pos, uv, idx };
}

export function createWebGLOpticalCarousel(
  container: HTMLElement,
  items: OpticalCarouselItem[],
  userCfg: OpticalCarouselConfig = {}
): OpticalCarouselHandle | null {
  if (typeof window === 'undefined' || items.length === 0) return null;

  const cfg = {
    aspect: userCfg.aspect ?? 1.05,
    radius: userCfg.radius ?? 0.21,
    panelH: userCfg.panelH ?? 0.62,
    maxPanelW: userCfg.maxPanelW ?? 0.25,
    gap: userCfg.gap ?? 0.56,
    centerBoost: userCfg.centerBoost ?? 0.3,
    boostFalloff: userCfg.boostFalloff ?? 0.6,
    turn: userCfg.turn ?? 64,
    turnFalloff: userCfg.turnFalloff ?? 1.0,
    focal: userCfg.focal ?? 2.6,
    ease: userCfg.ease ?? 0.08,
    touchEase: userCfg.touchEase ?? 0.22,
    wheel: userCfg.wheel ?? 1.0,
    drag: userCfg.drag ?? 1.4,
    touchDrag: userCfg.touchDrag ?? 1.0,
    friction: userCfg.friction ?? 0.9,
    flickIdleMs: userCfg.flickIdleMs ?? 90,
    clickSlop: userCfg.clickSlop ?? 6,
    touchClickSlop: userCfg.touchClickSlop ?? 12,
    driftMs: userCfg.driftMs ?? 3500,
    dispersion: userCfg.dispersion ?? 16,
    zoom: userCfg.zoom ?? 0.0,
    glow: userCfg.glow ?? 4.2,
    blueRing: userCfg.blueRing ?? 5.0,
    ringOnContent: userCfg.ringOnContent ?? true,
    ringRadius: userCfg.ringRadius ?? 0.49,
    ringWidth: userCfg.ringWidth ?? 0.016,
    shimmer: userCfg.shimmer ?? true,
    shimmerFreq: userCfg.shimmerFreq ?? 12.0,
    shimmerSpeed: userCfg.shimmerSpeed ?? 3.5,
    shimmerDepth: userCfg.shimmerDepth ?? 0.12,
    blueColor: userCfg.blueColor ?? ([0.0, 0.616, 1.0] as [number, number, number]), // #009dff
    rimStart: userCfg.rimStart ?? 0.62,
    rimTangential: userCfg.rimTangential ?? 0.18,
    rimInward: userCfg.rimInward ?? 0.12,
    rimFreq1: userCfg.rimFreq1 ?? 2.0,
    rimFreq2: userCfg.rimFreq2 ?? 1.0,
    fitScale: userCfg.fitScale ?? 1.02,
    interactive: userCfg.interactive ?? true,
    autoEntry: userCfg.autoEntry ?? true,
  };

  let clearColor: [number, number, number] = userCfg.clearColor ?? [1, 1, 1];
  let placeholderColor: [number, number, number] = userCfg.placeholderColor ?? [0.94, 0.94, 0.92];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const canvas = document.createElement('canvas');
  canvas.style.cssText =
    'display:block;position:relative;z-index:1;width:100%;height:100%;touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;';
  container.appendChild(canvas);

  const gl = canvas.getContext('webgl', {
    antialias: true,
    alpha: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) {
    canvas.remove();
    return null;
  }

  const cardProg = linkProgram(gl, CARD_VERT, CARD_FRAG);
  const lensProg = linkProgram(gl, LENS_VERT, LENS_FRAG);
  if (!cardProg || !lensProg) {
    canvas.remove();
    return null;
  }

  const plane = buildSubdividedPlane(24);
  const cardPosBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cardPosBuf);
  gl.bufferData(gl.ARRAY_BUFFER, plane.pos, gl.STATIC_DRAW);
  const cardUvBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, cardUvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, plane.uv, gl.STATIC_DRAW);
  const cardIdxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cardIdxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, plane.idx, gl.STATIC_DRAW);

  const cardLoc = {
    aPos: gl.getAttribLocation(cardProg, 'aPos'),
    aUv: gl.getAttribLocation(cardProg, 'aUv'),
    uRes: gl.getUniformLocation(cardProg, 'uRes'),
    uCenter: gl.getUniformLocation(cardProg, 'uCenter'),
    uSize: gl.getUniformLocation(cardProg, 'uSize'),
    uTurn: gl.getUniformLocation(cardProg, 'uTurn'),
    uFocal: gl.getUniformLocation(cardProg, 'uFocal'),
    uMap: gl.getUniformLocation(cardProg, 'uMap'),
    uHasMap: gl.getUniformLocation(cardProg, 'uHasMap'),
    uRadius: gl.getUniformLocation(cardProg, 'uRadius'),
    uCover: gl.getUniformLocation(cardProg, 'uCover'),
    uImageZoom: gl.getUniformLocation(cardProg, 'uImageZoom'),
    uPlaceholder: gl.getUniformLocation(cardProg, 'uPlaceholder'),
    uBack: gl.getUniformLocation(cardProg, 'uBack'),
  };

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const lensLoc = {
    aPos: gl.getAttribLocation(lensProg, 'aPos'),
    uTex: gl.getUniformLocation(lensProg, 'uTex'),
    uAspect: gl.getUniformLocation(lensProg, 'uAspect'),
    uSizeX: gl.getUniformLocation(lensProg, 'uSizeX'),
    uSizeY: gl.getUniformLocation(lensProg, 'uSizeY'),
    uZoom: gl.getUniformLocation(lensProg, 'uZoom'),
    uDispersion: gl.getUniformLocation(lensProg, 'uDispersion'),
    uGlow: gl.getUniformLocation(lensProg, 'uGlow'),
    uBlueRing: gl.getUniformLocation(lensProg, 'uBlueRing'),
    uRingRadius: gl.getUniformLocation(lensProg, 'uRingRadius'),
    uRingWidth: gl.getUniformLocation(lensProg, 'uRingWidth'),
    uRingOnContent: gl.getUniformLocation(lensProg, 'uRingOnContent'),
    uShimmer: gl.getUniformLocation(lensProg, 'uShimmer'),
    uShimmerFreq: gl.getUniformLocation(lensProg, 'uShimmerFreq'),
    uShimmerSpeed: gl.getUniformLocation(lensProg, 'uShimmerSpeed'),
    uShimmerDepth: gl.getUniformLocation(lensProg, 'uShimmerDepth'),
    uTime: gl.getUniformLocation(lensProg, 'uTime'),
    uBlueColor: gl.getUniformLocation(lensProg, 'uBlueColor'),
    uInkRef: gl.getUniformLocation(lensProg, 'uInkRef'),
    uRimStart: gl.getUniformLocation(lensProg, 'uRimStart'),
    uRimTangential: gl.getUniformLocation(lensProg, 'uRimTangential'),
    uRimInward: gl.getUniformLocation(lensProg, 'uRimInward'),
    uRimFreq1: gl.getUniformLocation(lensProg, 'uRimFreq1'),
    uRimFreq2: gl.getUniformLocation(lensProg, 'uRimFreq2'),
    uLensBloom: gl.getUniformLocation(lensProg, 'uLensBloom'),
  };

  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let width = Math.max(1, container.clientWidth);
  let height = Math.max(1, container.clientHeight);

  const fbo = gl.createFramebuffer();
  const fboTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, fboTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  function resizeTargets() {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const rw = Math.max(2, Math.floor(width * dpr));
    const rh = Math.max(2, Math.floor(height * dpr));
    canvas.width = rw;
    canvas.height = rh;
    gl!.bindTexture(gl!.TEXTURE_2D, fboTex);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, rw, rh, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, fbo);
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, fboTex, 0);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
  }
  resizeTargets();

  const slots: Array<{ item: number; tex: WebGLTexture | null; imageAspect: number; aspect: number }> = [];
  while (slots.length < Math.max(items.length, 6)) {
    const idx = slots.length % items.length;
    slots.push({ item: idx, tex: null, imageAspect: 1, aspect: cfg.aspect });
  }
  const slotCount = slots.length;
  const poolCount = slotCount * 4;
  const riseProgress = new Float32Array(poolCount).fill(1);
  const growProgress = new Float32Array(poolCount).fill(1);
  let lensBloom = 1;
  let entering = false;
  let entryStart = 0;
  const entryDelays = new Float32Array(poolCount);
  const entryGrowDelays = new Float32Array(poolCount);
  let entryMaxRise = 0;

  let disposed = false;
  const loadedTextures: Array<WebGLTexture | null> = items.map(() => null);
  items.forEach((it, idx) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      if (disposed || !gl) return;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      loadedTextures[idx] = t;
      const ia = img.naturalWidth / Math.max(1, img.naturalHeight);
      slots.forEach((s) => {
        if (s.item === idx) {
          s.tex = t;
          s.imageAspect = ia;
        }
      });
    };
    img.src = it.src;
  });

  const panelH = () => {
    const maxW = width < 640 ? (cfg.interactive ? Math.max(cfg.maxPanelW, 0.44) : Math.max(cfg.maxPanelW, 0.56)) : cfg.maxPanelW;
    return Math.min(cfg.panelH * height, (maxW * width) / Math.max(0.4, cfg.aspect));
  };
  const gapPx = () => {
    const effGap = cfg.interactive && width < 640 ? Math.min(cfg.gap, 0.24) : cfg.gap;
    return effGap * panelH();
  };
  const slotStep = (i: number) => slots[i].aspect * panelH() + gapPx();
  const slotCenter = (i: number) => offsets[i] + (slotStep(i) - gapPx()) / 2;

  let offsets: number[] = [];
  let totalLen = 0;
  let curPos = 0;
  let targetPos = 0;
  let prevPos = 0;
  let velShrink = 0;

  function recomputeRibbon() {
    const oldLen = totalLen;
    offsets = [];
    let acc = 0;
    for (let i = 0; i < slotCount; i++) {
      offsets.push(acc);
      acc += slotStep(i);
    }
    totalLen = acc;
    if (oldLen > 0 && oldLen !== totalLen) {
      const ratio = totalLen / oldLen;
      curPos *= ratio;
      targetPos *= ratio;
      prevPos *= ratio;
    }
  }
  recomputeRibbon();
  curPos = targetPos = prevPos = slotCenter(0);

  function nearestSlot(pos: number): number {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < slotCount; i++) {
      const k = Math.round((pos - slotCenter(i)) / totalLen);
      const d = Math.abs(slotCenter(i) + k * totalLen - pos);
      if (d < bestD) {
        bestD = d;
        best = i + k * slotCount;
      }
    }
    return best;
  }

  function posForSlot(slotIdx: number): number {
    const wrap = Math.floor(slotIdx / slotCount);
    const local = ((slotIdx % slotCount) + slotCount) % slotCount;
    return slotCenter(local) + wrap * totalLen;
  }

  interface HitRect {
    cx: number;
    cy: number;
    w: number;
    h: number;
    r: number;
    srcIndex: number;
    x: number;
  }
  let hits: HitRect[] = [];

  function findHit(px: number, py: number): HitRect | null {
    for (const h of hits) {
      const dx = Math.max(Math.abs(px - h.cx) - h.w / 2 + h.r, 0);
      const dy = Math.max(Math.abs(py - h.cy) - h.h / 2 + h.r, 0);
      if (Math.abs(px - h.cx) <= h.w / 2 && Math.abs(py - h.cy) <= h.h / 2 && dx * dx + dy * dy <= h.r * h.r) {
        return h;
      }
    }
    return null;
  }

  function centerSrcIndex(): number {
    let best = 0;
    let bestX = Infinity;
    for (const h of hits) {
      if (Math.abs(h.x) < bestX) {
        bestX = Math.abs(h.x);
        best = h.srcIndex;
      }
    }
    return best;
  }

  function triggerEntry() {
    if (reduced) {
      riseProgress.fill(1);
      growProgress.fill(1);
      lensBloom = 1;
      entering = false;
      return;
    }
    entering = true;
    entryStart = performance.now() + 60;
    lensBloom = 0;
    riseProgress.fill(0);
    growProgress.fill(0);
    const stride = panelH() * (1 + cfg.gap);
    entryMaxRise = 0;
    for (let i = 0; i < poolCount; i++) {
      const d = Math.random() * 0.045 * Math.max(slotCount - 1, 1);
      entryDelays[i] = d;
      if (d + 0.65 > entryMaxRise) entryMaxRise = d + 0.65;
      const distSlots = Math.round(Math.max(0, width / 2 - Math.abs((i % slotCount) * stride - width / 2)) / Math.max(1, stride));
      entryGrowDelays[i] = Math.max(0, distSlots) * 0.045;
    }
  }

  let dragging = false;
  let pointerId: number | null = null;
  let pointerType = 'mouse';
  let startX = 0;
  let startY = 0;
  let dragAxis: 'none' | 'x' | 'y' = 'none';
  let lastX = 0;
  let dragDist = 0;
  let dragVel = 0;
  let lastDragTime = 0;
  let wheelSnapAt = 0;
  let suppressClick = false;
  let lastInteract = performance.now();
  let lastDir = 1;
  let hoverPos: { x: number; y: number } | null = null;
  let isHovering = false;
  let activeItem = -1;
  let lastBackdropCheck = 0;
  let prevFrameTs = performance.now();

  const markInteract = (dir: number) => {
    lastInteract = performance.now();
    if (dir) lastDir = dir;
  };
  const localXY = (e: PointerEvent | MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const updateCursor = () => {
    if (!cfg.interactive) return;
    canvas.style.cursor = dragging ? 'grabbing' : isHovering ? 'pointer' : 'grab';
  };

  const onWheel = (e: WheelEvent) => {
    const mult = e.deltaMode === 1 ? 20 : 1;
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!dx) return;
    e.preventDefault();
    if (entering) return;
    targetPos += dx * mult * cfg.wheel * 1.15;
    wheelSnapAt = performance.now() + 180;
    markInteract(Math.sign(dx));
  };
  const onDown = (e: PointerEvent) => {
    suppressClick = false;
    if (entering || dragging || (e.pointerType === 'mouse' && e.button !== 0)) return;
    dragging = true;
    pointerId = e.pointerId;
    pointerType = e.pointerType || 'mouse';
    startX = lastX = e.clientX;
    startY = e.clientY;
    dragAxis = pointerType === 'mouse' ? 'x' : 'none';
    dragDist = 0;
    dragVel = 0;
    lastDragTime = performance.now();
    if (pointerType === 'mouse') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
    }
    markInteract(0);
    updateCursor();
  };
  const onMove = (e: PointerEvent) => {
    if (dragging && e.pointerId === pointerId) {
      if (dragAxis === 'none') {
        const adx = Math.abs(e.clientX - startX);
        const ady = Math.abs(e.clientY - startY);
        if (adx > 5 || ady > 5) {
          if (adx >= ady) {
            dragAxis = 'x';
            try {
              canvas.setPointerCapture(e.pointerId);
            } catch {}
          } else {
            dragAxis = 'y';
            dragging = false;
            pointerId = null;
            updateCursor();
            return;
          }
        }
      }
      if (dragAxis === 'x') {
        const now = performance.now();
        const dtFrames = Math.max(0.25, ((now - lastDragTime) / 1000) * 60);
        const k = pointerType === 'mouse' ? cfg.drag : cfg.touchDrag;
        const dx = e.clientX - lastX;
        lastX = e.clientX;
        dragDist += Math.abs(dx);
        const step = -dx * k;
        targetPos += step;
        dragVel = dragVel * 0.65 + (step / dtFrames) * 0.35;
        lastDragTime = now;
        if (dx) markInteract(-Math.sign(dx));
      }
    }
    if (e.pointerType === 'mouse') hoverPos = localXY(e);
  };
  const onUp = (e: PointerEvent) => {
    if (!dragging || (pointerId !== null && e.pointerId !== pointerId)) return;
    dragging = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {}
    pointerId = null;
    const v = performance.now() - lastDragTime > cfg.flickIdleMs ? 0 : dragVel;
    const flickThrow = v / Math.max(0.05, 1 - cfg.friction);
    targetPos = posForSlot(nearestSlot(targetPos + flickThrow));
    dragVel = 0;
    dragAxis = 'none';
    suppressClick = dragDist > (pointerType === 'mouse' ? cfg.clickSlop : cfg.touchClickSlop);
    markInteract(0);
    updateCursor();
  };
  const onLeave = () => {
    hoverPos = null;
    isHovering = false;
    updateCursor();
  };
  const onClick = (e: MouseEvent) => {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (entering) return;
    const p = localXY(e);
    const hit = findHit(p.x, p.y);
    if (hit) {
      const itemIdx = slots[hit.srcIndex].item;
      if (itemIdx === activeItem) {
        userCfg.onSelect?.(itemIdx);
      } else {
        targetPos = posForSlot(nearestSlot(targetPos + hit.x));
        markInteract(Math.sign(hit.x));
      }
    }
  };

  if (cfg.interactive) {
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', onLeave);
    canvas.addEventListener('click', onClick);
  } else {
    canvas.style.pointerEvents = 'none';
  }

  const ro =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          resizeTargets();
          recomputeRibbon();
        })
      : null;
  ro?.observe(container);

  let rafId = 0;

  if (cfg.autoEntry) {
    triggerEntry();
  }

  function renderFrame(now: number) {
    if (disposed || !gl) return;
    rafId = requestAnimationFrame(renderFrame);
    if (document.hidden) return;
    const cRect = container.getBoundingClientRect();
    if (cRect.width < 2 || cRect.height < 2) return;
    if (cRect.bottom < -280 || cRect.top > window.innerHeight + 280) return;

    if (userCfg.getBackdropRgb && now - lastBackdropCheck > 450) {
      lastBackdropCheck = now;
      const bg = userCfg.getBackdropRgb();
      if (bg) {
        clearColor = bg;
        const isDark = 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] < 0.4;
        placeholderColor = isDark
          ? [Math.min(1, bg[0] + 0.07), Math.min(1, bg[1] + 0.07), Math.min(1, bg[2] + 0.07)]
          : [0.94, 0.94, 0.92];
      }
    }

    if (entering) {
      const elapsed = (now - entryStart) / 1000;
      const growBase = entryMaxRise * 0.35;
      let done = true;
      for (let i = 0; i < poolCount; i++) {
        const rt = Math.max(0, Math.min(1, (elapsed - entryDelays[i] * 0.5) / 0.55));
        riseProgress[i] = easeOutCubic(rt);
        const gt = Math.max(0, Math.min(1, (elapsed - (growBase + entryGrowDelays[i] * 0.5)) / 0.6));
        growProgress[i] = easeOutExpo(gt);
        if (rt < 1 || gt < 1) done = false;
      }
      const bt = Math.max(0, Math.min(1, (elapsed - growBase) / 0.65));
      lensBloom = easeInOutQuad(bt);
      if (done && bt >= 1) {
        entering = false;
        lensBloom = 1;
      }
    }

    if (wheelSnapAt && now > wheelSnapAt && !dragging) {
      wheelSnapAt = 0;
      targetPos = posForSlot(nearestSlot(targetPos));
    }
    if (
      cfg.interactive &&
      !dragging &&
      !entering &&
      !reduced &&
      !isHovering &&
      cfg.driftMs > 0 &&
      now - lastInteract > cfg.driftMs
    ) {
      lastInteract = now;
      targetPos = posForSlot(nearestSlot(targetPos) + (lastDir || 1));
    }

    // Frame-rate normalized smoothing (60Hz, 90Hz, 120Hz ProMotion feel identically silky!)
    const dt = Math.min(0.05, Math.max(0.001, (now - prevFrameTs) / 1000));
    prevFrameTs = now;
    const baseEase = dragging ? (pointerType !== 'mouse' ? 0.34 : 0.26) : cfg.ease;
    const lerpAmt = 1 - Math.pow(1 - baseEase, dt * 60);
    curPos += (targetPos - curPos) * lerpAmt;

    const speedRatio = Math.min(1, Math.abs((curPos - prevPos) / Math.max(0.25, dt * 60)) / 40);
    prevPos = curPos;
    const shrinkRate = speedRatio > velShrink ? 0.25 : 0.06;
    velShrink += (speedRatio - velShrink) * (1 - Math.pow(1 - shrinkRate, dt * 60));

    // ── PASS 1: Render 3D-curved ribbon of cards to FBO ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(clearColor[0], clearColor[1], clearColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(cardProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, cardPosBuf);
    gl.enableVertexAttribArray(cardLoc.aPos);
    gl.vertexAttribPointer(cardLoc.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, cardUvBuf);
    gl.enableVertexAttribArray(cardLoc.aUv);
    gl.vertexAttribPointer(cardLoc.aUv, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cardIdxBuf);

    gl.uniform2f(cardLoc.uRes, width, height);
    gl.uniform1f(cardLoc.uImageZoom, 1.0);
    gl.uniform3f(cardLoc.uPlaceholder, placeholderColor[0], placeholderColor[1], placeholderColor[2]);
    gl.uniform3f(cardLoc.uBack, clearColor[0], clearColor[1], clearColor[2]);
    gl.uniform1i(cardLoc.uMap, 0);

    hits = [];
    const halfW = width / 2;
    const baseH = panelH();
    const cullPad = baseH * 2;
    const shrinkMul = 1 - 0.08 * velShrink;

    for (let i = 0; i < poolCount; i++) {
      const copy = Math.floor(i / slotCount);
      const srcIndex = i % slotCount;
      const slot = slots[srcIndex];
      let x = slotCenter(srcIndex) - curPos;
      x = ((x % totalLen) + totalLen) % totalLen;
      x += (copy - 2) * totalLen;
      if (x > halfW + totalLen) x -= totalLen * 4;
      if (x < -halfW - cullPad || x > halfW + cullPad) continue;

      const l = 1 - Math.min(1, Math.abs(x) / Math.max(1, halfW * cfg.boostFalloff));
      const boost = 1 + cfg.centerBoost * l * l * (3 - 2 * l);
      const scaleGrow = 0.72 + 0.28 * growProgress[i];
      const yOffset = -(1 - riseProgress[i]) * Math.min(height * 0.26, 110);
      const h = baseH * shrinkMul * boost * scaleGrow;
      const w = h * slot.aspect;

      const ne = Math.max(-1, Math.min(1, x / Math.max(1, halfW * cfg.turnFalloff)));
      const uTurn = -Math.sign(ne) * Math.pow(Math.abs(ne), 1.4) * ((cfg.turn * Math.PI) / 180);
      const uFocal = h * cfg.focal;
      const radiusPx = h * cfg.radius;

      gl.uniform2f(cardLoc.uCenter, x, yOffset);
      gl.uniform2f(cardLoc.uSize, w, h);
      gl.uniform1f(cardLoc.uTurn, uTurn);
      gl.uniform1f(cardLoc.uFocal, uFocal);
      gl.uniform1f(cardLoc.uRadius, radiusPx);

      if (slot.tex) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, slot.tex);
        gl.uniform1f(cardLoc.uHasMap, 1.0);
      } else {
        gl.uniform1f(cardLoc.uHasMap, 0.0);
      }

      if (slot.imageAspect > slot.aspect) {
        gl.uniform2f(cardLoc.uCover, slot.aspect / slot.imageAspect, 1.0);
      } else {
        gl.uniform2f(cardLoc.uCover, 1.0, slot.imageAspect / slot.aspect);
      }

      gl.drawElements(gl.TRIANGLES, plane.idx.length, gl.UNSIGNED_SHORT, 0);
      hits.push({ cx: x + halfW, cy: height / 2 - yOffset, w, h, r: radiusPx, srcIndex, x });
    }

    const centered = slots[centerSrcIndex()].item;
    if (centered !== activeItem) {
      activeItem = centered;
      userCfg.onActiveChange?.(centered);
    }
    if (hoverPos && !dragging && cfg.interactive) {
      isHovering = findHit(hoverPos.x, hoverPos.y) !== null;
      updateCursor();
    }

    // ── PASS 2: Fullscreen luminous side-edge glass refraction & chromatic dispersion ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND);
    gl.useProgram(lensProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(lensLoc.aPos);
    gl.vertexAttribPointer(lensLoc.aPos, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.uniform1i(lensLoc.uTex, 0);

    const aspect = width / Math.max(1, height);
    const isNarrow = aspect < 1.5;
    const isDial = !cfg.interactive;
    gl.uniform1f(lensLoc.uAspect, aspect);
    gl.uniform1f(lensLoc.uSizeX, (aspect / 2) * Math.max(isNarrow ? 1.06 : 1.04, cfg.fitScale));
    gl.uniform1f(lensLoc.uSizeY, isDial ? 3.2 : (isNarrow ? 2.85 : 1.85));
    gl.uniform1f(lensLoc.uZoom, cfg.zoom);
    gl.uniform1f(lensLoc.uDispersion, cfg.dispersion);
    gl.uniform1f(lensLoc.uGlow, cfg.glow);
    gl.uniform1f(lensLoc.uBlueRing, cfg.blueRing);
    gl.uniform1f(lensLoc.uRingRadius, cfg.ringRadius);
    gl.uniform1f(lensLoc.uRingWidth, cfg.ringWidth);
    gl.uniform1f(lensLoc.uRingOnContent, cfg.ringOnContent ? 1.0 : 0.0);
    gl.uniform1f(lensLoc.uShimmer, cfg.shimmer && !reduced ? 1.0 : 0.0);
    gl.uniform1f(lensLoc.uShimmerFreq, cfg.shimmerFreq);
    gl.uniform1f(lensLoc.uShimmerSpeed, cfg.shimmerSpeed);
    gl.uniform1f(lensLoc.uShimmerDepth, cfg.shimmerDepth);
    gl.uniform1f(lensLoc.uTime, reduced ? 0.0 : now * 0.001);
    gl.uniform3f(lensLoc.uBlueColor, cfg.blueColor[0], cfg.blueColor[1], cfg.blueColor[2]);
    gl.uniform3f(lensLoc.uInkRef, clearColor[0], clearColor[1], clearColor[2]);
    gl.uniform1f(lensLoc.uRimStart, (isNarrow || isDial) ? Math.max(cfg.rimStart, 0.66) : cfg.rimStart);
    gl.uniform1f(lensLoc.uRimTangential, (isNarrow || isDial) ? Math.min(cfg.rimTangential, 0.08) : cfg.rimTangential);
    gl.uniform1f(lensLoc.uRimInward, (isNarrow || isDial) ? Math.min(cfg.rimInward, 0.07) : cfg.rimInward);
    gl.uniform1f(lensLoc.uRimFreq1, cfg.rimFreq1);
    gl.uniform1f(lensLoc.uRimFreq2, cfg.rimFreq2);
    gl.uniform1f(lensLoc.uLensBloom, lensBloom);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Paint one initial frame immediately so canvas is never black before scroll/IO
  renderFrame(performance.now());
  return {
    step(dir: number) {
      if (entering) return;
      targetPos = posForSlot(nearestSlot(targetPos) + dir);
      markInteract(Math.sign(dir));
    },
    goTo(idx: number) {
      const cur = nearestSlot(targetPos);
      const curMod = ((cur % slotCount) + slotCount) % slotCount;
      let delta = (((idx - curMod) % slotCount) + slotCount) % slotCount;
      if (delta > slotCount / 2) delta -= slotCount;
      if (delta !== 0) {
        targetPos = posForSlot(cur + delta);
        markInteract(Math.sign(delta));
      }
    },
    setContinuousIndex(floatIndex: number) {
      if (slotCount <= 0 || totalLen <= 0) return;
      const stride = totalLen / slotCount;
      const pos = slotCenter(0) + floatIndex * stride;
      targetPos = pos;
      curPos = pos;
    },
    playEntry() {
      triggerEntry();
    },
    setClearColor(rgb, placeholder) {
      clearColor = rgb;
      if (placeholder) placeholderColor = placeholder;
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      if (cfg.interactive) {
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
        canvas.removeEventListener('pointerleave', onLeave);
        canvas.removeEventListener('click', onClick);
      }
      loadedTextures.forEach((t) => t && gl.deleteTexture(t));
      gl.deleteTexture(fboTex);
      gl.deleteFramebuffer(fbo);
      gl.deleteBuffer(cardPosBuf);
      gl.deleteBuffer(cardUvBuf);
      gl.deleteBuffer(cardIdxBuf);
      gl.deleteBuffer(quadBuf);
      gl.deleteProgram(cardProg);
      gl.deleteProgram(lensProg);
      canvas.remove();
    },
  };
}
