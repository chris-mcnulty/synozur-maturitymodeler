// Code-level registry of Orion "interactives": decision tools that are not
// assessments. Adding a new interactive means adding an entry here, a payload
// validator in the server interactive registry, and its page component.

import { content as judgmentContent } from "./judgment-boundary/config";

export interface InteractiveDefinition {
  slug: string;
  name: string;
  shortName: string;
  description: string;
  path: string;
}

export const INTERACTIVES: InteractiveDefinition[] = [
  {
    slug: "automation-router",
    name: "Automation Router: Prompt, Skill, Cowork Task, or Agent?",
    shortName: "Automation Router",
    description:
      "Decide how a Microsoft 365 Copilot automation request should be built. Score four signals and get a route, the reason for it, and what would change the answer.",
    path: "/interactives/automation-router",
  },
  {
    slug: "judgment-boundary",
    name: judgmentContent.copy.name,
    shortName: judgmentContent.copy.shortName,
    description: judgmentContent.copy.description,
    path: "/finops/judgment-boundary",
  },
];

export const INTERACTIVE_SLUGS = INTERACTIVES.map((i) => i.slug);

export function getInteractive(slug: string): InteractiveDefinition | undefined {
  return INTERACTIVES.find((i) => i.slug === slug);
}

/** Full-screen interactive views (presentation, printable cards) render without the site header. */
export function isFullScreenInteractivePath(location: string): boolean {
  return /^\/interactives\/[^/]+\/(present|card)(\/|$)/.test(location);
}
