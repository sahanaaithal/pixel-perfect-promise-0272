import { useEffect, useId, useMemo, useRef } from "react";

import { thumbprint } from "@/lib/thumbprint";

const BANDS = [0, 1, 2, 3, 4, 5];

/**
 * A worker's thumbprint. Given `subscribeLevel`, the ridges ripple outward with the
 * live voice level, band by band, without re-rendering React on every frame.
 */
export function Thumbprint({
  name,
  size = 64,
  ink = "var(--violet)",
  title,
  className = "",
  subscribeLevel,
}: {
  name: string;
  size?: number;
  ink?: string;
  title?: string;
  className?: string;
  subscribeLevel?: (listener: (level: number) => void) => () => void;
}) {
  const print = useMemo(() => thumbprint(name), [name]);
  const clipId = `thumb-${useId().replace(/:/gu, "")}`;
  const bands = useRef<Array<SVGGElement | null>>([]);
  const animated = Boolean(subscribeLevel);

  useEffect(() => {
    if (!subscribeLevel) return;
    const nodes = bands.current;
    const started = performance.now();
    const unsubscribe = subscribeLevel((level) => {
      const time = (performance.now() - started) / 1000;
      nodes.forEach((band, index) => {
        if (!band) return;
        const wave = Math.sin(time * 8 - index * 1.1);
        const swell = 1 + level * (0.025 + index * 0.012) * (0.55 + 0.45 * wave);
        band.style.transform = `scale(${swell.toFixed(4)})`;
        band.style.opacity = (0.62 + Math.min(0.38, level * 0.9 + wave * level * 0.2)).toFixed(3);
      });
    });
    return () => {
      unsubscribe();
      nodes.forEach((band) => {
        if (band) {
          band.style.transform = "";
          band.style.opacity = "";
        }
      });
    };
  }, [subscribeLevel]);

  return (
    <svg
      className={`thumbprint ${className}`}
      viewBox={print.viewBox}
      width={size}
      height={Math.round(size * 1.28)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <clipPath id={clipId}>
          <path d={print.outline} />
        </clipPath>
      </defs>
      {/* Filters stay off the animated print; re-filtering every frame stalls phones. */}
      <g clipPath={`url(#${clipId})`} filter={animated ? undefined : "url(#ink-bleed)"}>
        {BANDS.map((band) => (
          <g
            key={band}
            ref={(node) => {
              bands.current[band] = node;
            }}
            className="thumbprint-band"
          >
            {print.ridges
              .filter((ridge) => ridge.band === band)
              .map((ridge, index) => (
                <path
                  key={index}
                  d={ridge.d}
                  fill="none"
                  stroke={ink}
                  strokeWidth={1.45}
                  strokeLinecap="round"
                />
              ))}
          </g>
        ))}
      </g>
    </svg>
  );
}
