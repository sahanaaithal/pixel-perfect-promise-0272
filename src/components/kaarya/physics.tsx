import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type HTMLMotionProps,
} from "motion/react";
import { useRef, type PointerEvent, type ReactNode } from "react";

/**
 * Leans toward the pointer like a card picked up off a table, and settles back on a
 * spring when the pointer leaves.
 */
export function Tilt({
  children,
  max = 4,
  lift = 1.015,
  className,
  ...rest
}: { children: ReactNode; max?: number; lift?: number; className?: string } & Omit<
  HTMLMotionProps<"div">,
  "children"
>) {
  const reduce = useReducedMotion();
  const rotateX = useSpring(0, { stiffness: 210, damping: 17 });
  const rotateY = useSpring(0, { stiffness: 210, damping: 17 });

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (reduce || event.pointerType === "touch") return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    rotateY.set(x * max * 2);
    rotateX.set(-y * max * 2);
  };
  const leave = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <motion.div
      className={className}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      {...(reduce ? {} : { whileHover: { scale: lift } })}
      onPointerMove={move}
      onPointerLeave={leave}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/**
 * Hangs from a pin. Brushing past it with the pointer knocks it into a damped swing
 * whose strength follows how fast the pointer moved.
 */
export function Swing({
  children,
  pivot = "50% 0%",
  strength = 1,
  className,
  ...rest
}: {
  children: ReactNode;
  pivot?: string;
  strength?: number;
  className?: string;
} & Omit<HTMLMotionProps<"div">, "children">) {
  const reduce = useReducedMotion();
  const rotate = useMotionValue(0);
  const last = useRef<{ x: number; t: number } | null>(null);
  const lastKick = useRef(0);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (reduce) return;
    const now = performance.now();
    const previous = last.current;
    last.current = { x: event.clientX, t: now };
    if (!previous || now - lastKick.current < 90) return;
    const velocity = (event.clientX - previous.x) / Math.max(8, now - previous.t); // px per ms
    if (Math.abs(velocity) < 0.05) return;
    lastKick.current = now;
    const kick = Math.max(-260, Math.min(260, velocity * 150 * strength));
    animate(rotate, 0, {
      type: "spring",
      stiffness: 55,
      damping: 4.6,
      mass: 1,
      velocity: rotate.getVelocity() + kick,
      restDelta: 0.01,
    });
  };

  return (
    <motion.div
      className={className}
      style={{ rotate, transformOrigin: pivot }}
      onPointerMove={move}
      onPointerLeave={() => {
        last.current = null;
      }}
      {...rest}
    >
      {children}
    </motion.div>
  );
}

/** A button that dips when pressed, like pushing a stamp onto paper. */
export function Press({
  children,
  className,
  ...rest
}: HTMLMotionProps<"button"> & { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      className={className}
      {...(reduce ? {} : { whileHover: { y: -2 }, whileTap: { scale: 0.95, y: 1 } })}
      transition={{ type: "spring", stiffness: 520, damping: 22 }}
      {...rest}
    >
      {children}
    </motion.button>
  );
}
