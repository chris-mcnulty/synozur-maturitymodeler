import { createHash } from "node:crypto";
import { TRAFFIC_PAGE_LABELS, trafficSection } from "@shared/traffic";

type Visit = {
  page: string; visitedAt: Date; country: string | null;
  deviceType: string | null; browser: string | null;
};
export type PageCoverage = { page: string; firstObservedAt: string; lastObservedAt: string };

/** Full replacement snapshot of retained traffic rows, never a delta or session estimate. */
export function buildTrafficSnapshot(
  rows: Visit[], from: Date, to: Date, coverage: PageCoverage[],
) {
  const groups: Record<string, Record<string, number>> = {
    page: {}, date: {}, country: {}, device: {}, browser: {}, section: {},
  };
  for (const row of rows) {
    const values = {
      page: row.page, date: row.visitedAt.toISOString().slice(0, 10),
      country: row.country || "unknown", device: row.deviceType || "unknown",
      browser: row.browser || "unknown", section: trafficSection(row.page),
    };
    for (const [group, value] of Object.entries(values)) {
      groups[group][value] = (groups[group][value] || 0) + 1;
    }
  }
  const breakdown = (key: string) => Object.entries(groups[key])
    .map(([value, count]) => ({ [key]: value, count }))
    .sort((a, b) => Number(b.count) - Number(a.count));
  const bounds = coverage.flatMap(row => [row.firstObservedAt, row.lastObservedAt]).sort();
  const fromISO = from.toISOString(), toISO = to.toISOString();
  return {
    reportingVersion: 3,
    totalVisits: rows.length,
    from: fromISO, to: toISO,
    byPage: breakdown("page"),
    byDate: Object.entries(groups.date).map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    byCountry: breakdown("country"), byDevice: breakdown("device"),
    byBrowser: breakdown("browser"), bySection: breakdown("section"),
    snapshot: {
      mode: "replacement",
      key: createHash("sha256").update(`orion:traffic:app-wide:${fromISO}:${toISO}`).digest("hex"),
      generatedAt: new Date().toISOString(),
      scope: "app-wide",
      instruction: "Replace the prior snapshot for this scope and exact window. Never add repeated or overlapping snapshots together.",
    },
    reporting: {
      timezone: "UTC",
      activityTimezone: "America/Los_Angeles",
      window: { from: fromISO, to: toISO, bounds: "inclusive", dateOnlyInputs: "UTC midnight" },
      totalVisitsDefinition: "Legacy field: one retained traffic_visits row per accepted page-view report, not a session or a unique visitor.",
      centralCompatibility: "Central may retain its legacy marketing-session mapping of totalVisits, but Orion does not measure session boundaries. Do not describe this as measured sessions.",
      breakdownRules: "Every traffic breakdown sums to totalVisits for this exact window. Missing country, device or browser is included as 'unknown'. Daily traffic buckets are UTC; no zero-filled days.",
      filters: {
        tenant: "None. Traffic is app-wide; domain does not filter traffic.",
        included: "All retained traffic rows in the inclusive requested window, including repeat loads, back navigation, signed-in and anonymous use.",
        excludedRoutes: "The current browser collector excludes admin, profile, support, security and API routes; only classified product and sign-in pages are collected.",
        queryAndFragments: "Query-only and fragment-only changes do not create page views. Variable IDs, query strings and fragments are not sent.",
        botsAndStaff: "No reliable bot, staff or synthetic-traffic exclusion is applied to retained rows.",
        collectionLimits: "JavaScript, network or storage failures, blocking and ingestion rate limits can omit traffic. Public ingestion is not a verified-human counter.",
        activity: "Activity events and reconstructed outcomes are separate and never added to totalVisits or pageviews.",
      },
    },
    coverage: {
      source: "retained traffic_visits records",
      firstObservedAt: bounds[0] ?? null,
      lastObservedAt: bounds[bounds.length - 1] ?? null,
      byPage: coverage,
      trackedPageLabels: TRAFFIC_PAGE_LABELS,
      completeness: "partial",
      notes: [
        "Observation bounds describe retained records across all dates, not a guaranteed tracking launch date or uninterrupted coverage.",
        "Historical collection covered homepage and authentication pages only. Broader product-page tracking began with the expanded collector deployment; its exact production activation timestamp is not recorded.",
        "Per-page first observation is not proof that every earlier view was captured. Missing historical page views cannot be reconstructed; zero records does not prove zero actual traffic.",
        "Deleted records are not recoverable from this feed; historical snapshots can be revised by late arrivals or deletion.",
      ],
    },
    metrics: {
      pageviews: {
        available: true, value: rows.length, unit: "recorded_pageviews",
        definition: "Same retained page-view observations as totalVisits, not an additional count. Current collection records one initial supported page load or SPA path transition; reload and back navigation count again.",
        historicalCoverage: "Partial; see coverage.byPage. Includes only recorded pages, not all historical Orion pageviews.",
      },
      uniqueVisitors: {
        available: false, value: null,
        definition: "Distinct visitors over the requested window; not collected reliably.",
        reason: "No stable visitor identifier. Daily-salted IP hashes cannot establish distinct visitors across dates and shared IPs are not people.",
      },
      sessions: {
        available: false, value: null,
        definition: "Visits grouped by a defined session boundary or inactivity timeout.",
        reason: "No session identifier or sessionization is recorded. totalVisits is a legacy label for page-view observations.",
      },
      averageDurationSeconds: {
        available: false, value: null, unit: "seconds",
        definition: "Mean measured session duration.",
        reason: "No session, heartbeat or exit timing is recorded. Do not infer duration from gaps between unrelated traffic rows.",
      },
    },
  };
}
