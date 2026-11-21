import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../../server/services/interactives/catalog-service", () => ({listCatalog:vi.fn()}));
import { listCatalog } from "../../server/services/interactives/catalog-service";
import { publicInteractiveDocument } from "../../server/services/public-interactive-document";
import { defaultPublicDescriptions } from "../../server/services/interactive-public-content";
import { applyJudgmentBoundaryPrivacy } from "../../server/services/judgment-boundary-page";

const template = readFileSync("client/index.html","utf8");
const mockCatalog = vi.mocked(listCatalog);
beforeEach(() => vi.resetAllMocks());
describe("anonymous interactive HTML availability", () => {
  it("uses anonymous access and only publishes publicly allowed catalog entries", async () => {
    mockCatalog.mockResolvedValue(defaultPublicDescriptions.map((tool, index) => ({
      ...tool,allowed:!index,status:"published",audience:index ? "signed_in" : "everyone",
    })) as any);
    const html = await publicInteractiveDocument(template,"/interactives");
    expect(mockCatalog).toHaveBeenCalledWith(null);
    expect(html).toContain('href="/interactives/automation-router"');
    expect(html).not.toContain('href="/finops/judgment-boundary"');
  });
  it("does not fall back to public descriptions when the policy lookup fails", async () => {
    mockCatalog.mockRejectedValue(new Error("policy unavailable"));
    await expect(publicInteractiveDocument(template,"/interactives")).rejects.toThrow("policy unavailable");
  });
  it("leaves unrelated pages untouched without querying availability", async () => {
    expect(await publicInteractiveDocument(template,"/admin")).toBe(template);
    expect(mockCatalog).not.toHaveBeenCalled();
  });
  it("keeps Judgment Boundary marketing isolation on trailing-slash and shared URLs", async () => {
    mockCatalog.mockResolvedValue(defaultPublicDescriptions.map(tool => ({
      ...tool,allowed:true,status:"published",audience:"everyone",
    })) as any);
    const url = "/finops/judgment-boundary/?share=PRIVATE#ANSWERS";
    const html = applyJudgmentBoundaryPrivacy(await publicInteractiveDocument(template,url),url);
    expect(html).not.toContain('id="hs-script-loader"');
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).toContain('src="/judgment-boundary-privacy.js"');
    expect(html).not.toContain("PRIVATE");
    expect(html).not.toContain("ANSWERS");
  });
});
