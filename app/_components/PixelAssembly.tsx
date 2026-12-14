"use client";

import { useEffect, useRef } from "react";

const CELL_SIZE = 8;
const STAGGER_MS = 700;
const TRAVEL_MS = 1200;
const TAIL_MS = 300;

// Interactive scatter tuning
const ACTIVATE_RADIUS_PX = 80;
const LERP_SCATTER = 0.07;
const LERP_RETURN = 0.12;
const REACH_THRESHOLD = 20;

type Cell = {
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  delay: number;
  ox: number;
  oy: number;
  scattering: boolean;
};

export function PixelAssembly({ text }: { text: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const textEl = textRef.current;
    const container = containerRef.current;
    if (!canvas || !textEl || !container) return;

    let cancelled = false;
    let rafId: number | null = null;

    (async () => {
      await document.fonts.ready;
      if (cancelled) return;

      // Find the hero section (positioning ancestor) to size the canvas to.
      const hero =
        (container.closest("[data-pixel-hero]") as HTMLElement | null) ??
        container;
      const heroRect = hero.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const titleRect = textEl.getBoundingClientRect();

      const dpr = window.devicePixelRatio || 1;
      const W = Math.floor(heroRect.width * dpr);
      const H = Math.floor(heroRect.height * dpr);

      canvas.width = W;
      canvas.height = H;
      canvas.style.width = `${heroRect.width}px`;
      canvas.style.height = `${heroRect.height}px`;
      // Shift the canvas so its top-left aligns with the hero's top-left
      // (the canvas is absolutely positioned inside the title container).
      canvas.style.left = `${heroRect.left - containerRect.left}px`;
      canvas.style.top = `${heroRect.top - containerRect.top}px`;

      const style = window.getComputedStyle(textEl);
      const fontSize = parseFloat(style.fontSize) * dpr;
      const fontStr = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;

      const measure = document.createElement("canvas");
      measure.width = 4096;
      measure.height = 512;
      const mctx = measure.getContext("2d");
      if (!mctx) return;
      mctx.font = fontStr;
      const metrics = mctx.measureText(text);
      const ascent = Math.ceil(metrics.actualBoundingBoxAscent);
      const textW = Math.ceil(metrics.width);
      const textH = ascent + Math.ceil(metrics.actualBoundingBoxDescent);

      // Where in the canvas should the text be drawn?
      // = title's top-left minus hero's top-left, in device pixels.
      const textOffsetX = (titleRect.left - heroRect.left) * dpr;
      const textOffsetY = (titleRect.top - heroRect.top) * dpr;

      const source = document.createElement("canvas");
      source.width = W;
      source.height = H;
      const sctx = source.getContext("2d");
      if (!sctx) return;
      sctx.font = fontStr;
      sctx.fillStyle = "#111";
      sctx.textBaseline = "alphabetic";
      sctx.textAlign = "left";
      sctx.fillText(text, textOffsetX, textOffsetY + ascent);

      // Only sample the title's rectangle for cells.
      const sX0 = Math.max(0, Math.floor(textOffsetX) - 4);
      const sY0 = Math.max(0, Math.floor(textOffsetY) - 4);
      const sX1 = Math.min(W, Math.ceil(textOffsetX + textW) + 4);
      const sY1 = Math.min(H, Math.ceil(textOffsetY + textH) + 4);
      const data = sctx.getImageData(sX0, sY0, sX1 - sX0, sY1 - sY0).data;
      const sampleW = sX1 - sX0;

      const cells: Cell[] = [];
      for (let cy = sY0; cy < sY1; cy += CELL_SIZE) {
        for (let cx = sX0; cx < sX1; cx += CELL_SIZE) {
          let has = false;
          const maxDy = Math.min(CELL_SIZE, sY1 - cy);
          const maxDx = Math.min(CELL_SIZE, sX1 - cx);
          for (let dy = 0; dy < maxDy && !has; dy++) {
            for (let dx = 0; dx < maxDx; dx++) {
              const localX = cx + dx - sX0;
              const localY = cy + dy - sY0;
              if (data[(localY * sampleW + localX) * 4 + 3] > 20) {
                has = true;
                break;
              }
            }
          }
          if (has) {
            cells.push({
              tx: cx,
              ty: cy,
              sx: Math.random() * (W - CELL_SIZE),
              sy: Math.random() * (H - CELL_SIZE),
              delay: Math.random() * STAGGER_MS,
              ox: 0,
              oy: 0,
              scattering: false,
            });
          }
        }
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;

      const ease = (t: number) => 1 - Math.pow(1 - t, 3);

      const activateR = ACTIVATE_RADIUS_PX * dpr;
      const activateR2 = activateR * activateR;

      const mouse = { x: -1e6, y: -1e6, inside: false };
      const onMove = (e: MouseEvent) => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * W;
        mouse.y = ((e.clientY - rect.top) / rect.height) * H;
        mouse.inside = true;
      };
      const onLeave = () => {
        mouse.inside = false;
      };

      let phase: "assembling" | "interactive" = "assembling";
      const assemblyStart = performance.now();
      const assemblyTotal = STAGGER_MS + TRAVEL_MS + TAIL_MS;

      const tick = (now: number) => {
        if (cancelled) return;
        ctx.clearRect(0, 0, W, H);

        if (phase === "assembling") {
          const elapsed = now - assemblyStart;
          for (const c of cells) {
            const local = elapsed - c.delay;
            if (local <= 0) continue;
            let x: number;
            let y: number;
            if (local >= TRAVEL_MS) {
              x = c.tx;
              y = c.ty;
            } else {
              const t = ease(local / TRAVEL_MS);
              x = c.sx + (c.tx - c.sx) * t;
              y = c.sy + (c.ty - c.sy) * t;
            }
            ctx.drawImage(
              source,
              c.tx,
              c.ty,
              CELL_SIZE,
              CELL_SIZE,
              x,
              y,
              CELL_SIZE,
              CELL_SIZE,
            );
          }
          if (elapsed >= assemblyTotal) {
            phase = "interactive";
            canvas.addEventListener("mousemove", onMove);
            canvas.addEventListener("mouseleave", onLeave);
          }
        } else {
          for (const c of cells) {
            const cxw = c.tx + c.ox;
            const cyw = c.ty + c.oy;

            // Scattering is proximity-based (not sticky): a cell is only in
            // scatter mode while the cursor is currently near its HOME
            // position. Moving the cursor off a letter releases those cells
            // immediately and they lerp back to form the word.
            // Checking distance against home (tx, ty) rather than the current
            // displaced position avoids flicker when cells are mid-flight.
            c.scattering = false;
            if (mouse.inside) {
              const dx = c.tx - mouse.x;
              const dy = c.ty - mouse.y;
              if (dx * dx + dy * dy < activateR2) {
                c.scattering = true;
              }
            }

            let targetX = c.tx;
            let targetY = c.ty;
            let lerp = LERP_RETURN;

            if (c.scattering) {
              targetX = c.sx;
              targetY = c.sy;
              lerp = LERP_SCATTER;
              const sdx = cxw - c.sx;
              const sdy = cyw - c.sy;
              if (sdx * sdx + sdy * sdy < REACH_THRESHOLD * REACH_THRESHOLD) {
                c.sx = Math.random() * (W - CELL_SIZE);
                c.sy = Math.random() * (H - CELL_SIZE);
              }
            }

            const nextX = cxw + (targetX - cxw) * lerp;
            const nextY = cyw + (targetY - cyw) * lerp;
            c.ox = nextX - c.tx;
            c.oy = nextY - c.ty;

            ctx.drawImage(
              source,
              c.tx,
              c.ty,
              CELL_SIZE,
              CELL_SIZE,
              c.tx + c.ox,
              c.ty + c.oy,
              CELL_SIZE,
              CELL_SIZE,
            );
          }
        }

        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);

      return () => {
        canvas.removeEventListener("mousemove", onMove);
        canvas.removeEventListener("mouseleave", onLeave);
      };
    })();

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [text]);

  return (
    <div
      ref={containerRef}
      className="relative inline-block"
      aria-label={text}
    >
      {/* Layout placeholder — invisible text holds the title's natural size */}
      <span
        ref={textRef}
        aria-hidden
        className="text-[clamp(4rem,14vw,12rem)] leading-[0.9] tracking-[-0.03em] font-normal block invisible"
      >
        {text}
      </span>
      {/* Canvas spans the hero section, positioned via JS */}
      <canvas
        ref={canvasRef}
        aria-hidden
        className="absolute pointer-events-auto cursor-default"
      />
    </div>
  );
}
