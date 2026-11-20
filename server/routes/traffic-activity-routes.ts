import type { Express, Request, Response } from "express";
import { z } from "zod";
import { ensureAnyAdmin } from "../auth";
import { db } from "../db";
import { trafficEvents } from "@shared/schema";
import { BROWSER_ACTIVITY_EVENTS } from "@shared/traffic";
import { getTrafficActivity, parseTrafficDates } from "../services/traffic-reporting";

export const browserActivitySchema = z.object({
  id: z.string().uuid(),
  event: z.enum(BROWSER_ACTIVITY_EVENTS),
  resourceId: z.enum(["automation-router", "judgment-boundary"]),
}).strict().refine(value => !value.event.startsWith("router_") || value.resourceId === "automation-router");

// Short-lived, bounded IP buckets protect both anonymous ingestion routes.
// No identifier from this limiter is persisted in the activity table.
const buckets = new Map<string, { count: number; reset: number }>();
export function allowTrafficRequest(req: Request, res: Response): boolean {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [key, value] of buckets) if (value.reset <= now) buckets.delete(key);
    if (buckets.size > 5000) {
      res.status(429).json({ error: "Traffic reporting is busy" });
      return false;
    }
  }
  const key = req.ip ?? req.socket.remoteAddress ?? "unknown";
  const previous = buckets.get(key);
  const bucket = previous && previous.reset > now ? previous : { count: 0, reset: now + 60000 };
  buckets.set(key, bucket);
  bucket.count++;
  if (bucket.count > 180) {
    res.status(429).json({ error: "Too many reporting requests" });
    return false;
  }
  return true;
}

export function registerTrafficActivityRoutes(app: Express) {
  app.post("/api/traffic/activity", async (req, res) => {
    if (!allowTrafficRequest(req, res)) return;
    const parsed = browserActivitySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid activity" });
    try {
      await db.insert(trafficEvents).values(parsed.data).onConflictDoNothing();
      res.status(202).json({ success: true });
    } catch {
      console.error("[traffic] Activity recording failed");
      res.status(503).json({ error: "Activity recording unavailable" });
    }
  });
  app.get("/api/traffic/activity", ensureAnyAdmin, async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    const dates = parseTrafficDates(req.query.dateFrom, req.query.dateTo);
    if (!dates) return res.status(400).json({ error: "Invalid date range" });
    try {
      res.json(await getTrafficActivity(dates.from, dates.until));
    } catch {
      console.error("[traffic] Activity report failed");
      res.status(500).json({ error: "Failed to load activity report" });
    }
  });
}
