import { useEffect, useRef } from "react";

/**
 * One full-page canvas for small ink effects: the voice turning into marks on paper.
 * Effects are deliberately faint and short, and the layer does nothing when the viewer
 * prefers reduced motion. Anything can trigger them through `ink.*`.
 */

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  decay: number;
  color: string;
  kind: "dot" | "ring" | "travel";
  // travel: a quadratic path from (x0,y0) to (x1,y1) through (cx,cy)
  t?: number;
  speed?: number;
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  cx?: number;
  cy?: number;
}

type Point = { x: number; y: number };

let add: ((motes: Mote[]) => void) | null = null;

const INK = {
  violet: "86 58 150",
  green: "44 106 61",
  red: "191 52 38",
  carbon: "42 59 140",
  graphite: "80 80 76",
};
export type InkColor = keyof typeof INK;

function center(rect: DOMRect): Point {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

export const ink = {
  /** A small splash, as when a stamp lands. */
  splash(at: Point, color: InkColor = "violet", count = 14) {
    add?.(
      Array.from({ length: count }, () => {
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.8 + Math.random() * 2.6;
        return {
          x: at.x + Math.cos(angle) * 6,
          y: at.y + Math.sin(angle) * 6,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: 0.7 + Math.random() * 1.8,
          life: 1,
          decay: 0.022 + Math.random() * 0.02,
          color: INK[color],
          kind: "dot" as const,
        };
      }),
    );
  },
  /** A soft ring where the pointer pressed. */
  ring(at: Point, color: InkColor = "violet") {
    add?.([
      {
        x: at.x,
        y: at.y,
        vx: 0,
        vy: 0,
        r: 3,
        life: 1,
        decay: 0.05,
        color: INK[color],
        kind: "ring",
      },
    ]);
  },
  /** A few motes drifting from one element to another: words becoming a filed slip. */
  carry(from: Element, to: Element, color: InkColor = "violet", count = 9) {
    const a = center(from.getBoundingClientRect());
    const b = center(to.getBoundingClientRect());
    const lift = Math.min(160, Math.hypot(b.x - a.x, b.y - a.y) * 0.35);
    add?.(
      Array.from({ length: count }, (_, index) => ({
        x: a.x,
        y: a.y,
        vx: 0,
        vy: 0,
        r: 0.8 + Math.random() * 1.4,
        life: 1,
        decay: 0,
        color: INK[color],
        kind: "travel" as const,
        t: -index * 0.06,
        speed: 0.018 + Math.random() * 0.01,
        x0: a.x + (Math.random() - 0.5) * 40,
        y0: a.y + (Math.random() - 0.5) * 16,
        x1: b.x + (Math.random() - 0.5) * 30,
        y1: b.y + (Math.random() - 0.5) * 12,
        cx: (a.x + b.x) / 2 + (Math.random() - 0.5) * 60,
        cy: Math.min(a.y, b.y) - lift,
      })),
    );
  },
  splashOn(element: Element | null, color: InkColor = "violet", count?: number) {
    if (element) ink.splash(center(element.getBoundingClientRect()), color, count);
  },
};

export function InkLayer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let motes: Mote[] = [];
    let frame = 0;
    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = window.innerWidth * ratio;
      canvas.height = window.innerHeight * ratio;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const tick = () => {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      motes = motes.filter((mote) => mote.life > 0);
      for (const mote of motes) {
        if (mote.kind === "travel") {
          mote.t = (mote.t ?? 0) + (mote.speed ?? 0.02);
          if ((mote.t ?? 0) < 0) continue;
          const t = Math.min(1, mote.t ?? 0);
          const ease = t * t * (3 - 2 * t);
          const u = 1 - ease;
          mote.x =
            u * u * (mote.x0 ?? 0) + 2 * u * ease * (mote.cx ?? 0) + ease * ease * (mote.x1 ?? 0);
          mote.y =
            u * u * (mote.y0 ?? 0) + 2 * u * ease * (mote.cy ?? 0) + ease * ease * (mote.y1 ?? 0);
          const alpha = Math.sin(Math.PI * t) * 0.75;
          context.fillStyle = `rgb(${mote.color} / ${alpha.toFixed(3)})`;
          context.beginPath();
          context.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
          context.fill();
          if (t >= 1) mote.life = 0;
          continue;
        }
        if (mote.kind === "ring") {
          mote.r += 1.6;
          mote.life -= mote.decay;
          context.strokeStyle = `rgb(${mote.color} / ${(mote.life * 0.35).toFixed(3)})`;
          context.lineWidth = 1.5;
          context.beginPath();
          context.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
          context.stroke();
          continue;
        }
        mote.vx *= 0.9;
        mote.vy = mote.vy * 0.9 + 0.04;
        mote.x += mote.vx;
        mote.y += mote.vy;
        mote.life -= mote.decay;
        context.fillStyle = `rgb(${mote.color} / ${(Math.max(0, mote.life) * 0.8).toFixed(3)})`;
        context.beginPath();
        context.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
        context.fill();
      }
      frame = motes.length > 0 ? requestAnimationFrame(tick) : 0;
    };

    add = (next) => {
      motes.push(...next);
      if (motes.length > 400) motes = motes.slice(-400);
      if (!frame) frame = requestAnimationFrame(tick);
    };

    // A faint ring under every press on something you can press.
    const press = (event: PointerEvent) => {
      const target =
        event.target instanceof Element
          ? event.target.closest("button, a, label, [role='button']")
          : null;
      if (target) ink.ring({ x: event.clientX, y: event.clientY });
    };
    window.addEventListener("pointerdown", press, { passive: true });

    return () => {
      add = null;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointerdown", press);
    };
  }, []);

  return <canvas ref={canvasRef} className="ink-layer" aria-hidden="true" />;
}

/**
 * The voice drawn as a pen line, like a recorder's trace: flat and faint at rest,
 * moving with the live level while listening.
 */
export function VoiceTrace({
  subscribeLevel,
  active,
}: {
  subscribeLevel: (listener: (level: number) => void) => () => void;
  active: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const history: number[] = [];
    const draw = (level: number) => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      history.push(level);
      const columns = Math.floor(width / 3);
      while (history.length > columns) history.shift();
      context.clearRect(0, 0, width, height);
      context.lineWidth = 1.6;
      context.lineJoin = "round";
      context.beginPath();
      const middle = height / 2;
      history.forEach((value, index) => {
        const x = width - (history.length - index) * 3;
        const wobble = Math.sin(index * 1.7) * value * middle * 0.9;
        const y = middle + wobble;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      const gradient = context.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, "rgb(86 58 150 / 0)");
      gradient.addColorStop(1, "rgb(86 58 150 / 0.9)");
      context.strokeStyle = gradient;
      context.stroke();
    };
    draw(0);
    if (!active) return;
    return subscribeLevel(draw);
  }, [subscribeLevel, active]);

  return <canvas ref={canvasRef} className="voice-trace" aria-hidden="true" />;
}
