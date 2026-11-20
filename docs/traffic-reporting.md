# Orion and Synozur central reporting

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

Version 2 adds:

- `reportingVersion: 2`
- `bySection: [{ section, count }]` for assessments, academies, training,
  interactives and account pages
- `activity: { totalEvents, byEvent, byResource, timeSeries, notes }`
  - `byEvent: [{ event, count, source }]`, where source is `record` or `browser`
  - `byResource: [{ resourceType, resourceId, count }]`
  - `timeSeries: [{ date, count }]`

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
