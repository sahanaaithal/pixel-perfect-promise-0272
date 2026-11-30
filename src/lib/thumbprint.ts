/**
 * A thumbprint drawn from a name. Workers who sign wage registers with a thumb
 * impression get the same mark here, and it doubles as the button they press to speak.
 * Deterministic: the same name always yields the same print.
 */

export type PrintPattern = "loop" | "whorl" | "arch";

export interface Ridge {
  d: string;
  /** 0 (core) to 5 (edge); used to ripple the print outward with the voice. */
  band: number;
}

export interface Thumbprint {
  pattern: PrintPattern;
  ridges: Ridge[];
  outline: string;
  viewBox: string;
}

const WIDTH = 100;
const HEIGHT = 128;

function hash(text: string) {
  let value = 2166136261;
  for (const char of text.normalize("NFC").toLowerCase()) {
    value ^= char.codePointAt(0) ?? 0;
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

function mulberry32(seed: number) {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Point = [number, number];

const round = (value: number) => Math.round(value * 10) / 10;

/** Catmull-Rom through the points, as cubic Béziers. */
function smoothPath(points: Point[]) {
  const first = points[0];
  if (!first) return "";
  let d = `M${round(first[0])} ${round(first[1])}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] ?? p2;
    if (!p0 || !p1 || !p2 || !p3) continue;
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${round(c1[0])} ${round(c1[1])} ${round(c2[0])} ${round(c2[1])} ${round(p2[0])} ${round(p2[1])}`;
  }
  return d;
}

/** Breaks a ridge into pieces with short gaps: ridge endings, as on a real print. */
function withBreaks(points: Point[], random: () => number, breakChance: number) {
  const pieces: Point[][] = [];
  let current: Point[] = [];
  let skip = 0;
  for (const point of points) {
    if (skip > 0) {
      skip -= 1;
      continue;
    }
    current.push(point);
    if (current.length > 4 && random() < breakChance) {
      pieces.push(current);
      current = [];
      skip = 1 + Math.floor(random() * 2);
    }
  }
  if (current.length > 1) pieces.push(current);
  return pieces.filter((piece) => piece.length > 1);
}

function outlinePath() {
  // A thumb pad: rounder and fuller at the top, narrowing a little toward the joint.
  return [
    "M50 3",
    "C76 3 96 24 96 56",
    "C96 88 84 120 50 125",
    "C16 120 4 88 4 56",
    "C4 24 24 3 50 3Z",
  ].join(" ");
}

function insidePad(x: number, y: number) {
  const nx = (x - 50) / 47;
  const ny = (y - 62) / 63;
  return nx * nx + ny * ny <= 1.04;
}

/** The stretches of a ridge that lie on the pad; a ridge that leaves and re-enters is two pieces. */
function onPad(points: Point[]) {
  const runs: Point[][] = [];
  let current: Point[] = [];
  for (const point of points) {
    if (insidePad(point[0], point[1])) {
      current.push(point);
    } else {
      if (current.length > 1) runs.push(current);
      current = [];
    }
  }
  if (current.length > 1) runs.push(current);
  return runs;
}

export function thumbprint(name: string): Thumbprint {
  const random = mulberry32(hash(name || "kaarya"));
  const roll = random();
  const pattern: PrintPattern = roll < 0.6 ? "loop" : roll < 0.9 ? "whorl" : "arch";
  const ridges: Ridge[] = [];
  const spacing = 2.75 + random() * 0.35;

  if (pattern === "arch") {
    const peak = 44 + random() * 12;
    for (let k = -16; k <= 26; k += 1) {
      const baseY = 58 + k * spacing;
      const bulge = Math.max(0, 22 - Math.abs(k) * 1.1) * (k < 0 ? 0.4 : 1);
      const points: Point[] = [];
      for (let x = 0; x <= WIDTH; x += 3) {
        const wobble = Math.sin(x * 0.11 + k * 0.7) * 0.6;
        points.push([x, baseY - bulge * Math.exp(-(((x - peak) / 26) ** 2)) + wobble]);
      }
      for (const run of onPad(points)) {
        for (const piece of withBreaks(run, random, 0.025)) {
          ridges.push({ d: smoothPath(piece), band: Math.min(5, Math.floor(Math.abs(k) / 5)) });
        }
      }
    }
  } else if (pattern === "loop") {
    // Nested hairpins: each ridge comes in from the lower corner, turns over the core and
    // runs back out the same way. All tails share one direction, so ridges never cross.
    const opensLeft = random() < 0.5;
    const side = opensLeft ? -1 : 1;
    const coreX = 50 - side * (4 + random() * 4);
    const coreY = 50 + random() * 8;
    const phase = random() * Math.PI * 2;
    const tail: Point = [side * 0.62, 1];
    for (let k = 0; k < 26; k += 1) {
      const radius = 1.4 + k * spacing;
      const arc: Point[] = [];
      const steps = Math.max(10, Math.round(radius * 1.6));
      for (let step = 0; step <= steps; step += 1) {
        const angle = Math.PI + (Math.PI * step) / steps; // left → over the top → right
        const wobble = 1 + 0.035 * Math.sin(3 * angle + phase + k * 0.3);
        arc.push([
          coreX + radius * 0.82 * wobble * Math.cos(angle),
          coreY + radius * 1.12 * wobble * Math.sin(angle),
        ]);
      }
      const left = arc[0];
      const right = arc[arc.length - 1];
      if (!left || !right) continue;
      const tailLength = 90 + k * 2;
      const leftTail: Point[] = [];
      const rightTail: Point[] = [];
      for (let t = tailLength; t > 0; t -= 4) {
        leftTail.push([left[0] + tail[0] * t * 0.8, left[1] + tail[1] * t]);
      }
      for (let t = 4; t <= tailLength; t += 4) {
        rightTail.push([right[0] + tail[0] * t * 0.8, right[1] + tail[1] * t]);
      }
      for (const run of onPad([...leftTail, ...arc, ...rightTail])) {
        for (const piece of withBreaks(run, random, 0.018 + k * 0.001)) {
          ridges.push({ d: smoothPath(piece), band: Math.min(5, Math.floor(k / 4.5)) });
        }
      }
    }
  } else {
    const coreX = 48 + random() * 6;
    const coreY = 52 + random() * 10;
    const tilt = (random() - 0.5) * 0.5;
    const opensLeft = random() < 0.5;
    const phase1 = random() * Math.PI * 2;
    const phase2 = random() * Math.PI * 2;
    const rings = 24;

    for (let k = 0; k < rings; k += 1) {
      const radius = 1.6 + k * spacing;
      const amp1 = 0.03 + k * 0.004;
      const amp2 = 0.02 + random() * 0.02;
      const drift = k * 0.12;
      const centerX = coreX + (opensLeft ? -drift : drift) * 0.4;
      const centerY = coreY + drift;
      const points: Point[] = [];
      const steps = Math.max(18, Math.round(radius * 2.4));
      const start = random() * Math.PI * 2;

      for (let step = 0; step <= steps; step += 1) {
        const angle = start + (Math.PI * 2 * step) / steps;
        const r =
          radius *
          (1 + amp1 * Math.sin(2 * angle + phase1) + amp2 * Math.sin(3 * angle + phase2 + k * 0.2));
        const x = centerX + r * 0.86 * Math.cos(angle + tilt);
        const y = centerY + r * 1.06 * Math.sin(angle + tilt);
        points.push([x, y]);
      }

      for (const run of onPad(points)) {
        for (const piece of withBreaks(run, random, 0.02 + k * 0.0012)) {
          ridges.push({ d: smoothPath(piece), band: Math.min(5, Math.floor(k / 4)) });
        }
      }
    }
  }

  return { pattern, ridges, outline: outlinePath(), viewBox: `0 0 ${WIDTH} ${HEIGHT}` };
}
