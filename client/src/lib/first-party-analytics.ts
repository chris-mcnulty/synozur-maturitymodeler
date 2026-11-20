import type { BrowserActivityEvent } from "@shared/traffic";

/** No identity, document title, answers, URL, referrer or input text in activity payloads. */
export function trackActivity(event: BrowserActivityEvent, resourceId: "automation-router" | "judgment-boundary"): void {
  try {
    void fetch("/api/traffic/activity", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ id: crypto.randomUUID(), event, resourceId }),
    }).catch(() => {});
  } catch { /* Reporting must never interrupt a user's work. */ }
}
