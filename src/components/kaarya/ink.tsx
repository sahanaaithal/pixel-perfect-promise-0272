import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

import type { UpdateCategory } from "@/lib/kaarya";

/** SVG filters used across the page: rough rubber-stamp ink and a wobbling hand-drawn line. */
export function InkDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <defs>
        <filter id="ink-rough" x="-8%" y="-15%" width="116%" height="130%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.9"
            numOctaves="2"
            seed="3"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="2.4"
            xChannelSelector="R"
            yChannelSelector="G"
            result="moved"
          />
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.55"
            numOctaves="2"
            seed="11"
            result="speck"
          />
          <feColorMatrix
            in="speck"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -3.2 0 0 0 2.45"
            result="holes"
          />
          <feComposite in="moved" in2="holes" operator="in" />
        </filter>
        <filter id="pen-wobble" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.04"
            numOctaves="2"
            seed="5"
            result="wave"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="wave"
            scale="1.6"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
        <filter id="ink-bleed" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="1.2"
            numOctaves="1"
            seed="2"
            result="paper"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="paper"
            scale="0.9"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

export function DoneMark({ size = 22 }: { size?: number | undefined }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="mark-svg">
      <path
        d="M3.4 12.6c2.3 1.8 3.9 3.9 5.4 6.6C11.9 12 15.8 7.3 21 3.8"
        stroke="var(--green-ink)"
        strokeWidth="2.7"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#pen-wobble)"
      />
    </svg>
  );
}

export function MaterialsMark({ size = 22 }: { size?: number | undefined }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="mark-svg">
      <path d="M5 3.5h14v17.5H5z" fill="var(--chit)" stroke="var(--carbon)" strokeWidth="1.3" />
      {[7, 10, 13, 16].map((x) => (
        <circle key={x} cx={x} cy="3.5" r="0.9" fill="var(--paper)" />
      ))}
      <path
        d="M8 9h8M8 12.4h8M8 15.8h5"
        stroke="var(--carbon)"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PendingMark({ size = 22 }: { size?: number | undefined }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="mark-svg">
      <path d="M1.5 9.2 22.4 7.1l.1 8.6-20.9 2.3z" fill="var(--highlight)" />
      <circle
        cx="12"
        cy="12.4"
        r="4.6"
        fill="none"
        stroke="var(--graphite)"
        strokeWidth="1.5"
        filter="url(#pen-wobble)"
      />
      <path
        d="M12 9.6v2.9l1.9 1.2"
        stroke="var(--graphite)"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IssueMark({ size = 22 }: { size?: number | undefined }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="mark-svg">
      <path
        d="M12.6 2.9c5 .3 8.7 4 8.4 9-.3 5-4.5 8.7-9.3 8.5C6.6 20.2 3 16.3 3.3 11.5 3.6 7 7.2 3.3 11.8 3c2.3-.1 4.3.6 5.9 1.9"
        stroke="var(--red-pen)"
        strokeWidth="1.9"
        fill="none"
        strokeLinecap="round"
        filter="url(#pen-wobble)"
      />
      <path d="M12 7.6v5.9" stroke="var(--red-pen)" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="12" cy="16.7" r="1.45" fill="var(--red-pen)" />
    </svg>
  );
}

export function UnsortedMark({ size = 22 }: { size?: number | undefined }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="mark-svg">
      <path
        d="M5 5h14v14H5z"
        fill="none"
        stroke="var(--graphite)"
        strokeWidth="1.4"
        strokeDasharray="2.4 2"
      />
      <path
        d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.4"
        stroke="var(--graphite)"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="12" cy="16.4" r="1" fill="var(--graphite)" />
    </svg>
  );
}

export function CategoryMark({
  category,
  size,
}: {
  category: UpdateCategory | null;
  size?: number | undefined;
}) {
  if (category === "completed") return <DoneMark size={size} />;
  if (category === "materials") return <MaterialsMark size={size} />;
  if (category === "pending") return <PendingMark size={size} />;
  if (category === "issues") return <IssueMark size={size} />;
  return <UnsortedMark size={size} />;
}

function tiltFor(text: string) {
  let sum = 0;
  for (const char of text) sum = (sum * 31 + (char.codePointAt(0) ?? 0)) % 997;
  return (sum % 13) - 8;
}

export type StampTone = "violet" | "green" | "red" | "carbon";

/** A rubber-stamp impression. `fresh` plays the press: it lands big, squashes, settles. */
export function Stamp({
  children,
  tone = "violet",
  detail,
  fresh = false,
  className = "",
  lang,
}: {
  children: ReactNode;
  tone?: StampTone;
  detail?: string | undefined;
  fresh?: boolean;
  className?: string;
  lang?: string | undefined;
}) {
  const reduce = useReducedMotion();
  const rotate = tiltFor(`${String(children)}${detail ?? ""}`);
  return (
    <motion.span
      className={`stamp stamp--${tone} ${className}`}
      lang={lang}
      initial={fresh && !reduce ? { scale: 2.1, opacity: 0, rotate: rotate - 14, y: -18 } : false}
      animate={{ scale: 1, opacity: 1, rotate, y: 0 }}
      transition={{ type: "spring", stiffness: 640, damping: 19, mass: 0.9 }}
    >
      <span className="stamp-face">{children}</span>
      {detail ? <span className="stamp-detail">{detail}</span> : null}
    </motion.span>
  );
}

/** Tally strokes in groups of five, the way a munshi counts. */
export function Tally({ count, label }: { count: number; label: string }) {
  const groups = Math.floor(Math.min(count, 25) / 5);
  const rest = Math.min(count, 25) % 5;
  return (
    <span className="tally" role="img" aria-label={`${count} ${label}`}>
      {Array.from({ length: groups }, (_, group) => (
        <svg
          key={group}
          width="30"
          height="24"
          viewBox="0 0 30 24"
          aria-hidden="true"
          filter="url(#pen-wobble)"
        >
          {[4, 9, 14, 19].map((x) => (
            <path key={x} d={`M${x} 3.5 ${x + 0.6} 20.5`} />
          ))}
          <path d="M1.5 17.5 24.5 6" />
        </svg>
      ))}
      {rest > 0 ? (
        <svg
          width={rest * 5 + 4}
          height="24"
          viewBox={`0 0 ${rest * 5 + 4} 24`}
          aria-hidden="true"
          filter="url(#pen-wobble)"
        >
          {Array.from({ length: rest }, (_, index) => (
            <path key={index} d={`M${4 + index * 5} 3.5 ${4.6 + index * 5} 20.5`} />
          ))}
        </svg>
      ) : null}
      {count > 25 ? <span className="tally-more">+{count - 25}</span> : null}
      {count === 0 ? <span className="tally-zero">—</span> : null}
    </span>
  );
}
