import { sql } from "drizzle-orm";
import { db } from "../db";

export interface ActivityRow {
  event: string;
  resourceType: string;
  resourceId: string;
  resourceName?: string;
  source: "record" | "browser";
  date: string;
  count: number;
}

export function summarizeActivity(rows: ActivityRow[]) {
  const events = new Map<string, { event: string; count: number; source: "record" | "browser" }>();
  const resources = new Map<string, { resourceType: string; resourceId: string; resourceName?: string; count: number; byEvent: Record<string, number> }>();
  const dates = new Map<string, number>();
  for (const row of rows) {
    const count = Number(row.count);
    const key = `${row.source}:${row.event}`;
    const existing = events.get(key) ?? { event: row.event, source: row.source, count: 0 };
    existing.count += count;
    events.set(key, existing);
    const resourceKey = `${row.resourceType}:${row.resourceId}`;
    const resource = resources.get(resourceKey) ?? { resourceType: row.resourceType, resourceId: row.resourceId, resourceName: row.resourceName, count: 0, byEvent: {} };
    resource.count += count;
    resource.byEvent[row.event] = (resource.byEvent[row.event] ?? 0) + count;
    resources.set(resourceKey, resource);
    dates.set(row.date, (dates.get(row.date) ?? 0) + count);
  }
  return {
    totalEvents: [...events.values()].reduce((sum, row) => sum + row.count, 0),
    byEvent: [...events.values()].sort((a, b) => b.count - a.count),
    byResource: [...resources.values()].sort((a, b) => b.count - a.count),
    timeSeries: [...dates].map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date)),
    notes: [
      "Activity counts are actions and persisted records, not unique people or conversion rates.",
      "Record counts use currently retained data and original timestamps; deleted records disappear. Imported and proxy assessments and Router demo items are excluded.",
      "Browser actions are anonymous, may be blocked by browsers, and are available only from deployment of expanded tracking.",
      "Dates apply to visits and activity. Page, country, device and browser filters apply only to visits.",
    ],
  };
}

/** UTC half-open interval, shared by Admin and Galaxy; aggregation stays in PostgreSQL. */
export async function getTrafficActivity(from: Date, until: Date) {
  const result = await db.execute(sql`
    WITH activity AS (
      SELECT 'registration_completed' AS event, 'account' AS "resourceType", 'accounts' AS "resourceId",
        created_at AS at, 'record' AS source FROM users
      UNION ALL SELECT 'assessment_started', 'model', model_id, started_at, 'record'
        FROM assessments WHERE import_batch_id IS NULL AND is_proxy = false
      UNION ALL SELECT 'assessment_completed', 'model', model_id, completed_at, 'record'
        FROM assessments WHERE import_batch_id IS NULL AND is_proxy = false AND status = 'completed'
      UNION ALL SELECT 'course_enrolled', 'course', course_id, enrolled_at, 'record' FROM course_enrollments
      UNION ALL SELECT 'course_started', 'course', course_id, started_at, 'record' FROM course_enrollments
      UNION ALL SELECT 'course_completed', 'course', course_id, completed_at, 'record'
        FROM course_enrollments WHERE status = 'completed'
      UNION ALL SELECT 'lesson_completed', 'course', e.course_id, p.completed_at, 'record'
        FROM lesson_progress p JOIN course_enrollments e ON e.id = p.enrollment_id WHERE p.status = 'completed'
      UNION ALL SELECT 'interactive_saved', 'interactive', interactive_slug, created_at, 'record'
        FROM interactive_items WHERE demo_set IS NULL
      UNION ALL SELECT 'interactive_saved', 'interactive', 'judgment-boundary', created_at, 'record'
        FROM finops_jb_sessions
      UNION ALL SELECT 'starter_generated', 'interactive', 'automation-router', s.created_at, 'record'
        FROM interactive_starter_plans s JOIN interactive_items i ON i.id = s.item_id WHERE i.demo_set IS NULL
      UNION ALL SELECT event, 'interactive', resource_id, occurred_at, 'browser' FROM traffic_events
    ), grouped AS (
    SELECT event, "resourceType", "resourceId", source,
      to_char(at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Los_Angeles', 'YYYY-MM-DD') AS date,
      count(*)::integer AS count
    FROM activity WHERE at >= ${from.toISOString()}::timestamp AND at < ${until.toISOString()}::timestamp
    GROUP BY event, "resourceType", "resourceId", source, date
    )
    SELECT grouped.*, coalesce(m.name, c.title,
      CASE WHEN "resourceId" = 'automation-router' THEN 'Automation Router'
           WHEN "resourceId" = 'judgment-boundary' THEN 'Who Decides?'
           WHEN "resourceType" = 'account' THEN 'Accounts' ELSE "resourceId" END) AS "resourceName"
    FROM grouped
    LEFT JOIN models m ON "resourceType" = 'model' AND m.id = "resourceId"
    LEFT JOIN courses c ON "resourceType" = 'course' AND c.id = "resourceId"
  `);
  return summarizeActivity(result.rows as unknown as ActivityRow[]);
}

/** HTML date controls select calendar days in the reporting timezone, including DST. */
export function parseTrafficDates(dateFrom: unknown, dateTo: unknown): { from: Date; until: Date } | null {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  function pacificMidnight(value: string): Date {
    const utc = new Date(`${value}T00:00:00Z`);
    const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", hourCycle: "h23" }).format(utc));
    return new Date(+utc + (24 - hour) * 3600000);
  }
  const now = new Date();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const fromValue = typeof dateFrom === "string" && dateFrom ? dateFrom : new Date(+now - 30 * 86400000).toISOString().slice(0, 10);
  const toValue = typeof dateTo === "string" && dateTo ? dateTo : today;
  if (!day.test(fromValue) || !day.test(toValue)) return null;
  const fromUtc = new Date(`${fromValue}T00:00:00Z`);
  const toUtc = new Date(`${toValue}T00:00:00Z`);
  if (!Number.isFinite(+fromUtc) || !Number.isFinite(+toUtc) ||
      fromUtc.toISOString().slice(0, 10) !== fromValue || toUtc.toISOString().slice(0, 10) !== toValue) return null;
  const from = pacificMidnight(fromValue);
  const until = pacificMidnight(new Date(+toUtc + 86400000).toISOString().slice(0, 10));
  return +from < +until ? { from, until } : null;
}
