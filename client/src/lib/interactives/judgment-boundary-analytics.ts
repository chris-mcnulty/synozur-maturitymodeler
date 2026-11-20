import { content } from "@shared/interactives/judgment-boundary/config";
import { trackActivity } from "@/lib/first-party-analytics";
type Event = "jb_started"|"jb_step_completed"|"jb_completed"|"jb_pdf_downloaded"|"jb_share_copied"|"jb_cta_clicked"|"jb_email_submitted";
/** Never send the URL (including fragment), raw input, contact details or custom labels. */
export function trackJudgment(event: Event, data?: {step?: string; cta?: string}): void {
  const activity = {
    jb_started: "interactive_started",
    jb_completed: "interactive_completed",
    jb_share_copied: "interactive_shared",
    jb_pdf_downloaded: "interactive_exported",
  } as const;
  if (event in activity) trackActivity(activity[event as keyof typeof activity], "judgment-boundary");
  try {
    type Payload = Record<string,unknown>;
    const tracker = (window as unknown as {umami?:{track:(payload:(base:Payload)=>Payload)=>unknown}}).umami;
    const properties: Record<string,string> = {};
    if (event === "jb_step_completed" && data?.step && ["processes","boundaries","controls"].includes(data.step)) properties.step = data.step;
    if (event === "jb_cta_clicked" && data?.cta && ["assessment","worksheet","whitepaper","consultation"].includes(data.cta)) properties.cta = data.cta;
    // Umami's documented payload callback overrides automatic URL/referrer/title.
    // Passing "url" as event data would NOT override its captured full page URL.
    const result = tracker?.track(base => ({
      website:base.website,hostname:base.hostname,screen:base.screen,language:base.language,
      url:"/finops/judgment-boundary",referrer:"",title:content.copy.shortName,
      name:event,data:properties,
    }));
    if (result && typeof (result as Promise<unknown>).catch === "function") (result as Promise<unknown>).catch(()=>{});
  } catch { /* Analytics are optional and must not interrupt the decision tool. */ }
}
