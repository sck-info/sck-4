"use client";

import { useEffect, useRef } from "react";
import { useRealtime } from "@/hooks/useRealtime";

/** useRealtime, with a burst of changes (a bulk send, say) refetching only once. */
export function useLiveRefresh(tables: string[], refresh: () => void, delay = 500) {
  const latest = useRef(refresh);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    latest.current = refresh;
  }, [refresh]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  useRealtime(tables, () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current(), delay);
  });
}
