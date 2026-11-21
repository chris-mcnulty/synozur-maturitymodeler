import { listCatalog } from "./interactives/catalog-service";
import { applyInteractiveShareMetadata, hasInteractiveShareMetadata } from "./interactive-share-metadata";

/** Always anonymous policy evaluation, even when the requesting browser is an admin. */
export async function publicInteractiveDocument(html: string, url: string): Promise<string> {
  if (!hasInteractiveShareMetadata(url)) return html;
  const entries = await listCatalog(null);
  const publicTools = entries.filter(tool =>
    tool.allowed && tool.status === "published" && tool.audience === "everyone");
  return applyInteractiveShareMetadata(html, url, publicTools);
}
