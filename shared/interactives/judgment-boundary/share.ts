import { content, httpDestination } from "./config";
import { validateRecord, type DecisionInput } from "./engine";
export const MAX_SHARE_LENGTH = 12000;
/** Strict allowlist projection strips contact/derived fields, even from caller-supplied objects. */
export function shareSnapshot(raw: DecisionInput): DecisionInput {
  const clean = {format:raw.format,configVersion:raw.configVersion,ruleVersion:raw.ruleVersion,date:raw.date,
    processes:raw.processes.map(p => ({id:p.id,...(p.label !== undefined ? {label:p.label} : {}),
      boundary:p.boundary,investment:p.investment,baseline:p.baseline,owner:p.owner})),
    controls:{...raw.controls}};
  return validateRecord(clean).input;
}
export function encodeShare(raw: DecisionInput): string {
  const encoded = encodeURIComponent(JSON.stringify(shareSnapshot(raw)));
  if (encoded.length > MAX_SHARE_LENGTH) throw new Error(content.copy.invalidShare);
  return `#jb=${encoded}`;
}
export function decodeShare(fragment: string): DecisionInput {
  try {
    if (!fragment.startsWith("#jb=") || fragment.length > MAX_SHARE_LENGTH + 4) throw new Error();
    return validateRecord(JSON.parse(decodeURIComponent(fragment.slice(4)))).input;
  } catch { throw new Error(content.copy.invalidShare); }
}
export type Utm = Partial<Record<"utm_source"|"utm_medium"|"utm_campaign",string>>;
export function landingUtm(search: string): Utm {
  const params = new URLSearchParams(search), out: Utm = {};
  for (const key of ["utm_source","utm_medium","utm_campaign"] as const) {
    const value = params.get(key);
    // Do not propagate arbitrary query data, contact details, or full URLs.
    if (value && /^[a-zA-Z0-9_. -]{1,100}$/.test(value)) out[key] = value;
  }
  return out;
}
export function ctaUrl(destination: string | null, utm: Utm): string | null {
  if (!destination) return null;
  const url = new URL(httpDestination.parse(destination));
  const safe = landingUtm(new URLSearchParams(utm).toString());
  for (const [key,value] of Object.entries(safe)) url.searchParams.set(key,value);
  return url.toString();
}
