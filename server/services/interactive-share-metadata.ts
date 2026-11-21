// Public tool metadata only. Never derive previews from saved requests, query
// strings, signed-in users or generated starters.
import { defaultPublicDescriptions, interactivePublicBody, type PublicInteractive } from "./interactive-public-content";
import { applyPublicPageDocument } from "./public-page-document";

const routerPath = "/interactives/automation-router";
const title = "Prompt, Cowork Task, Skill—or Agent? | Orion Automation Router";
const description = "Find the right approach for your automation idea. Get your route free, then sign in for a personalized build starter.";
const imageAlt = "Orion Automation Router: choose Prompt, Cowork Task, Skill or Agent, with a separate governance Stop check.";

export function hasInteractiveShareMetadata(url: string): boolean {
  const path = url.split(/[?#]/, 1)[0].replace(/\/$/, "");
  return ["/interactives", routerPath, "/finops/judgment-boundary"].includes(path);
}

/** Decorate the actual SPA document for visitors and non-JavaScript crawlers alike. */
export function applyInteractiveShareMetadata(html: string, url: string, tools: PublicInteractive[] = defaultPublicDescriptions): string {
  if (!hasInteractiveShareMetadata(url)) return html;
  const path = url.split(/[?#]/, 1)[0].replace(/\/$/, "");
  const tool = tools.find(entry => entry.path === path);
  const unavailable = path !== "/interactives" && !tool;
  const isRouter = path === routerPath && !unavailable;
  const pageTitle = unavailable ? "Interactive unavailable | Orion"
    : path === "/interactives" ? "AI Decision Tools and Interactives | Orion by Synozur"
    : isRouter && tool?.title === "Automation Router" ? title : `${tool!.title} | Orion by Synozur`;
  const pageDescription = unavailable ? "Browse the public decision tools in Orion Interactives."
    : path === "/interactives" ? "Explore Orion decision tools for responsible AI, Microsoft 365 automation and business ownership. Find a practical next step."
    : isRouter ? `${tool!.description} ${description}` : tool!.description;
  // Real initial body content, not noscript-only text or user-agent-specific cloaking.
  // createRoot replaces this overview with the existing app when JavaScript starts.
  return applyPublicPageDocument(html, {
    path, title: pageTitle, description: pageDescription, indexable: !unavailable,
    body: interactivePublicBody(path, tools),
    image: isRouter ? {path: "/social/automation-router-v1.png",type:"image/png",width:1200,height:630,alt:imageAlt} : undefined,
  });
}
