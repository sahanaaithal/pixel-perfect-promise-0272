import { useCallback, useEffect, useState } from "react";

/**
 * State kept in localStorage. The first render always uses `initial`, so server and
 * client markup match; the stored value arrives right after hydration.
 */
export function useStoredState<T>(
  key: string,
  initial: T,
  isValid: (value: unknown) => value is T,
) {
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        const parsed: unknown = JSON.parse(raw);
        if (isValid(parsed)) setValue(parsed);
      }
    } catch {
      // Private mode or corrupted entry: keep the default.
    }
    setLoaded(true);
    // isValid is a stable module-level guard; re-reading on its identity would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Storage full or blocked: the value still holds for this visit.
      }
    },
    [key],
  );

  return [value, update, loaded] as const;
}

export const isString = (value: unknown): value is string => typeof value === "string";
