import type { Express, Request, Response } from "express";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { ensureAuthenticated, ensureGlobalAdmin } from "../auth";
import { knowledgeDocuments, interactiveGrounding } from "@shared/schema";
import { starterLocale, guideWarnings } from "@shared/interactives/automation-router/starter";
import { getItem } from "../services/interactives/items-service";
import { ROUTER_SLUG, StarterError, readStarter, generateStarter } from "../services/interactives/router-starter-service";
import { storage } from "../storage";

const guideInput = z.object({
  name: z.string().trim().min(1).max(160),
  versionLabel: z.string().trim().min(1).max(80),
  content: z.string().trim().min(100).max(120 * 1024),
}).strict();
const limiter = new Map<string, number[]>();
const inflight = new Set<string>();
function user(req: Request) { return (req.user as any).id as string; }
function failure(res: Response, error: unknown) {
  if (error instanceof StarterError) return res.status(error.status).json({ error: error.message });
  if (error instanceof z.ZodError) return res.status(400).json({ error: "Invalid data", details: error.issues.slice(0, 5) });
  console.error("[router-starter] request failed", error);
  return res.status(500).json({ error: "Could not complete this action. Please try again." });
}
const belongsToRouter = and(eq(knowledgeDocuments.scope, "interactive"), eq(knowledgeDocuments.interactiveSlug, ROUTER_SLUG));

export function registerRouterStarterRoutes(app: Express) {
  const admin = "/api/admin/interactives/automation-router/guides";
  app.get(admin, ensureGlobalAdmin, async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const documents = await db.select().from(knowledgeDocuments).where(belongsToRouter).orderBy(desc(knowledgeDocuments.uploadedAt));
      const [pointer] = await db.select().from(interactiveGrounding).where(eq(interactiveGrounding.slug, ROUTER_SLUG));
      res.json({ documents: documents.map((d) => ({ ...d, warnings: guideWarnings(d.content ?? "") })), activeId: pointer?.documentId ?? null,
        activatedAt: pointer?.activatedAt ?? null, activatedBy: pointer?.activatedBy ?? null });
    } catch (e) { failure(res, e); }
  });
  app.post(admin, ensureGlobalAdmin, async (req, res) => {
    try {
      const input = guideInput.parse(req.body);
      if (Buffer.byteLength(input.content, "utf8") > 120 * 1024) throw new StarterError(400, "Markdown must be no larger than 120 KB.");
      if (input.content.includes("\u0000")) throw new StarterError(400, "Upload a text Markdown file, not a binary file.");
      const [document] = await db.insert(knowledgeDocuments).values({
        ...input, fileUrl: "", fileType: "md", fileSize: Buffer.byteLength(input.content),
        scope: "interactive", interactiveSlug: ROUTER_SLUG, uploadedBy: user(req),
      }).returning();
      res.status(201).json({ ...document, warnings: guideWarnings(input.content) });
    } catch (e) { failure(res, e); }
  });
  app.post(`${admin}/:id/activate`, ensureGlobalAdmin, async (req, res) => {
    try {
      z.object({ reviewed: z.literal(true) }).strict().parse(req.body);
      const [doc] = await db.select().from(knowledgeDocuments).where(and(belongsToRouter, eq(knowledgeDocuments.id, req.params.id))).limit(1);
      if (!doc) throw new StarterError(404, "Guide not found.");
      const warnings = guideWarnings(doc.content ?? "");
      if (warnings.length) throw new StarterError(409, warnings.join(" "));
      await db.insert(interactiveGrounding).values({
        slug: ROUTER_SLUG, documentId: doc.id, activatedBy: user(req),
      }).onConflictDoUpdate({ target: interactiveGrounding.slug,
        set: { documentId: doc.id, activatedBy: user(req), activatedAt: new Date() } });
      res.json({ success: true, activeId: doc.id });
    } catch (e) { failure(res, e); }
  });
  app.get(`${admin}/:id/download`, ensureGlobalAdmin, async (req, res) => {
    try {
      const [doc] = await db.select().from(knowledgeDocuments).where(and(belongsToRouter, eq(knowledgeDocuments.id, req.params.id))).limit(1);
      if (!doc) throw new StarterError(404, "Guide not found.");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Disposition", `attachment; filename="automation-router-guide.md"`);
      res.type("text/markdown").send(doc.content);
    } catch (e) { failure(res, e); }
  });
  const base = "/api/interactives/automation-router/items/:id/starter";
  app.get(base, ensureAuthenticated, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const locale = starterLocale.parse(req.query.locale ?? "en");
      const item = await getItem(user(req), ROUTER_SLUG, req.params.id);
      if (!item) throw new StarterError(404, "Request not found.");
      res.json(await readStarter(item, locale));
    } catch (e) { failure(res, e); }
  });
  app.post(base, ensureAuthenticated, async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const id = user(req);
    const key = `${id}:${req.params.id}`;
    let acquired = false;
    try {
      const { locale } = z.object({ locale: starterLocale.default("en") }).strict().parse(req.body);
      const item = await getItem(id, ROUTER_SLUG, req.params.id);
      if (!item) throw new StarterError(404, "Request not found.");
      if (inflight.has(key)) throw new StarterError(409, "A starter is already being generated for this request.");
      const recent = (limiter.get(id) ?? []).filter((at) => Date.now() - at < 3600000);
      if (recent.length >= 15) throw new StarterError(429, "You've reached the hourly starter limit. Try again later.");
      limiter.set(id, [...recent, Date.now()]);
      inflight.add(key); acquired = true;
      const result = await generateStarter(item, locale);
      storage.createAiUsageLog({ userId: id, modelName: "azure-foundry", operation: "automation_router_starter", estimatedCost: 1 })
        .catch((e) => console.error("[router-starter] usage logging failed", e?.message));
      res.json(result);
    } catch (e) { failure(res, e); }
    finally { if (acquired) inflight.delete(key); }
  });
}
