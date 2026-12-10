"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { cn } from "cn";

/**
 * The page this tab loaded (a full page load starts over), as the browser recorded it. Not taken when the tracker
 * mounts or this file loads: both can happen only after a quick first click has already moved on to the next page,
 * which would then pass for the first one and Back went to the plain list (12/10/2026).
 */
function documentPath(): string | null {
  if (typeof window === "undefined") return null;
  const entry = performance.getEntriesByType?.("navigation")[0];
  try {
    return entry ? new URL(entry.name).pathname : window.location.pathname;
  } catch {
    return window.location.pathname;
  }
}
const loadedPath = documentPath();
// True once the user has moved between pages inside the app in this tab (also back to the page it loaded).
let movedInApp = false;

const leftLoadedPage = () => loadedPath !== null && window.location.pathname !== loadedPath;

/** Notes in-app page changes so Back knows whether the previous page is ours. Render once in the app layout. */
export function NavigationTracker() {
  const pathname = usePathname();
  useEffect(() => {
    if (leftLoadedPage()) movedInApp = true;
  }, [pathname]);
  return null;
}

const noSubscription = () => () => {};

/**
 * "← Back": returns to the previous page (keeping its filters and scroll) when the user came from inside the app;
 * otherwise goes to `fallback` (a page opened in a new tab, from a bookmark or after a reload).
 */
export function BackLink({ fallback, className }: { fallback: string; className?: string }) {
  const router = useRouter();
  // Until the page is interactive Back is a plain link to `fallback`; data-ready marks when it can go back in history.
  const ready = useSyncExternalStore(noSubscription, () => true, () => false);
  return (
    <Link
      href={fallback}
      data-ready={ready ? "true" : undefined}
      className={cn("text-sm text-muted-foreground hover:underline", className)}
      onClick={(ev) => {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return; // new tab/window: plain link
        if (movedInApp || leftLoadedPage()) {
          ev.preventDefault();
          router.back();
        }
      }}
    >
      ← Back
    </Link>
  );
}
