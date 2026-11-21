import { INTERACTIVES } from "@shared/interactives/registry";
import {
  SIGNAL_KEYS, SIGNALS, RUNGS, RUNG_DEFS, CORE_PRINCIPLE,
  DO_NOT_AUTOMATE_LABEL, GOVERNANCE_QUESTIONS,
} from "@shared/interactives/automation-router/content";
import { content as judgmentContent } from "@shared/interactives/judgment-boundary/config";

export type PublicInteractive = { slug: string; title: string; description: string; path: string };
export const defaultPublicDescriptions: PublicInteractive[] = INTERACTIVES.map(tool => ({
  slug: tool.slug, title: tool.shortName, description: tool.description, path: tool.path,
}));

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")
    .replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
const paragraph = (text: string) => `<p>${escapeHtml(text)}</p>`;
const list = (items: string[]) => `<ul>${items.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;

/** Public explanatory copy only: never render saved work, URL data or personalized output. */
export function interactivePublicBody(path: string, tools: PublicInteractive[]): string {
  if (path === "/interactives") {
    return `<main><h1>Orion Interactives</h1>
      ${paragraph("Practical decision tools for responsible AI and Microsoft 365 automation. Choose the question you want to answer, explore the tool and review your result.")}
      ${tools.map(tool => `<section><h2><a href="${escapeHtml(tool.path)}">${escapeHtml(tool.title)}</a></h2>
        ${paragraph(tool.description)}</section>`).join("") || paragraph("No public interactives are currently available.")}
      ${paragraph("These decision tools are separate from Orion maturity assessments. JavaScript is needed to use the interactive controls; this overview can be read without it.")}
      </main>`;
  }
  const tool = tools.find(entry => entry.path === path);
  if (!tool) return `<main><h1>Interactive unavailable</h1>${paragraph("This interactive is not currently available to the public.")}
    <a href="/interactives">Browse public interactives</a></main>`;
  const details = tool.slug === "automation-router"
    ? `<h2>Prompt, Cowork task, Skill or Agent?</h2>
      ${paragraph("Describe a Microsoft 365 Copilot automation request, then score four signals to choose how it should be built.")}
      <h2>The four routing signals</h2>
      ${list(SIGNAL_KEYS.map(key => `${SIGNALS[key].label}: ${SIGNALS[key].question}`))}
      <h2>Possible routes</h2>
      ${list(RUNGS.map(key => `${RUNG_DEFS[key].label}: ${RUNG_DEFS[key].description}`))}
      ${paragraph(CORE_PRINCIPLE)}
      <h2>A separate governance check</h2>
      ${list(Object.values(GOVERNANCE_QUESTIONS))}
      ${paragraph(`The governance check can return “${DO_NOT_AUTOMATE_LABEL}”. An Agent also needs a named accountable owner. A higher score is not automatically a better answer.`)}
      <h2>What you receive</h2>
      ${paragraph("A recommended route, the reasons for it and what would change the answer. You can compare your own initial judgment with the recommendation.")}
      <h2>How to start building</h2>
      ${paragraph("When this tool is publicly available, you can get a route without an account. Sign in, then choose Get started building to request a personalized build starter grounded in the administrator-managed guidance. Generation is a separate action, not a requirement for seeing your route.")}
      ${paragraph("JavaScript is needed for scoring and interactive controls. No private request, score, saved item or generated starter is included in this public description.")}`
    : `<h2>Define the boundary between AI and human judgment</h2>
      ${paragraph("Choose 3–6 business processes, define where AI works and identify accountable owners. Review six control decisions covering access, budgets, limits, services, models and agent spending authority.")}
      <h2>Judgment boundaries</h2>
      ${list(judgmentContent.boundaries.map(boundary => `${boundary.label}: ${boundary.definition}`))}
      <h2>Your AI Decision Record</h2>
      ${paragraph("Review the boundaries, ownership gaps and practical next actions in an AI Decision Record. This is a decision tool, not a maturity score or a calculation of financial savings.")}
      ${paragraph(judgmentContent.copy.privacy)}
      ${paragraph("JavaScript is needed to enter answers and generate your Decision Record. This public overview never includes answers or records encoded in a shared link.")}`;
  return `<main><nav><a href="/interactives">Orion Interactives</a></nav>
    <h1>${escapeHtml(tool.title)}</h1>${paragraph(tool.description)}${details}
    <p>Use is subject to Synozur's <a href="https://www.synozur.com/terms">Terms and Conditions</a>
    and <a href="https://www.synozur.com/privacy">Privacy Policy</a>.</p></main>`;
}
