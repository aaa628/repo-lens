"use client";

import { useEffect, useRef } from "react";

/**
 * Dot-matrix particle terrain on a 2D canvas: a jittered grid of points over a heightmap
 * (gaussian peaks + ridged noise), projected in perspective and drawn as tiny squares.
 *
 * - `hero`: the mountain breathes, eases toward the cursor, and the cursor is a lens that
 *   magnifies and brightens the dots under it with a live readout.
 * - `scan`: used while an analysis runs; a bright depth slice sweeps across the terrain.
 *
 * Heights and brightness buckets are computed once per size; a frame is only projection and
 * one `fill()` per brightness bucket. Pauses off-screen / in hidden tabs; draws a single static
 * frame under prefers-reduced-motion.
 */

type Mode = "hero" | "scan";

const BUCKETS = 12;
const X_SPAN = 3.4; // world x ∈ [-X_SPAN, X_SPAN]
const Z_NEAR = 0;
const Z_FAR = 6;
const Z_CENTER = 3.1;
const CAM_DIST = 2.3;
const CAM_Y = 1.15;

/* ---------- deterministic noise ---------- */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x: number, y: number, seed: number) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x: number, y: number, seed: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function ridged(x: number, y: number, seed: number) {
  let sum = 0;
  let amp = 0.55;
  let f = 1;
  for (let o = 0; o < 5; o++) {
    const n = 1 - Math.abs(valueNoise(x * f, y * f, seed + o * 17) * 2 - 1);
    sum += n * n * amp;
    f *= 2.05;
    amp *= 0.5;
  }
  return sum;
}

/* ---------- terrain model ---------- */

type Model = {
  n: number;
  x: Float32Array;
  z: Float32Array;
  h: Float32Array;
  /** sin and cos of each point's breathing phase, so a frame needs no per-point Math.sin */
  sinP: Float32Array;
  cosP: Float32Array;
  /** point indices grouped by brightness bucket */
  buckets: Uint32Array[];
  bucketAlpha: number[];
  dust: Float32Array; // [x, y, alpha] in 0..1 canvas space
  peak: { x: number; z: number; h: number };
};

function buildModel(cols: number, rows: number, seed: number): Model {
  const rand = mulberry32(seed);
  const gridN = cols * rows;
  // Extra points scattered around the summits so the massif reads as a dense, bright mass.
  const extraN = Math.round(gridN * 0.75);
  const n = gridN + extraN;
  const x = new Float32Array(n);
  const z = new Float32Array(n);
  const h = new Float32Array(n);
  const sinP = new Float32Array(n);
  const cosP = new Float32Array(n);
  const bright = new Float32Array(n);

  // Main summit, a shoulder, two foothills, and a broad massif under everything.
  const peaks = [
    { x: 0.1, z: 3.4, s: 0.62, a: 3.1 },
    { x: 0.8, z: 3.1, s: 0.5, a: 1.7 },
    { x: -0.6, z: 3.7, s: 0.55, a: 1.5 },
    { x: -1.7, z: 2.7, s: 0.65, a: 0.8 },
    { x: 1.8, z: 2.9, s: 0.6, a: 0.7 },
    { x: 0.1, z: 3.3, s: 1.6, a: 1.3 },
  ];
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());

  let maxH = 0;
  let peak = { x: 0, z: 0, h: 0 };
  for (let i = 0; i < n; i++) {
    let px: number;
    let pz: number;
    if (i < gridN) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      px = -X_SPAN + ((c + rand()) / cols) * X_SPAN * 2;
      pz = Z_NEAR + ((r + rand()) / rows) * (Z_FAR - Z_NEAR);
    } else {
      const p = peaks[Math.floor(rand() * rand() * peaks.length)]; // biased toward the main summit
      px = Math.max(-X_SPAN, Math.min(X_SPAN, p.x + gauss() * p.s * 1.1));
      pz = Math.max(Z_NEAR, Math.min(Z_FAR, p.z + gauss() * p.s * 1.1));
    }
    let base = 0;
    for (const p of peaks) {
      const dx = px - p.x;
      const dz = pz - p.z;
      base += p.a * Math.exp(-(dx * dx + dz * dz) / (2 * p.s * p.s));
    }
    const env = Math.min(1, base / 1.2);
    const rough = ridged(px * 1.5 + 11, pz * 1.5 + 5, seed);
    const ground = valueNoise(px * 3.1, pz * 3.1, seed + 99) * 0.14;
    const height = base * (0.42 + 1.15 * rough * env) + ground + rough * 0.2;
    x[i] = px;
    z[i] = pz;
    h[i] = height;
    sinP[i] = Math.sin(px * 1.25 + pz * 0.8);
    cosP[i] = Math.cos(px * 1.25 + pz * 0.8);
    if (height > maxH) {
      maxH = height;
      peak = { x: px, z: pz, h: height };
    }
  }

  // Brightness: high ground and ridges are white, valleys stay grey; far rows fade.
  for (let k = 0; k < n; k++) {
    const hn = h[k] / maxH;
    const depthFade = 1 - ((z[k] - Z_NEAR) / (Z_FAR - Z_NEAR)) * 0.45;
    bright[k] = Math.min(1, (0.22 + 0.95 * Math.pow(hn, 0.6)) * depthFade * (0.7 + rand() * 0.6));
  }

  const lists: number[][] = Array.from({ length: BUCKETS }, () => []);
  for (let k = 0; k < n; k++) lists[Math.min(BUCKETS - 1, Math.floor(bright[k] * BUCKETS))].push(k);
  const buckets = lists.map((l) => Uint32Array.from(l));
  const bucketAlpha = lists.map((_, b) => 0.14 + 0.86 * ((b + 0.5) / BUCKETS) ** 1.1);

  const dustN = 260;
  const dust = new Float32Array(dustN * 3);
  for (let d = 0; d < dustN; d++) {
    dust[d * 3] = rand();
    dust[d * 3 + 1] = rand() * 0.75;
    dust[d * 3 + 2] = 0.05 + rand() * rand() * 0.45;
  }

  // Normalise so the summit is always the same height on screen whatever the noise did.
  const norm = 3.7 / maxH;
  for (let k = 0; k < n; k++) h[k] *= norm;
  peak.h *= norm;

  return { n, x, z, h, sinP, cosP, buckets, bucketAlpha, dust, peak };
}

function cssVar(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

export default function Terrain({
  mode = "hero",
  seed = 7,
  focusX = 0.5,
  className = "",
}: {
  mode?: Mode;
  seed?: number;
  /** Horizontal vanishing point as a fraction of width (desktop only; phones always centre). */
  focusX?: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mono = cssVar("--font-geist-mono", "ui-monospace, monospace");
    let model: Model | null = null;
    let W = 0;
    let H = 0;
    let dpr = 1;
    let raf = 0;
    let visible = true;
    const start = performance.now();

    // Pointer state in CSS px relative to the canvas; eased values follow targets.
    const ptr = { x: -1, y: -1, inside: false };
    const ease = { rot: 0, tilt: 0, lens: 0 };

    let image: ImageData | null = null;
    let pixels = new Uint32Array(0);
    let px = new Float32Array(0);
    let py = new Float32Array(0);

    function resize() {
      const rect = canvas!.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, Math.round(rect.width * dpr));
      H = Math.max(1, Math.round(rect.height * dpr));
      canvas!.width = W;
      canvas!.height = H;
      image = ctx!.createImageData(W, H);
      pixels = new Uint32Array(image.data.buffer);
      const cssW = rect.width;
      const cols = Math.round(Math.min(220, Math.max(80, cssW / 6.5)));
      const rows = Math.round(cols * 0.62);
      model = buildModel(cols, rows, seed);
      px = new Float32Array(model.n);
      py = new Float32Array(model.n);
      if (reduced) draw(performance.now());
    }

    function draw(now: number) {
      const m = model;
      if (!m) return;
      const t = (now - start) / 1000;
      const grow = reduced ? 1 : 1 - Math.pow(1 - Math.min(1, t / 2.2), 3);

      // Ease camera toward pointer.
      const wide = W / dpr > 900;
      const tRot = ptr.inside && !reduced ? (ptr.x / (W / dpr) - 0.5) * 0.38 : Math.sin(t * 0.12) * 0.06;
      const tTilt = ptr.inside && !reduced ? (ptr.y / (H / dpr) - 0.5) * 0.06 : 0;
      ease.rot += (tRot - ease.rot) * 0.05;
      ease.tilt += (tTilt - ease.tilt) * 0.05;
      ease.lens += ((ptr.inside && mode === "hero" && !reduced ? 1 : 0) - ease.lens) * 0.12;

      const F = Math.min(H * 0.78, W * 0.62);
      const cx = W * (wide ? focusX : 0.5);
      const horizon = H * (0.6 + ease.tilt);
      const cos = Math.cos(ease.rot);
      const sin = Math.sin(ease.rot);
      const breathe = reduced ? 0 : 0.045;

      // Project every point. sin(t·0.7 + phase) expanded so the per-point work is two multiplies.
      const sinT = Math.sin(t * 0.7);
      const cosT = Math.cos(t * 0.7);
      for (let k = 0; k < m.n; k++) {
        const x = m.x[k];
        const dz = m.z[k] - Z_CENTER;
        const xr = x * cos - dz * sin;
        const zr = x * sin + dz * cos + Z_CENTER;
        const depth = zr + CAM_DIST;
        const hh = m.h[k] * grow * (1 + breathe * (sinT * m.cosP[k] + cosT * m.sinP[k]));
        px[k] = cx + (xr * F) / depth;
        py[k] = horizon - ((hh - CAM_Y) * F) / depth;
      }

      // Dots are written straight into a pixel buffer and blitted once: tens of thousands of tiny
      // canvas rects per frame cost far more in rasterization than this loop does in JS.
      pixels.fill(0);
      const plot = (x: number, y: number, size: number, alpha: number) => {
        const a = (alpha * 255) | 0;
        if (a <= 0) return;
        const x0 = Math.max(0, Math.floor(x));
        const y0 = Math.max(0, Math.floor(y));
        const x1 = Math.min(W, Math.max(x0 + 1, Math.round(x + size)));
        const y1 = Math.min(H, Math.max(y0 + 1, Math.round(y + size)));
        const white = ((a << 24) | 0xffffff) >>> 0;
        for (let yy = y0; yy < y1; yy++) {
          for (let i = yy * W + x0, end = yy * W + x1; i < end; i++) {
            if (pixels[i] >>> 24 < a) pixels[i] = white; // overlapping dots keep the brighter one
          }
        }
      };

      // Sky dust drifts slowly left.
      const ds = Math.max(1, dpr);
      for (let d = 0; d < m.dust.length; d += 3) {
        const dx = (((m.dust[d] - t * 0.004 * (1 + m.dust[d + 2])) % 1) + 1) % 1;
        plot(dx * W, m.dust[d + 1] * H, ds, m.dust[d + 2] * grow);
      }

      const lensR = 110 * dpr;
      const lx = ptr.x * dpr;
      const ly = ptr.y * dpr;
      const lensOn = ease.lens > 0.02;
      // Scan plane sweeps far → near, lighting one depth slice: a moving contour across the massif.
      const scanZ = mode === "scan" ? Z_FAR - ((t * 0.32) % 1.25) * (Z_FAR - Z_NEAR) : 99;
      const baseSize = Math.max(1, 1.05 * dpr);
      let nearest = -1;
      let nearestD = Infinity;

      for (let b = 0; b < BUCKETS; b++) {
        const list = m.buckets[b];
        const alpha = m.bucketAlpha[b] * (mode === "scan" ? 0.55 : 1) * Math.min(1, grow * 1.4);
        for (let j = 0; j < list.length; j++) {
          const k = list[j];
          const sx = px[k];
          const sy = py[k];
          if (sx < -4 || sx > W + 4 || sy < -4 || sy > H + 4) continue;
          if (lensOn) {
            const ddx = sx - lx;
            const ddy = sy - ly;
            if (ddx * ddx + ddy * ddy < lensR * lensR) continue; // drawn in the lens pass
          }
          const onScan = mode === "scan" && Math.abs(m.z[k] - scanZ) < 0.05;
          if (onScan) {
            plot(sx, sy, baseSize * 1.5, 0.95); // the band under the sweep is drawn white-hot
            continue;
          }
          const depth = m.z[k] + CAM_DIST;
          plot(sx, sy, Math.max(dpr * 0.9, baseSize * Math.min(1.6, 3.3 / depth)), alpha);
        }
      }
      ctx!.putImageData(image!, 0, 0);
      ctx!.fillStyle = "#fff";

      // Lens: magnify (push dots outward) and brighten everything under the cursor.
      if (lensOn) {
        for (let b = 0; b < BUCKETS; b++) {
          const list = m.buckets[b];
          ctx!.globalAlpha = Math.min(1, m.bucketAlpha[b] * 1.7) * ease.lens;
          ctx!.beginPath();
          for (let j = 0; j < list.length; j++) {
            const k = list[j];
            const ddx = px[k] - lx;
            const ddy = py[k] - ly;
            const d2 = ddx * ddx + ddy * ddy;
            if (d2 >= lensR * lensR) continue;
            const d = Math.sqrt(d2);
            const f = 1 - d / lensR;
            const mag = 1 + 0.3 * f * ease.lens;
            const s = baseSize * (1 + 0.7 * f);
            ctx!.rect(lx + ddx * mag - s / 2, ly + ddy * mag - s / 2, s, s);
            if (d < nearestD) {
              nearestD = d;
              nearest = k;
            }
          }
          ctx!.fill();
        }

        // Reticle + readout.
        ctx!.globalAlpha = 0.7 * ease.lens;
        ctx!.strokeStyle = "#fff";
        ctx!.lineWidth = dpr;
        ctx!.beginPath();
        ctx!.arc(lx, ly, lensR, 0, Math.PI * 2);
        ctx!.stroke();
        const tick = 7 * dpr;
        ctx!.beginPath();
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          ctx!.moveTo(lx + ax * (lensR - tick), ly + ay * (lensR - tick));
          ctx!.lineTo(lx + ax * (lensR + tick), ly + ay * (lensR + tick));
        }
        ctx!.stroke();
        if (nearest >= 0) {
          ctx!.globalAlpha = 0.9 * ease.lens;
          ctx!.font = `${10 * dpr}px ${mono}`;
          ctx!.fillStyle = "#fff";
          const tx = lx + lensR * 0.74;
          const ty = ly - lensR * 0.74;
          ctx!.fillRect(tx, ty, 18 * dpr, dpr);
          const lines = [
            `X ${m.x[nearest] >= 0 ? "+" : ""}${m.x[nearest].toFixed(3)}`,
            `Z ${m.z[nearest].toFixed(3)}`,
            `ELEV ${(m.h[nearest] * 1000).toFixed(0).padStart(4, "0")}`,
          ];
          lines.forEach((s, li) => ctx!.fillText(s, tx + 24 * dpr, ty + 4 * dpr + li * 13 * dpr));
        }
      }

      // Summit marker: leader line + label, like a survey annotation.
      if (mode === "hero" && grow > 0.95) {
        const dz = m.peak.z - Z_CENTER;
        const xr = m.peak.x * cos - dz * sin;
        const zr = m.peak.x * sin + dz * cos + Z_CENTER;
        const depth = zr + CAM_DIST;
        const sx = cx + (xr * F) / depth;
        const sy = horizon - ((m.peak.h - CAM_Y) * F) / depth;
        ctx!.globalAlpha = 0.65 * (grow - 0.95) * 20;
        ctx!.strokeStyle = "#fff";
        ctx!.lineWidth = dpr;
        ctx!.beginPath();
        ctx!.moveTo(sx, sy - 6 * dpr);
        ctx!.lineTo(sx, sy - 38 * dpr);
        ctx!.lineTo(sx + 26 * dpr, sy - 38 * dpr);
        ctx!.stroke();
        ctx!.fillStyle = "#fff";
        ctx!.font = `${10 * dpr}px ${mono}`;
        ctx!.fillText(`SUMMIT ${(m.peak.h * 1000).toFixed(0)}`, sx + 30 * dpr, sy - 34 * dpr);
        ctx!.fillRect(sx - 2 * dpr, sy - 2 * dpr, 4 * dpr, 4 * dpr);
      }

      ctx!.globalAlpha = 1;
    }

    // The motion is slow (breathing, drifting dust), so 30 fps looks the same and halves the work.
    let last = 0;
    function loop(now: number) {
      if (now - last >= 32) {
        last = now;
        draw(now);
      }
      if (visible && !document.hidden) raf = requestAnimationFrame(loop);
      else raf = 0;
    }
    function kick() {
      if (!reduced && !raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
    }

    const ro = new ResizeObserver(() => resize());
    ro.observe(canvas);
    resize();

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      kick();
    });
    io.observe(canvas);

    // Listen on window so DOM content layered above the canvas doesn't block the lens.
    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ptr.x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
      ptr.inside = e.pointerType === "mouse" && ptr.x >= 0 && ptr.y >= 0 && ptr.x <= r.width && ptr.y <= r.height;
    };
    const onLeave = () => (ptr.inside = false);
    const onVis = () => kick();
    if (!reduced) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      document.addEventListener("visibilitychange", onVis);
      kick();
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [mode, seed, focusX]);

  return <canvas ref={ref} aria-hidden className={`pointer-events-none block h-full w-full ${className}`} />;
}
