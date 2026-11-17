import { z } from "zod";
import { content, getContent, template, type Content } from "./config";

export const processInputSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
  label: z.string().trim().min(1).max(60).optional(),
  boundary: z.string().max(64), investment: z.string().max(64),
  baseline: z.string().max(64), owner: z.string().max(64),
}).strict();
export const recordSchema = z.object({
  format: z.literal(1), configVersion: z.string().max(32), ruleVersion: z.literal("1"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v =>
    !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v),
  processes: z.array(processInputSchema).min(3).max(6),
  controls: z.record(z.string().max(64), z.string().max(64)),
}).strict();
export type ProcessInput = z.infer<typeof processInputSchema>;
export type DecisionInput = z.infer<typeof recordSchema>;
export function processLabel(p: Pick<ProcessInput,"id"|"label">, c: Content): string {
  return c.processes.find(v => v.id === p.id)?.label ?? p.label ?? "";
}
export function validateRecord(raw: unknown): { input: DecisionInput; config: Content } {
  const input = recordSchema.parse(raw);
  const c = getContent(input.configVersion);
  if (input.ruleVersion !== c.ruleVersion) throw new Error(c.copy.validationError);
  const known = (list: {id:string}[], value: string) => list.some(v => v.id === value);
  const labels = input.processes.map(p => processLabel(p,c).toLocaleLowerCase());
  if (new Set(labels).size !== labels.length ||
      new Set(input.processes.map(p => p.id)).size !== input.processes.length ||
      input.processes.some(p =>
        (!known(c.processes,p.id) && (!p.id.startsWith("custom-") || !p.label)) ||
        (known(c.processes,p.id) && p.label !== undefined) ||
        !known(c.boundaries,p.boundary) || !known(c.investments,p.investment) ||
        !known(c.baselines,p.baseline) || !known(c.owners,p.owner)) ||
      Object.keys(input.controls).length !== c.controls.length ||
      c.controls.some(v => !known(c.controlOwners,input.controls[v.id]))) {
    throw new Error(c.copy.validationError);
  }
  return { input, config: c };
}
export function evaluateRecord(raw: unknown) {
  const { input, config: c } = validateRecord(raw);
  const processes = input.processes.map(p => ({
    ...p, label: processLabel(p,c),
    boundaryLabel: c.boundaries.find(v => v.id === p.boundary)!.label,
    investmentLabel: c.investments.find(v => v.id === p.investment)!.label,
    ownerLabel: c.owners.find(v => v.id === p.owner)!.label,
    baselineLabel: c.baselines.find(v => v.id === p.baseline)!.label,
    boundaryGuidance: c.boundaries.find(v => v.id === p.boundary)!.guidance,
    investmentGuidance: c.investments.find(v => v.id === p.investment)!.guidance,
    flags: c.rules.flags.filter(f => Object.entries(f.when).every(([key, values]) =>
      values?.includes(p[key as "boundary"|"investment"|"baseline"|"owner"]))),
  }));
  const inherited = c.controls.filter(v => c.rules.inheritedOwners.includes(input.controls[v.id]));
  const nextMoves = c.rules.nextMoves.filter(n =>
    n.condition === "inherited" ? inherited.length > 0 :
    n.condition === "control-inherited" ? inherited.some(v => v.id === n.control) :
    processes.some(p => p.flags.some(f => f.id === n.flag))).slice(0,3).map(v => v.text);
  return { input, config: c, processes, inherited,
    decisionsOwned: c.controls.filter(v => c.rules.businessOwners.includes(input.controls[v.id])).length,
    banner: inherited.length >= c.rules.inheritedThreshold ? c.copy.inheritedBanner : null,
    nextMoves: nextMoves.length ? nextMoves : [c.rules.fallback],
  };
}
export type DecisionResult = ReturnType<typeof evaluateRecord>;
/** One canonical text structure for PDF and email; React displays the same derived fields. */
export function recordSections(raw: unknown, company?: string) {
  const r = evaluateRecord(raw), c = r.config, t = c.copy;
  return [
    { title: t.recordTitle, lines: [
      ...(company ? [company] : []), `${t.recordDate}: ${r.input.date}`,
      template(t.processCount,{count:r.processes.length}), template(t.businessCount,{count:r.decisionsOwned}),
      template(t.versionLabel,{version:c.version,ruleVersion:c.ruleVersion}), ...(r.banner ? [r.banner] : []),
    ]},
    ...r.processes.map(p => ({ title: p.label, lines: [
      p.boundaryLabel, p.investmentLabel, `${t.ownerLabel}: ${p.ownerLabel}`,
      `${t.baselineLabel} ${p.baselineLabel}`, p.boundaryGuidance, p.investmentGuidance, ...p.flags.map(f => f.text),
    ]})),
    {title:t.inheritedTitle,lines:r.inherited.length ? r.inherited.flatMap(v => [
      v.question, `${t.currentOwner}: ${c.controlOwners.find(o=>o.id===r.input.controls[v.id])!.label}`,
      `${t.recommendedOwner}: ${v.recommendedOwner}`, `${t.itConfigures}: ${v.itConfigures}`,
      ...(v.defaultIfUndecided ? [`${t.defaultLabel}: ${v.defaultIfUndecided}`] : []),
    ]) : [t.noInherited]},
    {title:t.movesTitle,lines:r.nextMoves},
    {title:t.brand,lines:[template(t.footer,{date:c.statusVerifiedAsOf})]},
  ];
}
export function newRecord(): DecisionInput {
  return {format:1,configVersion:content.version,ruleVersion:content.ruleVersion,
    date:new Date().toISOString().slice(0,10),processes:[],controls:{}};
}
