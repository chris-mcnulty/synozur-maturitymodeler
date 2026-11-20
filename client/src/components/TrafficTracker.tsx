import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { classifyTrafficPath, safeReferrerOrigin } from "@shared/traffic";

/** One page view per SPA path transition; never transmit variable paths or query/fragment data. */
export function TrafficTracker() {
  const [location] = useLocation();
  const previous = useRef<string | null>(null);
  useEffect(() => {
    const path = location.split(/[?#]/, 1)[0];
    if (previous.current === path) return;
    previous.current = path;
    const page = classifyTrafficPath(path);
    if (!page) return;
    void fetch("/api/traffic/track", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ page, referrer: safeReferrerOrigin(document.referrer) }),
    }).catch(() => {});
  }, [location]);
  return null;
}
