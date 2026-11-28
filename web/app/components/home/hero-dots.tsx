"use client";

import { useEffect, useRef } from "react";

/**
 * Grilla de puntos del hero: los puntos se encienden en lima alrededor del cursor
 * ("proyectos que reviven"). Al cargar pasa una ola suave que invita a interactuar
 * (también sirve en celular, donde no hay hover).
 *
 * - Colores desde los tokens del tema (--foreground y --accent): se actualizan al cambiar de modo.
 * - Rendimiento: canvas con DPR acotado; el loop solo corre mientras algo se mueve, se pausa
 *   fuera de pantalla y con la pestaña oculta.
 * - prefers-reduced-motion: grilla estática, sin ola ni efecto al cursor.
 */
const SPACING = 28;
const RADIUS = 150; // radio de influencia del cursor, en px
const BASE_R = 1.25;
const LIT_R = 3.6;
const EASE = 0.14;

type Rgb = [number, number, number];

function readRgb(name: string, fallback: Rgb): Rgb {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  const hex = raw.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = raw.match(/(\d+)\D+(\d+)\D+(\d+)/);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : fallback;
}

export function HeroDots({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let values = new Float32Array(0);
    // Atenuación por punto: cerca del texto los puntos casi no se encienden (evita ruido visual).
    let damp = new Float32Array(0);
    let base: Rgb = [22, 21, 15];
    let accent: Rgb = [163, 245, 43];
    let baseAlpha = 0.14;
    let pointer: { x: number; y: number } | null = null;
    let wave: { start: number } | null = reduced
      ? null
      : { start: performance.now() + 450 };
    let raf = 0;
    let visible = true;

    const readColors = () => {
      base = readRgb("--foreground", base);
      accent = readRgb("--accent", accent);
      const dark = document.documentElement.classList.contains("dark");
      baseAlpha = dark ? 0.13 : 0.14;
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(width / SPACING);
      rows = Math.ceil(height / SPACING);
      values = new Float32Array(cols * rows);
      computeDamp(rect);
      draw();
    };

    // Zonas de texto del hero (título, subtítulo, botones, cifras), con un margen alrededor.
    const computeDamp = (canvasRect: DOMRect) => {
      damp = new Float32Array(cols * rows).fill(1);
      const stack = canvas.parentElement?.querySelector(".hero-stack");
      if (!stack) return;
      const PAD = 18;
      const zones = [...stack.children].map((el) => {
        const b = el.getBoundingClientRect();
        return {
          l: b.left - canvasRect.left - PAD,
          t: b.top - canvasRect.top - PAD,
          r: b.right - canvasRect.left + PAD,
          b: b.bottom - canvasRect.top + PAD,
        };
      });
      const off = SPACING / 2;
      for (let row = 0; row < rows; row++) {
        const y = off + row * SPACING;
        for (let c = 0; c < cols; c++) {
          const x = off + c * SPACING;
          if (zones.some((z) => x >= z.l && x <= z.r && y >= z.t && y <= z.b))
            damp[row * cols + c] = 0.18;
        }
      }
    };

    // Ola de bienvenida: cruza en diagonal en ~2,6 s, más ancha que el cursor para que se note.
    const WAVE_MS = 2600;
    const WAVE_R = 230;
    const wavePoint = (now: number) => {
      if (!wave) return null;
      const t = (now - wave.start) / WAVE_MS;
      if (t < 0) return null;
      if (t > 1) {
        wave = null;
        return null;
      }
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      return {
        x: -WAVE_R + e * (width + 2 * WAVE_R),
        y: height * (0.62 - e * 0.25),
        r: WAVE_R,
      };
    };

    const draw = (now = performance.now()) => {
      ctx.clearRect(0, 0, width, height);
      const sources = [
        pointer ? { ...pointer, r: RADIUS } : null,
        wavePoint(now),
      ].filter(Boolean) as {
        x: number;
        y: number;
        r: number;
      }[];
      // La ola pendiente (todavía en su retraso inicial) también mantiene vivo el loop
      let active = sources.length > 0 || wave !== null;
      const off = SPACING / 2;
      for (let r = 0; r < rows; r++) {
        const y = off + r * SPACING;
        for (let c = 0; c < cols; c++) {
          const x = off + c * SPACING;
          let target = 0;
          for (const s of sources) {
            const d = Math.hypot(x - s.x, y - s.y);
            if (d < s.r) target = Math.max(target, 1 - d / s.r);
          }
          const i = r * cols + c;
          const v = values[i] + (target - values[i]) * EASE;
          values[i] = v < 0.002 ? 0 : v;
          if (values[i] > 0) active = true;
          const dmp = damp[i] ?? 1;
          const lit = values[i] * dmp;
          const radius = BASE_R + lit * (LIT_R - BASE_R);
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          if (lit > 0.02) {
            const k = lit * lit * (3 - 2 * lit); // suavizado
            const rr = Math.round(base[0] + (accent[0] - base[0]) * k);
            const gg = Math.round(base[1] + (accent[1] - base[1]) * k);
            const bb = Math.round(base[2] + (accent[2] - base[2]) * k);
            ctx.fillStyle = `rgba(${rr},${gg},${bb},${baseAlpha + k * (1 - baseAlpha)})`;
          } else {
            ctx.fillStyle = `rgba(${base[0]},${base[1]},${base[2]},${dmp < 1 ? baseAlpha * 0.55 : baseAlpha})`;
          }
          ctx.fill();
        }
      }
      return active;
    };

    const loop = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      if (draw(now)) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      if (!raf && visible && !document.hidden)
        raf = requestAnimationFrame(loop);
    };

    const onPointer = (e: PointerEvent) => {
      if (reduced) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      pointer =
        x >= -RADIUS &&
        y >= -RADIUS &&
        x <= rect.width + RADIUS &&
        y <= rect.height + RADIUS
          ? { x, y }
          : null;
      kick();
    };
    const onLeave = () => {
      pointer = null;
      kick();
    };

    readColors();
    resize();
    kick();

    // El redimensionado va al próximo cuadro: hacerlo dentro del callback cambia el tamaño observado
    // y dispara el aviso "ResizeObserver loop completed with undelivered notifications".
    let roFrame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(roFrame);
      roFrame = requestAnimationFrame(() => {
        resize();
        kick();
      });
    });
    ro.observe(canvas);
    const stackEl = canvas.parentElement?.querySelector(".hero-stack");
    if (stackEl) ro.observe(stackEl);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) kick();
    });
    io.observe(canvas);
    const mo = new MutationObserver(() => {
      readColors();
      draw();
      kick();
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style"],
    });
    const onVisibility = () => kick();

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(roFrame);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
