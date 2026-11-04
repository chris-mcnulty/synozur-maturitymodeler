// Compare complete references, not substrings, and don't mistake sentence or
// Markdown punctuation for part of a URL. Never include rejected URLs in logs.
function urlsIn(text: string): string[] {
  return (text.match(/https?:\/\/[^\s"<>\\`)\]}|]+/g) ?? []).map((url) =>
    url.replace(/[.,;:!?*]+$/, ""));
}

function canonicalUrl(url: string): string {
  try { return new URL(url).href; } catch { return url; }
}

export function guideUrls(content: string): Set<string> {
  return new Set(urlsIn(content).map(canonicalUrl));
}

export function isGuideUrl(source: string, allowed: Set<string>): boolean {
  const urls = urlsIn(source);
  return urls.length === 1 && /^https?:\/\/\S+$/.test(source) &&
    allowed.has(canonicalUrl(urls[0]));
}

export class StarterLinkError extends Error {
  constructor() { super("The generated starter contained a URL absent from the grounding guide."); }
}

export function assertGroundedStarterLinks(output: unknown, allowed: Set<string>): void {
  if (typeof output === "string") {
    if (urlsIn(output).some((url) => !allowed.has(canonicalUrl(url)))) throw new StarterLinkError();
  } else if (Array.isArray(output)) {
    output.forEach((value) => assertGroundedStarterLinks(value, allowed));
  } else if (output && typeof output === "object") {
    Object.values(output).forEach((value) => assertGroundedStarterLinks(value, allowed));
  }
}

export function starterRetryInstructions(error: unknown): string {
  if (error instanceof StarterLinkError) {
    return "The previous response failed URL grounding validation. Generate a corrected response. " +
      "Use ONLY complete URLs listed in reference_guide.allowed_source_urls. " +
      "Do not invent, infer, shorten, or extend URLs, including example endpoints. " +
      "If no listed URL is appropriate, use a product/service name or [approved service URL] " +
      "instead of an HTTP(S) link. A useful starter does not need a URL. " +
      "Keep sources to exact guide headings when no appropriate listed URL exists. " +
      "All route, governance, JSON schema and length rules still apply.";
  }
  return "The previous response could not be validated. Generate valid JSON matching every required " +
    "field and type, computed route, starter type, word limit and URL grounding rule. " +
    "Do not omit safety checks or change the computed route.";
}
