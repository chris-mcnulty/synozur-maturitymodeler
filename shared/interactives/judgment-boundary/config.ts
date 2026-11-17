import { z } from "zod";
import source from "./content.json";
import archivedSources from "./versions.json";

const text = z.string().min(1).max(4000);
const id = z.string().regex(/^[a-z][a-z0-9-]*$/).max(64);
const choice = z.object({ id, label: text }).strict();
const condition = z.object({
  boundary: z.array(id).min(1).optional(), investment: z.array(id).min(1).optional(),
  owner: z.array(id).min(1).optional(), baseline: z.array(id).min(1).optional(),
}).strict().refine(v => Object.keys(v).length > 0);
export const httpDestination = z.string().url().refine(value => {
  const url = new URL(value);
  return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password &&
    !/[\u0000-\u0020<>"`]/.test(value) && !/\[[A-Z_]+URL\]|placeholder|example\.(com|org)/i.test(value);
});
// All required copy keys are validated, not just whatever keys an editor happened to include.
const copyShape = Object.fromEntries(Object.keys(source.copy).map(key => [key, text])) as
  Record<keyof typeof source.copy, typeof text>;
export const contentSchema = z.object({
  version: z.string().regex(/^\d{4}-\d{2}-\d{2}\.\d+$/),
  ruleVersion: z.literal("1"),
  statusVerifiedAsOf: z.literal("2026-11-17"),
  copy: z.object(copyShape).strict(),
  processes: z.array(choice.extend({ group: text })).length(14),
  boundaries: z.array(choice.extend({ definition: text, guidance: text })).length(4),
  investments: z.array(choice.extend({ guidance: text })).length(3),
  baselines: z.array(choice).length(3), owners: z.array(choice).length(7),
  controlOwners: z.array(choice).length(7),
  controls: z.array(z.object({ id, question: text, recommendedOwner: text, itConfigures: text,
    defaultIfUndecided: z.string().max(4000) }).strict()).length(6),
  rules: z.object({
    businessOwners: z.array(id).min(1), inheritedOwners: z.array(id).min(1),
    inheritedThreshold: z.number().int().min(1).max(6),
    flags: z.array(z.object({ id, when: condition, text }).strict()).max(20),
    nextMoves: z.array(z.object({ id, condition: z.enum(["inherited", "control-inherited", "flag"]),
      control: id.optional(), flag: id.optional(), text }).strict()).max(20), fallback: text,
  }).strict(),
  ctas: z.array(z.object({ id, label: text, url: httpDestination.nullable() }).strict()).length(4),
}).strict().superRefine((c, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  for (const list of [c.processes,c.boundaries,c.investments,c.baselines,c.owners,c.controlOwners,c.controls,c.rules.flags,c.rules.nextMoves,c.ctas]) {
    if (new Set(list.map(v => v.id)).size !== list.length) issue("Duplicate content IDs");
  }
  for (const value of [...c.rules.businessOwners, ...c.rules.inheritedOwners]) {
    if (!c.controlOwners.some(o => o.id === value)) issue("Unknown control owner");
  }
  for (const f of c.rules.flags) for (const [key, values] of Object.entries(f.when)) {
    const list = { boundary: c.boundaries, investment: c.investments, owner: c.owners, baseline: c.baselines }[key];
    if (values?.some(v => !list?.some(o => o.id === v))) issue("Unknown rule choice");
  }
  for (const n of c.rules.nextMoves) {
    if (n.condition === "control-inherited" && !c.controls.some(v => v.id === n.control)) issue("Unknown next-move control");
    if (n.condition === "flag" && !c.rules.flags.some(v => v.id === n.flag)) issue("Unknown next-move flag");
  }
});
export type Content = z.infer<typeof contentSchema>;
export const content: Content = contentSchema.parse(source);
// Marketing edits one content file, then runs the release script to append its
// immutable snapshot. No component or registry code edits are needed per release.
const versions: Record<string, Content> = Object.fromEntries(Object.entries(archivedSources).map(([version,raw]) => {
  const parsed = contentSchema.parse(raw);
  if (parsed.version !== version) throw new Error("Archived content identity mismatch.");
  return [version,parsed];
}));
if (!versions[content.version] || JSON.stringify(content) !== JSON.stringify(versions[content.version])) {
  throw new Error("Content changed without a new version; retain the old snapshot and bump version.");
}
versions[content.version] = content;
export function getContent(version: string): Content {
  const found = Object.prototype.hasOwnProperty.call(versions, version) ? versions[version] : undefined;
  if (!found) throw new Error(content.copy.invalidShare);
  return found;
}
export function template(value: string, data: Record<string, string | number>): string {
  return value.replace(/\{(\w+)\}/g, (match, key) => String(data[key] ?? match));
}
