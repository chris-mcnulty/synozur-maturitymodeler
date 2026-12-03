import { escapeHtml } from "./interactive-public-content";
import { PUBLIC_SITE_ORIGIN } from "@shared/site";

const origin = PUBLIC_SITE_ORIGIN;
export interface PublicPage {
  path: string;
  title: string;
  description: string;
  body: string;
  indexable?: boolean;
  image?: { path: string; type: string; width: number; height: number; alt: string };
}

/** Common initial HTML for public readers; never interpolate request data into it. */
export function applyPublicPageDocument(html: string, page: PublicPage): string {
  const canonical = `${origin}${page.path}`;
  const image = page.image ?? {
    path: "/og-image.jpg", type: "image/jpeg", width: 1024, height: 1024, alt: "Orion by Synozur",
  };
  let result = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(page.title)}</title>`);
  const tags: Array<[string, string, string]> = [
    ["name", "description", page.description],
    ["property", "og:type", "website"],
    ["property", "og:url", canonical],
    ["property", "og:site_name", "Orion by Synozur"],
    ["property", "og:title", page.title],
    ["property", "og:description", page.description],
    ["property", "og:image", `${origin}${image.path}`],
    ["property", "og:image:secure_url", `${origin}${image.path}`],
    ["property", "og:image:type", image.type],
    ["property", "og:image:width", String(image.width)],
    ["property", "og:image:height", String(image.height)],
    ["property", "og:image:alt", image.alt],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:url", canonical],
    ["name", "twitter:title", page.title],
    ["name", "twitter:description", page.description],
    ["name", "twitter:image", `${origin}${image.path}`],
    ["name", "twitter:image:alt", image.alt],
    ["name", "robots", page.indexable === false ? "noindex, nofollow" : "index, follow"],
  ];
  for (const [attribute, key, value] of tags) {
    const existing = new RegExp(`<meta\\b(?=[^>]*\\b${attribute}=["']${key}["'])[^>]*>`, "gi");
    result = result.replace(existing, "");
    // Callback replacement keeps literal '$&' in authored text from becoming template HTML.
    result = result.replace(/<\/head>/i, () => `    <meta ${attribute}="${key}" content="${escapeHtml(value)}" />\n  </head>`);
  }
  result = result.replace(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi, "");
  result = result.replace(/<\/head>/i, () => `    <link rel="canonical" href="${escapeHtml(canonical)}" />\n  </head>`);
  return result.replace(/(<div\s+id=["']root["']\s*>)[\s\S]*?(<\/div>)/i,
    (_match, open, close) => `${open}${page.body}${close}`);
}
