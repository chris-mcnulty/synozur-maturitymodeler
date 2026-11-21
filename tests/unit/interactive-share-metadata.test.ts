import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyInteractiveShareMetadata, hasInteractiveShareMetadata } from "../../server/services/interactive-share-metadata";

const template = readFileSync("client/index.html", "utf8");

describe("Public Automation Router sharing metadata", () => {
  it.each(["/interactives/automation-router", "/interactives/automation-router/", "/interactives/automation-router?utm_source=linkedin"])(
    "decorates the actual interactive document at %s", (url) => {
      const html = applyInteractiveShareMetadata(template, url);
      expect(html).toContain("<title>Prompt, Cowork Task, Skill—or Agent? | Orion Automation Router</title>");
      expect(html).toContain('property="og:url" content="https://models.synozur.com/interactives/automation-router"');
      expect(html).toContain('rel="canonical" href="https://models.synozur.com/interactives/automation-router"');
      expect(html).toContain('property="og:image" content="https://models.synozur.com/social/automation-router-v1.png"');
      expect(html).toContain('property="og:image:width" content="1200"');
      expect(html).toContain('property="og:image:height" content="630"');
      expect(html).toContain('name="twitter:card" content="summary_large_image"');
      expect(html).toContain("Get your route free, then sign in");
      expect(html).toContain('<div id="root"><main>');
      expect(html).toContain("The four routing signals");
      expect(html).toContain("Do not automate the decision");
      expect(html).toContain('src="/src/main.tsx"');
      expect(html).not.toContain("Orion Digital Transformation Assessments");
    });

  it.each(["/", "/some-assessment", "/interactives/automation-router/present", "/interactives/automation-router/card", "/interactives/automation-router-other"])(
    "preserves existing metadata on %s", (url) => {
      expect(hasInteractiveShareMetadata(url)).toBe(false);
      expect(applyInteractiveShareMetadata(template, url)).toBe(template);
    });

  it("does not include saved request parameters or other untrusted input", () => {
    const html = applyInteractiveShareMetadata(template, "/interactives/automation-router?item=private-item&title=<script>secret</script>");
    expect(html).not.toContain("private-item");
    expect(html).not.toContain("secret");
    expect(html).not.toContain("?item=");
  });

  it("does not create duplicate tags when applied again", () => {
    const once = applyInteractiveShareMetadata(template, "/interactives/automation-router");
    const twice = applyInteractiveShareMetadata(once, "/interactives/automation-router");
    expect(twice.match(/property="og:title"/g)).toHaveLength(1);
    expect(twice.match(/property="og:image"/g)).toHaveLength(1);
    expect(twice.match(/name="description"/g)).toHaveLength(1);
    expect(twice.match(/rel="canonical"/g)).toHaveLength(1);
    expect(twice.match(/The four routing signals/g)).toHaveLength(1);
  });

  it("provides crawlable index text and ordinary links without JavaScript", () => {
    const html = applyInteractiveShareMetadata(template, "/interactives");
    expect(html).toContain("<h1>Orion Interactives</h1>");
    expect(html).toContain('href="/interactives/automation-router"');
    expect(html).toContain('href="/finops/judgment-boundary"');
    expect(html).toContain("Microsoft 365 Copilot");
    expect(html).toContain("Who Decides?");
    expect(html).not.toContain("Science-backed digital transformation assessments");
  });

  it("describes actual Router inputs and outcomes in the body, not just metadata", () => {
    const body = applyInteractiveShareMetadata(template, "/interactives/automation-router").split("<body>")[1];
    for (const text of ["Task shape","Data gravity","Governance burden","Reuse potential",
      "Prompt:","Cowork task:","Skill:","Agent:","Do not automate the decision","Get started building"]) {
      expect(body).toContain(text);
    }
    expect(body).not.toContain("<noscript>");
  });

  it.each(["/finops/judgment-boundary", "/finops/judgment-boundary/?share=SECRET#PRIVATE"])(
    "provides a public Judgment Boundary overview without shared inputs at %s", url => {
      const html = applyInteractiveShareMetadata(template, url);
      for (const text of ["AI-Led","AI-Assisted","Human-Led","Human-Only","AI Decision Record","Sign in to save"]) {
        expect(html).toContain(text);
      }
      expect(html).not.toContain("SECRET");
      expect(html).not.toContain("PRIVATE");
      expect(html).toContain('rel="canonical" href="https://models.synozur.com/finops/judgment-boundary"');
    });

  it("excludes non-public tools from index and direct-page copy", () => {
    const index = applyInteractiveShareMetadata(template, "/interactives", []);
    expect(index).not.toContain('href="/interactives/automation-router"');
    const router = applyInteractiveShareMetadata(template, "/interactives/automation-router", []);
    expect(router).toContain('name="robots" content="noindex, nofollow"');
    expect(router).toContain("Interactive unavailable");
    expect(router).not.toContain("The four routing signals");
    expect(router).not.toContain("automation-router-v1.png");
  });

  it("escapes admin-authored public titles and descriptions", () => {
    const tools = [{slug:"automation-router",path:"/interactives/automation-router",
      title:'<script>alert("title")</script>',description:'<img src=x onerror="secret">'}];
    const html = applyInteractiveShareMetadata(template, "/interactives/automation-router", tools);
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain("&lt;script&gt;");
  });
});
