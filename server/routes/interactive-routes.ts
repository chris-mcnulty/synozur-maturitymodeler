import type { Express, Request, Response, NextFunction } from "express";
import { z, ZodError } from "zod";
import { ensureAuthenticated } from "../auth";
import { getServerInteractive, type ServerInteractive } from "../services/interactives/registry";
import {
  listItems,
  createItems,
  updateItem,
  deleteItem,
  clearItems,
  deleteDemoSet,
  loadDemoSet,
  InteractiveItemLimitError,
  MAX_BULK_ITEMS,
  MAX_ITEMS_PER_INTERACTIVE,
} from "../services/interactives/items-service";
import { suggestRouterScores, SuggestionFormatError } from "../services/interactives/automation-router-ai";
import { MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH } from "@shared/interactives/csv";
import { storage } from "../storage";
import { providerRegistry } from "../services/ai-providers/registry";
import { registerRouterStarterRoutes } from "./router-starter-routes";
import { ensureInteractiveAccess, registerInteractiveCatalogRoutes } from "./interactive-catalog-routes";

const titleSchema = z.string().trim().min(1, "Title is required").max(MAX_TITLE_LENGTH);
const descriptionSchema = z.string().trim().max(MAX_DESCRIPTION_LENGTH);

const itemInputSchema = z.object({
  title: titleSchema,
  description: descriptionSchema.default(""),
  payload: z.unknown(),
  demoSet: z.string().max(64).nullable().optional(),
});

const itemPatchSchema = z
  .object({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    payload: z.unknown().optional(),
  })
  .refine((v) => v.title !== undefined || v.description !== undefined || v.payload !== undefined, {
    message: "Nothing to update",
  });

const bulkSchema = z.object({
  items: z.array(itemInputSchema).min(1).max(MAX_BULK_ITEMS),
});

const suggestSchema = z.object({
  title: titleSchema,
  description: descriptionSchema.default(""),
  locale: z.enum(["en", "es", "fr", "de", "ar"]).default("en"),
});

type InteractiveRequest = Request & { interactive?: ServerInteractive };

function resolveInteractive(req: InteractiveRequest, res: Response, next: NextFunction) {
  const interactive = getServerInteractive(req.params.slug);
  if (!interactive) return res.status(404).json({ error: "Interactive not found" });
  req.interactive = interactive;
  next();
}

function userId(req: Request): string {
  return (req.user as any).id as string;
}

function sendError(res: Response, error: unknown, fallback: string) {
  if (error instanceof ZodError) {
    return res.status(400).json({ error: "Invalid data", details: error.issues.slice(0, 5) });
  }
  if (error instanceof InteractiveItemLimitError) {
    return res.status(409).json({ error: error.message });
  }
  console.error(`[interactives] ${fallback}:`, error);
  return res.status(500).json({ error: fallback });
}

function demoSetAllowed(interactive: ServerInteractive, demoSet: string | null | undefined): boolean {
  return !demoSet || Object.prototype.hasOwnProperty.call(interactive.demoSets, demoSet);
}

// Simple per-user, per-hour cap on AI suggestions to bound provider cost.
const SUGGEST_LIMIT_PER_HOUR = 30;
const suggestCalls = new Map<string, number[]>();
function takeSuggestToken(id: string): boolean {
  const now = Date.now();
  const recent = (suggestCalls.get(id) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  if (recent.length >= SUGGEST_LIMIT_PER_HOUR) {
    suggestCalls.set(id, recent);
    return false;
  }
  recent.push(now);
  suggestCalls.set(id, recent);
  return true;
}

export function registerInteractiveRoutes(app: Express) {
  registerInteractiveCatalogRoutes(app);
  app.use("/api/interactives/:slug", ensureInteractiveAccess);
  registerRouterStarterRoutes(app);
  const base = "/api/interactives/:slug";

  app.get(`${base}/items`, ensureAuthenticated, resolveInteractive, async (req: InteractiveRequest, res) => {
    try {
      res.json(await listItems(userId(req), req.interactive!.slug));
    } catch (error) {
      sendError(res, error, "Failed to load items");
    }
  });

  app.post(`${base}/items`, ensureAuthenticated, resolveInteractive, async (req: InteractiveRequest, res) => {
    try {
      const input = itemInputSchema.parse(req.body);
      if (!demoSetAllowed(req.interactive!, input.demoSet)) {
        return res.status(400).json({ error: "Unknown sample set" });
      }
      const [item] = await createItems(userId(req), req.interactive!, [input]);
      res.status(201).json(item);
    } catch (error) {
      sendError(res, error, "Failed to save item");
    }
  });

  app.post(`${base}/items/bulk`, ensureAuthenticated, resolveInteractive, async (req: InteractiveRequest, res) => {
    try {
      const { items } = bulkSchema.parse(req.body);
      if (items.some((i) => !demoSetAllowed(req.interactive!, i.demoSet))) {
        return res.status(400).json({ error: "Unknown sample set" });
      }
      const created = await createItems(userId(req), req.interactive!, items);
      res.status(201).json(created);
    } catch (error) {
      sendError(res, error, "Failed to import items");
    }
  });

  app.patch(`${base}/items/:id`, ensureAuthenticated, resolveInteractive, async (req: InteractiveRequest, res) => {
    try {
      const patch = itemPatchSchema.parse(req.body);
      const item = await updateItem(userId(req), req.interactive!, req.params.id, patch);
      if (!item) return res.status(404).json({ error: "Item not found" });
      res.json(item);
    } catch (error) {
      sendError(res, error, "Failed to update item");
    }
  });

  app.delete(`${base}/items`, ensureAuthenticated, resolveInteractive, async (req: InteractiveRequest, res) => {
    try {
      const { ids } = z.object({
        confirm: z.literal(true),
        ids: z.array(z.string().min(1).max(128)).min(1).max(MAX_ITEMS_PER_INTERACTIVE),
      }).strict().parse(req.body);
      res.json({ removed: await clearItems(userId(req), req.interactive!.slug, ids) });
    } catch (error) {
      sendError(res, error, "Failed to clear backlog");
    }
  });

  app.delete(`${base}/items/:id`, ensureAuthenticated, resolveInteractive, async (req: InteractiveRequest, res) => {
    try {
      const deleted = await deleteItem(userId(req), req.interactive!.slug, req.params.id);
      if (!deleted) return res.status(404).json({ error: "Item not found" });
      res.json({ success: true });
    } catch (error) {
      sendError(res, error, "Failed to delete item");
    }
  });

  app.post(`${base}/demo-sets/:demoSet`, ensureAuthenticated, resolveInteractive, async (req: InteractiveRequest, res) => {
    try {
      if (!req.interactive!.demoSets[req.params.demoSet]) {
        return res.status(404).json({ error: "Sample set not found" });
      }
      const items = await loadDemoSet(userId(req), req.interactive!, req.params.demoSet);
      res.status(201).json(items);
    } catch (error) {
      sendError(res, error, "Failed to load sample set");
    }
  });

  app.delete(`${base}/demo-sets/:demoSet`, ensureAuthenticated, resolveInteractive, async (req: InteractiveRequest, res) => {
    try {
      if (!req.interactive!.demoSets[req.params.demoSet]) {
        return res.status(404).json({ error: "Sample set not found" });
      }
      const removed = await deleteDemoSet(userId(req), req.interactive!.slug, req.params.demoSet);
      res.json({ removed });
    } catch (error) {
      sendError(res, error, "Failed to remove sample set");
    }
  });

  // ---- Automation Router: AI "Suggest scores" (signed-in only) ----
  app.get("/api/interactives/automation-router/ai-status", (_req, res) => {
    const available = providerRegistry.getAllProvidersInfo().some((p) => p.isAvailable);
    res.json({ available });
  });

  app.post("/api/interactives/automation-router/suggest", ensureAuthenticated, async (req, res) => {
    try {
      const { title, description, locale } = suggestSchema.parse(req.body);
      const id = userId(req);
      if (!takeSuggestToken(id)) {
        return res.status(429).json({ error: "You've used AI suggestions a lot this hour. Try again later or score it yourself." });
      }
      const suggestion = await suggestRouterScores(title, description, locale);
      const config = await providerRegistry.getActiveConfig().catch(() => null);
      storage
        .createAiUsageLog({
          userId: id,
          modelName: config?.modelId || "unknown",
          operation: "automation_router_suggest",
          estimatedCost: 1,
        })
        .catch((err) => console.error("[interactives] usage log failed:", err?.message));
      res.json(suggestion);
    } catch (error) {
      if (error instanceof SuggestionFormatError) {
        return res.status(502).json({ error: "The AI returned an answer we couldn't use. Try again or score it yourself." });
      }
      if (error instanceof ZodError) {
        return res.status(400).json({ error: "Add a title before asking for suggestions." });
      }
      console.error("[interactives] suggest failed:", error);
      res.status(503).json({ error: "AI suggestions are unavailable right now. You can still score the request yourself." });
    }
  });
}
