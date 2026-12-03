import { describe,it,expect,vi } from "vitest";
import { content,contentSchema,getContent,httpDestination } from "../../shared/interactives/judgment-boundary/config";
import { evaluateRecord,newRecord,validateRecord,recordSections,type DecisionInput } from "../../shared/interactives/judgment-boundary/engine";
import { encodeShare,decodeShare,shareSnapshot,landingUtm,ctaUrl,MAX_SHARE_LENGTH } from "../../shared/interactives/judgment-boundary/share";
import { captureRecord,prepareCapture,CaptureError,CaptureLimiter,emailRecord } from "../../server/services/interactives/judgment-boundary-service";
import { trackJudgment } from "../../client/src/lib/interactives/judgment-boundary-analytics";
import archivedSources from "../../shared/interactives/judgment-boundary/versions.json";

function record(): DecisionInput {
  return {...newRecord(),date:"2026-11-17",
    processes:content.processes.slice(0,3).map(p=>({id:p.id,boundary:"human-led",investment:"efficiency",baseline:"yes",owner:"process"})),
    controls:Object.fromEntries(content.controls.map(c=>[c.id,"business"]))};
}
const capture = () => ({record:record(),requestId:"a9213fcb-b49c-4c6d-bd0c-e7d70d23ba30",consent:true,sendEmail:false});
describe("Judgment Boundary deterministic rules",()=>{
  for (const b of content.boundaries) it(`maps boundary ${b.id}`,()=>{
    const r=record();r.processes[0].boundary=b.id;
    expect(evaluateRecord(r).processes[0].boundaryGuidance).toBe(b.guidance);
  });
  for (const i of content.investments) it(`maps investment ${i.id}`,()=>{
    const r=record();r.processes[0].investment=i.id;
    expect(evaluateRecord(r).processes[0].investmentGuidance).toBe(i.guidance);
  });
  for (const boundary of ["ai-led","ai-assisted"]) for(const baseline of ["yes","no","not-sure"]) {
    it(`${boundary} baseline ${baseline}`,()=>{
      const r=record();Object.assign(r.processes[0],{boundary,baseline});
      expect(evaluateRecord(r).processes[0].flags.some(f=>f.id==="baseline")).toBe(baseline!=="yes");
    });
  }
  it("shows all matching flags, not just the first",()=>{
    const r=record();Object.assign(r.processes[0],{boundary:"ai-led",baseline:"no",investment:"growth",owner:"it"});
    expect(evaluateRecord(r).processes[0].flags.map(f=>f.id)).toEqual(["baseline","growth-owner","stage-gate"]);
    r.processes[0].owner="undecided";
    expect(evaluateRecord(r).processes[0].flags.map(f=>f.id)).toEqual(["baseline","owner","stage-gate"]);
  });
  for (const owner of content.controlOwners) it(`classifies control owner ${owner.id}`,()=>{
    const r=record();for(const k in r.controls)r.controls[k]=owner.id;
    const result=evaluateRecord(r);
    expect(result.decisionsOwned).toBe(["business","finance","process"].includes(owner.id)?6:0);
    expect(result.inherited.length).toBe(["it","nobody","not-sure"].includes(owner.id)?6:0);
  });
  it("shows banner at three, not two",()=>{
    const r=record();r.controls.access="it";r.controls.budget="nobody";
    expect(evaluateRecord(r).banner).toBeNull();
    r.controls.limit="not-sure";
    expect(evaluateRecord(r).banner).toBe(content.copy.inheritedBanner);
  });
  it("selects first three applicable next moves with exact precedence",()=>{
    const r=record();r.controls.budget="it";r.controls.services="not-sure";
    Object.assign(r.processes[0],{boundary:"ai-assisted",baseline:"not-sure"});
    expect(evaluateRecord(r).nextMoves).toEqual(content.rules.nextMoves.slice(0,3).map(m=>m.text));
    r.processes[0].baseline="yes";
    expect(evaluateRecord(r).nextMoves).toEqual([0,1,3].map(i=>content.rules.nextMoves[i].text));
    r.controls.services="business";
    expect(evaluateRecord(r).nextMoves).toEqual([0,3].map(i=>content.rules.nextMoves[i].text));
  });
  it("uses fallback only when no rule matches",()=>{
    expect(evaluateRecord(record()).nextMoves).toEqual([content.rules.fallback]);
  });
  it("does not fabricate defaults",()=>{
    expect(content.controls.map(c=>c.defaultIfUndecided)).toEqual(["","","","on by default","",""]);
    expect(content.statusVerifiedAsOf).toBe("2026-11-17");
  });
});
describe("Config and input validation",()=>{
  it("accepts config wording and rule edits, rejects invalid references and destinations",()=>{
    const c=structuredClone(content);c.copy.headline="Updated";c.rules.inheritedThreshold=4;
    c.rules.flags[0].text="New baseline wording";
    expect(contentSchema.parse(c).copy.headline).toBe("Updated");
    c.rules.flags[0].when.boundary=["nonexistent"];
    expect(contentSchema.safeParse(c).success).toBe(false);
    expect(httpDestination.safeParse("javascript:alert(1)").success).toBe(false);
    expect(httpDestination.safeParse("https://example.com/placeholder").success).toBe(false);
  });
  it("engine reads guidance and rules from config, not hardcoded copy",()=>{
    const old=content.boundaries[0].guidance;
    try {
      content.boundaries[0].guidance="Edited guidance";const r=record();r.processes[0].boundary="ai-led";
      expect(evaluateRecord(r).processes[0].boundaryGuidance).toBe("Edited guidance");
    } finally {content.boundaries[0].guidance=old;}
  });
  it("rejects duplicate IDs, missing copy and default changes to unsupported date",()=>{
    const c=structuredClone(content);c.controls[0].id=c.controls[1].id;
    expect(contentSchema.safeParse(c).success).toBe(false);
    const missing=structuredClone(content) as any;delete missing.copy.headline;
    expect(contentSchema.safeParse(missing).success).toBe(false);
    expect(contentSchema.safeParse({...content,statusVerifiedAsOf:"2026-11-18"}).success).toBe(false);
  });
  it("supports 3 and 6 processes but rejects 2 and 7",()=>{
    for(const count of [2,3,6,7]){
      const r=record();r.processes=content.processes.slice(0,count).map(p=>({...r.processes[0],id:p.id}));
      if(count===3||count===6)expect(()=>validateRecord(r)).not.toThrow();
      else expect(()=>validateRecord(r)).toThrow();
    }
  });
  for(const length of [0,1,60,61])it(`custom label length ${length}`,()=>{
    const r=record();r.processes[0]={...r.processes[0],id:"custom-test",label:"x".repeat(length)};
    if(length===1||length===60)expect(()=>validateRecord(r)).not.toThrow();
    else expect(()=>validateRecord(r)).toThrow();
  });
  it("rejects duplicate labels, IDs, spoofed library labels and invalid answers",()=>{
    const r=record();r.processes[0]={...r.processes[0],id:"custom-x",label:r.processes[1].id};
    r.processes[0].label=content.processes[1].label.toUpperCase();
    expect(()=>validateRecord(r)).toThrow();
    const s=record();s.processes[0].label="Override";expect(()=>validateRecord(s)).toThrow();
    const t=record();t.controls.extra="business";expect(()=>validateRecord(t)).toThrow();
    const u=record();u.processes[0].boundary="made-up";expect(()=>validateRecord(u)).toThrow();
  });
});
describe("Private versioned sharing",()=>{
  it("round trips equivalent results and frozen dates without contacts",()=>{
    const r={...record(),email:"private@invalid.test",company:"Private Company"};
    const clean=shareSnapshot(r);
    const restored=decodeShare(encodeShare(r));
    expect(restored).toEqual(clean);
    expect(evaluateRecord(restored)).toEqual(evaluateRecord(clean));
    expect(restored.date).toBe("2026-11-17");
    expect(encodeShare(r)).not.toContain("private");
    expect(getContent("2026-11-17.1").version).toBe("2026-11-17.1");
  });
  it("preserves the old destination snapshot after a content release",()=>{
    const old=getContent("2026-11-17.1");
    expect(old.ctas.find(c=>c.id==="whitepaper")!.url).toBeNull();
    expect(content.ctas.find(c=>c.id==="whitepaper")!.url).toBe(
      "https://www.synozur.com/white-papers/where-the-operating-model-meets-the-budget");
    const r={...record(),configVersion:old.version};
    expect(evaluateRecord(decodeShare(encodeShare(r))).config).toBe(old);
    expect(evaluateRecord(record()).config.version).toBe(content.version);
  });
  it("configures the supplied maturity assessment without changing older shared records",()=>{
    expect(content.ctas.find(c=>c.id==="assessment")!.url).toBe("https://orion.synozur.com/finops-for-ai");
    const previous=getContent("2026-11-17.2");
    expect(previous.ctas.find(c=>c.id==="assessment")!.url).toBeNull();
    const restored=decodeShare(encodeShare({...record(),configVersion:previous.version}));
    expect(evaluateRecord(restored).config).toBe(previous);
    expect(previous.ctas.filter(c=>!c.url).map(c=>c.id)).toEqual(["assessment","worksheet"]);
  });
  it("releases the worksheet for new records and leaves all earlier resources intact",()=>{
    expect(newRecord().configVersion).toBe("2026-12-03.1");
    expect(content.ctas.find(c=>c.id==="worksheet")).toEqual({
      id:"worksheet",label:"Get the 17-question AI Control Decisions Worksheet.",
      url:"https://www.synozur.com/white-papers/ai-control-decisions-worksheet",
    });
    expect(content.ctas.filter(c=>!c.url)).toEqual([]);
    const previous=getContent("2026-11-17.4");
    expect(content.ctas.filter(c=>c.id!=="worksheet")).toEqual(previous.ctas.filter(c=>c.id!=="worksheet"));
    const {version: _currentVersion,ctas: _currentCtas,...currentRest}=content;
    const {version: _previousVersion,ctas: _previousCtas,...previousRest}=previous;
    expect(currentRest).toEqual(previousRest);
  });
  for(const [version,snapshot] of Object.entries(archivedSources)) {
    it(`validates and restores immutable resource destinations for ${version}`,()=>{
      expect(contentSchema.parse(snapshot)).toEqual(getContent(version));
      const restored=decodeShare(encodeShare({...record(),configVersion:version}));
      const config=evaluateRecord(restored).config;
      expect(config).toBe(getContent(version));
      expect(config.ctas).toEqual(snapshot.ctas);
      if(version!=="2026-12-03.1") {
        expect(config.ctas.find(c=>c.id==="worksheet")).toEqual({
          id:"worksheet",label:"Request the 17-question AI Control Decisions Worksheet",url:null,
        });
      }
    });
  }
  it("forwards only permitted campaign values to the released worksheet",()=>{
    const worksheet=content.ctas.find(c=>c.id==="worksheet")!;
    const url=new URL(ctaUrl(worksheet.url,landingUtm(
      "?utm_source=newsletter&utm_medium=email&utm_campaign=worksheet&email=private@test.invalid&secret=x&utm_content=private",
    ))!);
    expect(url.origin+url.pathname).toBe(worksheet.url);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      utm_source:"newsletter",utm_medium:"email",utm_campaign:"worksheet",
    });
  });
  for(const fragment of ["#bad","", "#jb=%", "#jb=%7B%7D", "#jb="+ "a".repeat(MAX_SHARE_LENGTH+1)]) {
    it(`rejects malformed fragment ${fragment.slice(0,15)}`,()=>expect(()=>decodeShare(fragment)).toThrow());
  }
  it("rejects unsupported versions, supplied HTML/counts and impossible dates",()=>{
    for(const override of [{configVersion:"2099-01-01.1"},{ruleVersion:"2"},{html:"<script>"},{decisionsOwned:6},{date:"2026-02-31"}]){
      expect(()=>decodeShare("#jb="+encodeURIComponent(JSON.stringify({...record(),...override})))).toThrow();
    }
  });
  it("preserves text as text; email HTML escapes hostile custom labels",()=>{
    const r=record();r.processes[0]={...r.processes[0],id:"custom-x",label:"<img src=x onerror=alert(1)>"};
    const p=prepareCapture({...capture(),record:r,company:"<b>private</b>"});
    expect(emailRecord(p).html).not.toContain("<img");
    expect(emailRecord(p).html).toContain("&lt;img");
    expect(recordSections(r).some(s=>s.title.includes("<img"))).toBe(true);
  });
  it("merges only allowed UTMs and preserves unrelated destination parameters",()=>{
    const utm=landingUtm("?utm_source=newsletter&utm_medium=email&utm_campaign=launch&email=a@b.test&secret=x");
    const url=new URL(ctaUrl("https://synozur.com/contact?keep=1&utm_source=old",utm)!);
    expect(url.searchParams.get("keep")).toBe("1");
    expect(url.searchParams.get("utm_source")).toBe("newsletter");
    expect(url.searchParams.has("secret")).toBe(false);
    expect(landingUtm("?utm_source=https://evil.com&utm_medium=me@company.com")).toEqual({});
    expect(ctaUrl(null,utm)).toBeNull();
  });
});
describe("End-only consent, authoritative saving and email abuse protection",()=>{
  it("requires explicit consent before any reserve/send",async()=>{
    const deps={reserve:vi.fn(),send:vi.fn()};
    await expect(captureRecord({...capture(),consent:false},deps)).rejects.toThrow();
    expect(deps.reserve).not.toHaveBeenCalled();expect(deps.send).not.toHaveBeenCalled();
  });
  it("rejects supplied derived fields and recomputes business ownership",()=>{
    expect(()=>prepareCapture({...capture(),decisionsOwnedCount:99})).toThrow();
    const r=record();r.controls.access="cio";
    expect(prepareCapture({...capture(),record:r}).result.decisionsOwned).toBe(5);
  });
  it("saves without email and does not send unless requested",async()=>{
    const deps={reserve:vi.fn(),send:vi.fn()};
    expect(await captureRecord(capture(),deps)).toEqual({saved:true,emailStatus:"not_requested"});
    expect(deps.reserve).toHaveBeenCalledOnce();expect(deps.send).not.toHaveBeenCalled();
  });
  it("validates recipient, blocks arbitrary relay fields, requires completed record",()=>{
    expect(()=>prepareCapture({...capture(),sendEmail:true})).toThrow();
    expect(()=>prepareCapture({...capture(),sendEmail:true,email:"bad"})).toThrow();
    expect(()=>prepareCapture({...capture(),html:"spam",subject:"spam"})).toThrow();
    expect(()=>prepareCapture({...capture(),record:{...record(),processes:[]}})).toThrow();
  });
  it("emails only canonical derived record and handles delivery failure honestly",async()=>{
    const deps={reserve:vi.fn(),send:vi.fn()};
    const input={...capture(),sendEmail:true,email:"safe@example.test"};
    expect(await captureRecord(input,deps)).toEqual({saved:true,emailStatus:"sent"});
    expect(deps.send.mock.calls[0][1].text).toContain(content.copy.recordTitle);
    deps.send.mockRejectedValueOnce(new Error("provider private diagnostic"));
    expect(await captureRecord(input,deps)).toEqual({saved:true,emailStatus:"failed"});
  });
  it("does not email after duplicate or quota rejection",async()=>{
    for(const status of [409,429]){
      const deps={reserve:vi.fn().mockRejectedValue(new CaptureError(status,"blocked")),send:vi.fn()};
      await expect(captureRecord({...capture(),sendEmail:true,email:"safe@example.test"},deps)).rejects.toThrow();
      expect(deps.send).not.toHaveBeenCalled();
    }
  });
  it("normalizes recipient and ignores request IDs in duplicate fingerprints",()=>{
    const a=prepareCapture({...capture(),sendEmail:true,email:"SAFE@example.test"});
    const b=prepareCapture({...capture(),sendEmail:true,email:"safe@example.test",requestId:"40203f5e-2029-4ac3-82c6-0e061c03fdc2"});
    expect(a.deliveryKey).toBe(b.deliveryKey);
  });
  it("limits bursts and expires limits",()=>{
    const limit=new CaptureLimiter();
    for(let i=0;i<5;i++)expect(limit.take("hashed-ip",1)).toBe(true);
    expect(limit.take("hashed-ip",2)).toBe(false);
    expect(limit.take("hashed-ip",3600002)).toBe(true);
  });
});
describe("Safe optional analytics",()=>{
  it("is safe without a tracker and filters raw properties",()=>{
    vi.stubGlobal("window",{});
    expect(()=>trackJudgment("jb_started")).not.toThrow();
    const payloads:unknown[]=[];
    const track=vi.fn(fn=>payloads.push(fn({url:"https://private/#jb=answers",referrer:"private",title:"private",website:"test"})));
    vi.stubGlobal("window",{umami:{track}});
    trackJudgment("jb_step_completed",{step:"processes",email:"private",company:"private"} as any);
    expect(JSON.stringify(payloads)).not.toContain("private");
    track.mockImplementation(()=>{throw new Error("unavailable");});
    expect(()=>trackJudgment("jb_completed")).not.toThrow();
    vi.unstubAllGlobals();
  });
});
