# Orion and Synozur central reporting

**Documentation release:** Orion 3.3 · November 21, 2026. The API reporting contract remains version 3 under the existing Galaxy v1 endpoint. This document describes the implementation, not confirmation of the currently published build or Synozur Web consumer adoption.

Orion's Admin → Traffic and the Galaxy portal traffic feed use the same first-party
visit records and shared activity aggregation. This does not require Google
Analytics or another tracking service.

## Central reporting contract

`GET /api/galaxy/v1/portal/traffic?from=<ISO timestamp>&to=<ISO timestamp>`

Authenticate server-to-server using `Authorization: ApiKey <portal key>` or
`X-Galaxy-Key`. Manage keys in **Admin → Galaxy Portal → Portal Keys**. Do not put
keys in public browser code. Traffic is app-wide; a domain parameter does not
filter it to a tenant. This is the existing access boundary, not a new tenant API.

Existing fields under `data` remain:
`totalVisits`, `from`, `to`, `byPage`, `byDate`, `byCountry`, `byDevice`, `byBrowser`.

Version 2 added (retained in version 3):

- `reportingVersion: 2`
- `bySection: [{ section, count }]` for assessments, academies, training,
  interactives and account pages
- `activity: { totalEvents, byEvent, byResource, timeSeries, notes }`
  - `byEvent: [{ event, count, source }]`, where source is `record` or `browser`
  - `byResource: [{ resourceType, resourceId, count }]`
  - `timeSeries: [{ date, count }]`

### Version 3: central consumer handoff

`data.reportingVersion` is now `3`; all legacy fields and the version-2 activity
shape are retained. The feed is an authoritative count of **retained observations**,
not a claim to capture every real visit.

| Metric | Field | Availability / meaning |
| --- | --- | --- |
| Legacy visits | `data.totalVisits` | One accepted, retained page-view report per row; **not measured marketing sessions** |
| Recorded pageviews | `data.metrics.pageviews.value` | Same count as `totalVisits`, not another quantity to add; historical page coverage is partial |
| Unique visitors | `data.metrics.uniqueVisitors` | `available: false`, `value: null`; no stable visitor identity |
| Measured sessions | `data.metrics.sessions` | Unavailable / null; no session identifier, inactivity timeout or sessionization |
| Average duration | `data.metrics.averageDurationSeconds` | Unavailable / null; no heartbeat, session or exit timing |

Central may preserve its existing legacy session mapping for compatibility, but
should label it **Orion recorded visits** rather than claim measured sessions.
It may now display the same observations in a recorded-pageviews metric.
**Do not add visits and pageviews together**, infer sessions, or turn unavailable
metrics into zero. Daily-salted IP hashes cannot provide unique visitors across
the requested window; shared IPs are not individual people.

Every response is a **full replacement snapshot**, not a delta:

- Upsert/replace by `data.snapshot.key` (stable for the app-wide scope and exact
  normalized `from` / `to`), using `generatedAt` as generation time.
- Never sum repeated pulls. Overlapping windows must not be added together.
  Prefer replacing disjoint daily windows if central maintains a daily cache.
- Request explicit bounds for reproducible comparisons; omitted bounds default
  to a rolling 30-day window ending now, so the key changes on each such request.
- `from` and `to` are inclusive exact instants; offset ISO timestamps are
  normalized to UTC. Date-only inputs mean UTC midnight, **not end of that day**.
  Adjacent millisecond windows should end at the next window's start minus 1ms.
  For a Pacific calendar day central must send its UTC start/end, allowing for DST.
- `data.reporting.timezone` is **UTC**, including `byDate`. Activity daily buckets
  use `reporting.activityTimezone`, **America/Los_Angeles**, over the same instants.
- Every traffic breakdown sums to `totalVisits`; missing country/device/browser
  now appears explicitly as `unknown`. Empty windows return zero/empty arrays.
  `byDate` includes only days with recorded views.
- `data.activity` remains separate and does not contribute to traffic totals.
  It includes browser actions and retained outcomes, not additional traffic.

`data.coverage` reports all-time **observed retained** first/last timestamps and
per-page bounds, independently of the requested window. Empty history has null
bounds. These are not verified deployment dates or proof of uninterrupted
collection. Earlier collection tracked home and authentication pages only.
The expanded collector's exact production activation timestamp was not recorded;
do not invent one or backfill unobserved academies, training or interactive views.

`data.reporting.filters` discloses scope and counting rules. All retained traffic
in the window is included; there is no reliable historical bot/staff/synthetic
exclusion. Current browser collection counts supported initial loads and SPA
path changes, including reload/back, but not query/fragment-only changes. It
excludes admin/profile/security/support/API routes. Blocking, rate limits and
network/JavaScript failures can omit observations. Deletion and late arrivals
can revise historical snapshots.

No new browser identifier, cookie, duration tracking, database schema or historical
estimate was introduced for version 3. Orion's endpoint changes do not update
the central website's polling or UI automatically.

Central consumers should accept new page keys dynamically rather than hard-code
homepage/signup. Read `activity` separately from `totalVisits`: one page view can
produce multiple actions, and actions are not unique people. Labels and event
definitions are in `shared/traffic.ts`.

**Orion does not push this data.** The central app must poll this endpoint with
its existing key. New pages appear in existing `byPage` automatically, but central
UI changes may be needed to display new labels, sections and activity totals.
Orion cannot control that app's polling schedule, cache or UI.

## Meaning and limits

- `signup` is the legacy authentication-page key, not successful registration.
- Accounts, assessments, enrollments, lesson completions, saved interactive
  records and generated starters are derived from currently retained records
  and original timestamps. Deletions can reduce historical totals.
- Assessment imports and proxy assessments and Router demo items are excluded.
- Browser events count interactive starts/results, shares, exports and local
  Router saves. They start when this version is deployed, may be blocked, and
  are not an authoritative conversion funnel.
- Refreshing or navigating back counts another page view. Visitors are not
  unique people.
- Variable assessment/item IDs, query strings, fragments, answers, request text
  and contact details are never sent by the new page/activity collectors.
  New visit referrers retain origin only; historical referrers are unchanged.
- Admin date controls mean inclusive Pacific calendar days. The portal preserves
  its existing inclusive exact ISO timestamps and UTC daily visit buckets.
  Activity daily buckets are Pacific and are identified separately.
- Admin page/device/country/browser filters apply to visits only; date filters
  apply to visits and activity.

The new `traffic_events` table is described by the Drizzle schema. Apply the
development schema with the normal `npm run db:push` flow. For Replit-managed
production, publish applies the development schema diff; do not run production
DDL or add startup migrations.
