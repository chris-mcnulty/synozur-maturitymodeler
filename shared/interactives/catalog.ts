import { z } from "zod";
import type { InteractiveDefinition } from "./registry";

export const interactiveSettingsInput = z.object({
  status: z.enum(["draft", "published", "disabled"]),
  audience: z.enum(["everyone", "signed_in", "selected_tenants"]),
  tenantIds: z.array(z.string().min(1).max(100)).max(1000),
  featured: z.boolean(),
  sortOrder: z.number().int().min(0).max(10000),
  title: z.string().trim().min(1).max(160).nullable(),
  description: z.string().trim().min(1).max(1200).nullable(),
}).strict().superRefine((value, ctx) => {
  if (value.audience === "selected_tenants" && !value.tenantIds.length) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["tenantIds"], message: "Choose at least one tenant." });
  }
});

export type InteractiveSettings = z.infer<typeof interactiveSettingsInput>;
export type AccessReason = "allowed" | "admin_preview" | "sign_in_required" | "not_available" | "tenant_restricted";
export interface InteractiveAccess { allowed: boolean; reason: AccessReason }
export interface CatalogEntry extends Omit<InteractiveSettings, "title" | "description">, InteractiveAccess {
  slug: string;
  path: string;
  title: string;
  description: string;
  titleOverride: string | null;
  descriptionOverride: string | null;
}
export interface InteractiveViewer { id: string; role?: string; tenantId?: string | null }

export function defaultInteractiveSettings(): InteractiveSettings {
  return { status: "published", audience: "everyone", tenantIds: [], featured: true,
    sortOrder: 0, title: null, description: null };
}

export function evaluateInteractiveAccess(settings: InteractiveSettings, viewer?: InteractiveViewer | null): InteractiveAccess {
  if (viewer?.role === "global_admin") {
    return { allowed: true, reason: settings.status !== "published" || settings.audience !== "everyone" ? "admin_preview" : "allowed" };
  }
  if (settings.status !== "published") return { allowed: false, reason: "not_available" };
  if (settings.audience === "everyone") return { allowed: true, reason: "allowed" };
  if (!viewer) return { allowed: false, reason: "sign_in_required" };
  if (settings.audience === "signed_in") return { allowed: true, reason: "allowed" };
  return viewer.tenantId && settings.tenantIds.includes(viewer.tenantId)
    ? { allowed: true, reason: "allowed" } : { allowed: false, reason: "tenant_restricted" };
}

export function catalogEntry(definition: InteractiveDefinition, settings: InteractiveSettings, viewer?: InteractiveViewer | null): CatalogEntry {
  return { ...settings, slug: definition.slug, path: definition.path,
    title: settings.title ?? definition.shortName, description: settings.description ?? definition.description,
    titleOverride: settings.title, descriptionOverride: settings.description,
    ...evaluateInteractiveAccess(settings, viewer) };
}
