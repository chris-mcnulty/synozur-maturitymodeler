// Public tool metadata only. Never derive previews from saved requests, query
// strings, signed-in users or generated starters.
const origin = "https://models.synozur.com";
const routerPath = "/interactives/automation-router";
const title = "Prompt, Cowork Task, Skill—or Agent? | Orion Automation Router";
const description = "Find the right approach for your automation idea. Get your route free, then sign in for a personalized build starter.";
const image = `${origin}/social/automation-router-v1.png`;
const imageAlt = "Orion Automation Router: choose Prompt, Cowork Task, Skill or Agent, with a separate governance Stop check.";

export function hasInteractiveShareMetadata(url: string): boolean {
  return url.split("?")[0].replace(/\/$/, "") === routerPath;
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Decorate the actual SPA document for visitors and non-JavaScript crawlers alike. */
export function applyInteractiveShareMetadata(html: string, url: string): string {
  if (!hasInteractiveShareMetadata(url)) return html;
  const canonical = `${origin}${routerPath}`;
  let result = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
  const tags: Array<[string, string, string]> = [
    ["name", "description", description],
    ["property", "og:type", "website"],
    ["property", "og:url", canonical],
    ["property", "og:site_name", "Orion by Synozur"],
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:image", image],
    ["property", "og:image:secure_url", image],
    ["property", "og:image:type", "image/png"],
    ["property", "og:image:width", "1200"],
    ["property", "og:image:height", "630"],
    ["property", "og:image:alt", imageAlt],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:url", canonical],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", image],
    ["name", "twitter:image:alt", imageAlt],
  ];
  for (const [attribute, key, value] of tags) {
    const existing = new RegExp(`<meta\\b(?=[^>]*\\b${attribute}=["']${key}["'])[^>]*>`, "gi");
    result = result.replace(existing, "");
    result = result.replace(/<\/head>/i, `    <meta ${attribute}="${key}" content="${escapeAttribute(value)}" />\n  </head>`);
  }
  result = result.replace(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi, "");
  return result.replace(/<\/head>/i, `    <link rel="canonical" href="${canonical}" />\n  </head>`);
}
