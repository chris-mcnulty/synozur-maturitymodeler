import { createHash } from "node:crypto";
import { z } from "zod";
import { content } from "@shared/interactives/judgment-boundary/config";
import { evaluateRecord, recordSections, type DecisionResult } from "@shared/interactives/judgment-boundary/engine";
import { landingUtm } from "@shared/interactives/judgment-boundary/share";

export const captureSchema = z.object({
  record: z.unknown(),
  company: z.string().trim().max(160).optional(),
  email: z.union([z.literal(""), z.string().trim().email().max(254)]).optional(),
  consent: z.literal(true),
  sendEmail: z.boolean(),
  requestId: z.string().uuid(),
  utm: z.object({utm_source:z.string().max(100).optional(),utm_medium:z.string().max(100).optional(),
    utm_campaign:z.string().max(100).optional()}).strict().optional(),
}).strict().refine(v => !v.sendEmail || !!v.email, {message:content.copy.captureError});
export type Capture = z.infer<typeof captureSchema>;
export interface PreparedCapture {
  capture: Capture;
  result: DecisionResult;
  deliveryKey: string;
  utm: ReturnType<typeof landingUtm>;
}
export class CaptureError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function prepareCapture(raw: unknown): PreparedCapture {
  const capture = captureSchema.parse(raw);
  const result = evaluateRecord(capture.record);
  const email = capture.email?.trim().toLowerCase() || undefined;
  // Purpose-bound fingerprint: identical record/recipient cannot trigger another email,
  // even with a fresh request ID or a different server instance.
  const deliveryKey = createHash("sha256").update(JSON.stringify({
    record:result.input,email:email ?? "",sendEmail:capture.sendEmail,
  })).digest("hex");
  return {capture:{...capture,email},result,deliveryKey,
    utm:landingUtm(new URLSearchParams(capture.utm ?? {}).toString())};
}
export function escapeEmail(value: string): string {
  return value.replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]!));
}
export function emailRecord(prepared: PreparedCapture) {
  const c = prepared.result.config;
  const sections = recordSections(prepared.result.input,prepared.capture.company);
  return {
    subject:c.copy.emailSubject,
    text:[c.copy.emailIntro,...sections.flatMap(s=>[s.title,...s.lines]),content.copy.emailOutro].join("\n\n"),
    html:`<p>${escapeEmail(c.copy.emailIntro)}</p>` + sections.map(s =>
      `<h2>${escapeEmail(s.title)}</h2>${s.lines.map(line=>`<p>${escapeEmail(line)}</p>`).join("")}`).join("") +
      `<p>${escapeEmail(content.copy.emailOutro)}</p>`,
  };
}
export interface CaptureDependencies {
  /** Atomically reserves idempotency/delivery key and applies durable recipient caps. */
  reserve(prepared: PreparedCapture): Promise<void>;
  send(prepared: PreparedCapture, message: ReturnType<typeof emailRecord>): Promise<void>;
}
export async function captureRecord(raw: unknown, deps: CaptureDependencies) {
  const prepared = prepareCapture(raw);
  await deps.reserve(prepared);
  if (!prepared.capture.sendEmail) return {saved:true as const,emailStatus:"not_requested" as const};
  try {
    await deps.send(prepared,emailRecord(prepared));
    return {saved:true as const,emailStatus:"sent" as const};
  } catch {
    // Never expose provider diagnostics, recipient addresses or private answers.
    return {saved:true as const,emailStatus:"failed" as const};
  }
}
/** Bounded process-local front-door cap. No raw IP, answers or contact details retained. */
export class CaptureLimiter {
  private calls = new Map<string,{count:number;until:number}>();
  take(key: string, now = Date.now()): boolean {
    for (const [k,v] of this.calls) if (v.until <= now) this.calls.delete(k);
    const prior = this.calls.get(key);
    if (prior) { prior.count++; return prior.count <= 5; }
    if (this.calls.size >= 10000) return false;
    this.calls.set(key,{count:1,until:now+3600000});
    return true;
  }
}
