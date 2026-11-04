import { eq } from "drizzle-orm";
import { db } from "../../db";
import { interactiveConfigurations } from "@shared/schema";
import { INTERACTIVES, getInteractive } from "@shared/interactives/registry";
import { catalogEntry, defaultInteractiveSettings, interactiveSettingsInput,
  type InteractiveSettings, type InteractiveViewer } from "@shared/interactives/catalog";

function settings(row?: typeof interactiveConfigurations.$inferSelect): InteractiveSettings {
  if (!row) return defaultInteractiveSettings();
  // Invalid stored policies fail explicitly instead of reverting to public.
  return interactiveSettingsInput.parse({
    status: row.status, audience: row.audience, tenantIds: row.tenantIds,
    featured: row.featured, sortOrder: row.sortOrder, title: row.title, description: row.description,
  });
}

export async function getCatalogEntry(slug: string, viewer?: InteractiveViewer | null) {
  const definition = getInteractive(slug);
  if (!definition) return null;
  const [row] = await db.select().from(interactiveConfigurations).where(eq(interactiveConfigurations.slug, slug)).limit(1);
  return catalogEntry(definition, settings(row), viewer);
}

export async function listCatalog(viewer?: InteractiveViewer | null, admin = false) {
  const rows = await db.select().from(interactiveConfigurations);
  return INTERACTIVES.map((definition) => catalogEntry(definition,
    settings(rows.find((r) => r.slug === definition.slug)), viewer))
    .filter((entry) => admin || entry.allowed ||
      (entry.status === "published" && entry.audience === "signed_in" && entry.reason === "sign_in_required"))
    // Never expose other tenants' identifiers on the learner/public endpoint.
    .map((entry) => admin ? entry : { ...entry, tenantIds: [] })
    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));
}
