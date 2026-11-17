import { describe,it,expect,vi,beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import { content } from "../../shared/interactives/judgment-boundary/config";
import { newRecord } from "../../shared/interactives/judgment-boundary/engine";

const mocks=vi.hoisted(()=>({
  access:vi.fn(),transaction:vi.fn(),send:vi.fn(),insert:vi.fn(),execute:vi.fn(),
}));
vi.mock("../../server/db",()=>({db:{transaction:mocks.transaction}}));
vi.mock("../../server/services/interactives/catalog-service",()=>({getCatalogEntry:mocks.access,listCatalog:vi.fn()}));
vi.mock("../../server/auth",()=>({
  ensureGlobalAdmin:(_q:any,_s:any,n:any)=>n(),
  ensureAuthenticated:(req:any,res:any,next:any)=>req.isAuthenticated() ? next() : res.status(401).json({error:"Authentication required"}),
}));
vi.mock("../../server/sendgrid",()=>({
  getUncachableSendGridClient:vi.fn(async()=>({client:{send:mocks.send},fromEmail:"test@example.test"})),
  buildEmailFrom:vi.fn(async()=>({name:"Synozur",email:"test@example.test"})),
  getEmailBranding:vi.fn(async()=>({headerHtml:"<header>Synozur</header>",footerHtml:"<footer>Synozur</footer>"})),
}));
import { registerJudgmentBoundaryRoutes,reserveCapture } from "../../server/routes/judgment-boundary-routes";
import { ensureInteractiveAccess } from "../../server/routes/interactive-catalog-routes";
import { prepareCapture } from "../../server/services/interactives/judgment-boundary-service";
function body() {
  const record={...newRecord(),processes:content.processes.slice(0,3).map(p=>({
    id:p.id,boundary:"ai-led",investment:"growth",baseline:"no",owner:"it",
  })),controls:Object.fromEntries(content.controls.map(c=>[c.id,"cio"]))};
  return {record,consent:true,sendEmail:false,requestId:"c572da84-346e-4ede-b0a7-d3747d3eff14"};
}
let ip=0;
function app(authenticated=true) {
  const a=express();a.set("trust proxy",true);a.use(express.json());
  a.use((req,_res,next)=>{(req as any).isAuthenticated=()=>authenticated;
    if(authenticated) (req as any).user={id:"test-user",role:"user"};next();});
  a.use("/api/interactives/:slug",ensureInteractiveAccess);
  registerJudgmentBoundaryRoutes(a);return a;
}
const post=(payload:unknown)=>request(app()).post("/api/interactives/judgment-boundary/record")
  .set("X-Forwarded-For",`192.0.2.${++ip}`).send(payload);
beforeEach(()=>{
  vi.clearAllMocks();mocks.access.mockResolvedValue({allowed:true});
  mocks.execute.mockResolvedValue({rows:[{recent:"0",recipient:"0"}]});
  mocks.insert.mockReturnValue({values:vi.fn().mockReturnValue({onConflictDoNothing:vi.fn().mockReturnValue({
    returning:vi.fn().mockResolvedValue([{id:"saved"}]),
  })})});
  mocks.transaction.mockImplementation(async fn=>fn({execute:mocks.execute,insert:mocks.insert}));
  mocks.send.mockResolvedValue({});
});
describe("Public Judgment Boundary endpoint",()=>{
  it("requires an account for saving and generating a share link",async()=>{
    for(const action of ["record","share"]) {
      const response=await request(app(false)).post(`/api/interactives/judgment-boundary/${action}`).send(body());
      expect(response.status).toBe(401);
    }
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("allows signed-in sharing of a validated contact-free snapshot",async()=>{
    const response=await request(app()).post("/api/interactives/judgment-boundary/share")
      .send({record:{...body().record,email:"private@example.test",company:"Private Company"}});
    expect(response.status).toBe(200);
    expect(response.body.fragment).toMatch(/^#jb=/);
    expect(decodeURIComponent(response.body.fragment)).not.toContain("private@example.test");
    expect(decodeURIComponent(response.body.fragment)).not.toContain("Private Company");
    expect((await request(app()).post("/api/interactives/judgment-boundary/share").send({record:{}})).status).toBe(400);
  });
  it("gates direct API access, including disabled and restricted tools",async()=>{
    for(const reason of ["not_available","tenant_restricted","sign_in_required"]){
      mocks.access.mockResolvedValueOnce({allowed:false,reason});
      const res=await post(body());expect([401,403,404]).toContain(res.status);
    }
    expect(mocks.transaction).not.toHaveBeenCalled();expect(mocks.send).not.toHaveBeenCalled();
  });
  it("requires consent and never inserts incomplete or tampered records",async()=>{
    for(const payload of [{...body(),consent:false},{...body(),record:{...body().record,decisionsOwned:6}},
      {...body(),record:{...body().record,controls:{}}}]){
      expect((await post(payload)).status).toBe(400);
    }
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("recomputes the count and stores pinned identity without exposing stored records",async()=>{
    const res=await post(body());expect(res.status).toBe(201);
    expect(res.body).toEqual({saved:true,emailStatus:"not_requested"});
    expect(JSON.stringify(res.body)).not.toContain("answers");
    const values=mocks.insert.mock.results[0].value.values.mock.calls[0][0];
    expect(values.decisionsOwnedCount).toBe(0);
    expect(values.answers.configVersion).toBe(content.version);expect(values.consent).toBe(true);
    expect((await request(app()).get("/api/interactives/judgment-boundary/record")).status).toBe(404);
  });
  it("uses the existing email transport and fixed escaped content",async()=>{
    const payload={...body(),sendEmail:true,email:"safe@example.test",company:"<script>alert(1)</script>"};
    const res=await post(payload);expect(res.body.emailStatus).toBe("sent");
    const mail=mocks.send.mock.calls[0][0];
    expect(mail.to).toBe("safe@example.test");expect(mail.subject).toBe(content.copy.emailSubject);
    expect(mail.html).not.toContain("<script>");expect(mail.trackingSettings.openTracking.enable).toBe(false);
  });
  it("reports mail failures without leaking provider errors",async()=>{
    mocks.send.mockRejectedValue(new Error("private recipient error"));
    const res=await post({...body(),sendEmail:true,email:"safe@example.test"});
    expect(res.status).toBe(201);expect(res.body.emailStatus).toBe("failed");
    expect(JSON.stringify(res.body)).not.toContain("private");
  });
  it("enforces durable recipient caps and idempotency before transport",async()=>{
    mocks.execute.mockResolvedValue({rows:[{recent:"1",recipient:"3"}]});
    const res=await post({...body(),sendEmail:true,email:"safe@example.test"});
    expect(res.status).toBe(429);expect(mocks.send).not.toHaveBeenCalled();
    mocks.execute.mockResolvedValue({rows:[{recent:"0",recipient:"0"}]});
    mocks.insert.mockReturnValue({values:()=>({onConflictDoNothing:()=>({returning:async()=>[]})})});
    const duplicate=await post({...body(),sendEmail:true,email:"safe@example.test"});
    expect(duplicate.status).toBe(409);expect(mocks.send).not.toHaveBeenCalled();
  });
  it("rejects cross-site requests and oversized records",async()=>{
    expect((await request(app()).post("/api/interactives/judgment-boundary/record")
      .set("Origin","https://evil.test").send(body())).status).toBe(403);
    expect((await post({...body(),extra:"x".repeat(21000)})).status).toBe(413);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("serializes caps and insert in one transaction",async()=>{
    await reserveCapture(prepareCapture(body()));
    expect(mocks.transaction).toHaveBeenCalledOnce();expect(mocks.execute).toHaveBeenCalledTimes(2);
    expect(mocks.insert).toHaveBeenCalledOnce();
  });
});
