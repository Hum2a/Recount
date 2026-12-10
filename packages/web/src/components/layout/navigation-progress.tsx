"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";

const MAX_MS = 12000;

/**
 * Thin top bar while in-app navigations are in flight — gives immediate feedback on click
 * before RSC finishes (complements route `loading.tsx`).
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;
  const [startedRoute, setStartedRoute] = useState<string | null>(null);
  const [seenRoute, setSeenRoute] = useState(routeKey);
  if (routeKey !== seenRoute) {
    setSeenRoute(routeKey);
    setStartedRoute(null);
  }
  const active = startedRoute !== null && startedRoute === routeKey;
  const maxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const el = (e.target as HTMLElement | null)?.closest("a[href]");
      if (!el || !(el instanceof HTMLAnchorElement)) return;
      if (el.target === "_blank" || el.hasAttribute("download")) return;
      const href = el.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;

      let nextUrl: URL;
      try {
        nextUrl = new URL(href, window.location.origin);
      } catch {
        return;
      }
      if (nextUrl.origin !== window.location.origin) return;

      const next = `${nextUrl.pathname}${nextUrl.search}`;
      const current = `${window.location.pathname}${window.location.search}`;
      if (next === current) return;

      setStartedRoute(routeKey);
      if (maxTimer.current) clearTimeout(maxTimer.current);
      maxTimer.current = setTimeout(() => {
        setStartedRoute(null);
        maxTimer.current = null;
      }, MAX_MS);
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (maxTimer.current) clearTimeout(maxTimer.current);
    };
  }, [routeKey]);

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key="nav-progress"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 overflow-hidden bg-white/5"
          aria-hidden
        >
          <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-accent to-transparent opacity-90 motion-safe:animate-nav-progress" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
