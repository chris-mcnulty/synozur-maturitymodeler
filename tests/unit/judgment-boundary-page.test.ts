import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe,it,expect } from "vitest";
import { applyJudgmentBoundaryPrivacy } from "../../server/services/judgment-boundary-page";
describe("Consent-only page privacy",()=>{
  const html='<html><head><script id="hs-script-loader" src="https://js.hs-scripts.com/x.js"></script></head><body></body></html>';
  it("prevents automatic marketing-form collection on this route only",()=>{
    const result=applyJudgmentBoundaryPrivacy(html,"/finops/judgment-boundary?utm_source=test");
    expect(result).not.toContain("hs-script-loader");
    expect(result).toContain('<head><script src="/judgment-boundary-privacy.js"></script>');
    expect(applyJudgmentBoundaryPrivacy(html,"/interactives/automation-router")).toBe(html);
    expect(applyJudgmentBoundaryPrivacy(html,"/assessment/123")).toBe(html);
  });
  it("uses local Orion fonts without loading Google services for this tool",()=>{
    const withFonts=html.replace("<head>",'<head><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter" rel="stylesheet">');
    expect(applyJudgmentBoundaryPrivacy(withFonts,"/finops/judgment-boundary")).not.toContain("fonts.google");
    expect(applyJudgmentBoundaryPrivacy(withFonts,"/assessment/123")).toBe(withFonts);
  });
  it("removes incoming record URLs before trackers while retaining bounded memory handoff",()=>{
    const source=readFileSync("client/public/judgment-boundary-privacy.js","utf8");
    const memory:any={};const calls:unknown[]=[];
    runInNewContext(source,{window:memory,URLSearchParams,
      location:{pathname:"/finops/judgment-boundary",hash:"#jb=private-answers",search:"?email=private&utm_source=newsletter"},
      history:{state:null,replaceState:(...args:unknown[])=>calls.push(args)}});
    expect(memory.__judgmentBoundaryLanding).toEqual({fragment:"#jb=private-answers",search:"?utm_source=newsletter"});
    expect(calls).toEqual([[null,"","/finops/judgment-boundary"]]);
  });
  it("bounds malicious inbound fragments",()=>{
    const source=readFileSync("client/public/judgment-boundary-privacy.js","utf8"),memory:any={};
    runInNewContext(source,{window:memory,URLSearchParams,
      location:{pathname:"/finops/judgment-boundary",hash:"#jb="+"a".repeat(13000),search:""},
      history:{state:null,replaceState:()=>{}}});
    expect(memory.__judgmentBoundaryLanding.fragment).toBe("#invalid");
  });
});
