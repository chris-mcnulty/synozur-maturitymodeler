import type { Express, Request, Response, NextFunction } from "express";
import { inArray, asc } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { ensureGlobalAdmin } from "../auth";
import { interactiveConfigurations, tenants } from "@shared/schema";
import { getInteractive } from "@shared/interactives/registry";
import { interactiveSettingsInput, type InteractiveViewer } from "@shared/interactives/catalog";
import { getCatalogEntry, listCatalog } from "../services/interactives/catalog-service";

function viewer(req: Request): InteractiveViewer | null {
  return req.isAuthenticated() ? req.user as InteractiveViewer : null;
}
function failed(res: Response, error: unknown) {
  if (error instanceof z.ZodError) return res.status(400).json({ error: "Invalid interactive settings.", details: error.issues });
  console.error("[interactive-catalog]", error);
  return res.status(503).json({ error: "Interactive availability could not be checked. Please try again." });
}

export function registerInteractiveCatalogRoutes(app: Express) {
  app.get("/api/interactives/catalog", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try { res.json({ interactives: await listCatalog(viewer(req)) }); }
    catch (error) { failed(res, error); }
  });
  app.get("/api/interactives/:slug/access", async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const entry = await getCatalogEntry(req.params.slug, viewer(req));
      if (!entry) return res.status(404).json({ error: "Interactive not found." });
      res.json({ allowed: entry.allowed, reason: entry.reason });
    } catch (error) { failed(res, error); }
  });
  app.get("/api/admin/interactives", ensureGlobalAdmin, async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const [interactives, tenantOptions] = await Promise.all([
        listCatalog(viewer(req), true),
        db.select({ id: tenants.id, name: tenants.name }).from(tenants).orderBy(asc(tenants.name)),
      ]);
      res.json({ interactives, tenants: tenantOptions });
    } catch (error) { failed(res, error); }
  });
  app.put("/api/admin/interactives/:slug", ensureGlobalAdmin, async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    try {
      const slug = req.params.slug;
      if (!getInteractive(slug)) return res.status(404).json({ error: "Interactive not found." });
      const input = interactiveSettingsInput.parse(req.body);
      const tenantIds = input.audience === "selected_tenants" ? [...new Set(input.tenantIds)] : [];
      if (tenantIds.length) {
        const known = await db.select({ id: tenants.id }).from(tenants).where(inArray(tenants.id, tenantIds));
        if (known.length !== tenantIds.length) return res.status(400).json({ error: "One or more selected tenants no longer exist." });
      }
      const values = { ...input, tenantIds, updatedAt: new Date(), updatedBy: viewer(req)!.id };
      await db.insert(interactiveConfigurations).values({ slug, ...values })
        .onConflictDoUpdate({ target: interactiveConfigurations.slug, set: values });
      res.json(await getCatalogEntry(slug, viewer(req)));
    } catch (error) { failed(res, error); }
  });
}

/** Applied ahead of all interactive item, export, AI and starter endpoints. */
export async function ensureInteractiveAccess(req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const entry = await getCatalogEntry(req.params.slug, viewer(req));
    if (!entry) return res.status(404).json({ error: "Interactive not found." });
    if (!entry.allowed) {
      const code = entry.reason === "sign_in_required" ? 401 : entry.reason === "tenant_restricted" ? 403 : 404;
      return res.status(code).json({ error: "This interactive is not available to your account.", reason: entry.reason });
    }
    next();
  } catch (error) { failed(res, error); }
}
