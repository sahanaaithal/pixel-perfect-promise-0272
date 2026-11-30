type Listener = (version: number) => void;

const KEY = Symbol.for("kaarya.listeners");

/** Kept on globalThis so dev-server module reloads share one set of listeners. */
function listeners(): Set<Listener> {
  const holder = globalThis as unknown as Record<symbol, Set<Listener> | undefined>;
  holder[KEY] ??= new Set();
  return holder[KEY];
}

export function subscribe(listener: Listener) {
  listeners().add(listener);
  return () => {
    listeners().delete(listener);
  };
}

export function publish(version: number) {
  for (const listener of listeners()) {
    try {
      listener(version);
    } catch {
      listeners().delete(listener);
    }
  }
}
