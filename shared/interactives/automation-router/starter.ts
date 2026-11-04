import { z } from "zod";

export const starterLocale = z.enum(["en", "es", "fr", "de", "ar"]);
const short = z.string().trim().min(1).max(1500);
export const starterOutputSchema = z.object({
  route: z.enum(["prompt", "cowork", "skill", "agent", "do_not_automate"]),
  headline: short,
  why: z.string().trim().min(1).max(1000),
  where_to_build: short,
  before_you_start: z.array(short).max(3),
  starter: z.object({
    type: z.enum(["prompt", "cowork_task", "skill_request", "agent_brief", "stop_alternative"]),
    title: short,
    text: z.string().trim().min(1).max(6500),
  }).strict(),
  first_experiment: z.object({ do: short, success_looks_like: short }).strict(),
  watch_for: z.object({ climb_if: short, step_down_if: short }).strict(),
  governance_notes: z.array(short).max(10),
  flags: z.array(z.string().max(150)).max(10),
  gut_check: z.string().max(1000),
  sources: z.array(z.string().max(500)).max(12),
}).strict();
export type StarterOutput = z.infer<typeof starterOutputSchema>;

export const STARTER_TYPES = {
  prompt: "prompt", cowork: "cowork_task", skill: "skill_request",
  agent: "agent_brief", do_not_automate: "stop_alternative",
} as const;

export function unresolvedReferenceCount(content: string): number {
  // Starter templates intentionally contain [date] and other user-fillable
  // brackets. Only unresolved platform/source metadata blocks activation.
  return content.split("\n")
    .filter((line) => /^\s*\|/.test(line) || /^\s*(?:Status|Source|Last verified)\s*:/i.test(line))
    .reduce((count, line) => count + [...line.matchAll(/\[(?:verify|link|date)\]/gi)].length, 0);
}

export function guideWarnings(content: string): string[] {
  const warnings: string[] = [];
  if (unresolvedReferenceCount(content)) warnings.push("Replace unresolved [verify], [link] and [date] markers in the platform/source reference table before activation. User-fillable starter placeholders may remain.");
  if (!/^#{1,3}\s+/m.test(content)) warnings.push("Include Markdown section headings so the guide can be referenced.");
  return warnings;
}
