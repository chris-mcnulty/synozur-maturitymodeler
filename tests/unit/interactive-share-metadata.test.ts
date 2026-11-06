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
      expect(html).toContain('<div id="root"></div>');
      expect(html).toContain('src="/src/main.tsx"');
      expect(html).not.toContain("Orion Digital Transformation Assessments");
    });

  it.each(["/", "/interactives", "/some-assessment", "/interactives/automation-router/present", "/interactives/automation-router/card", "/interactives/automation-router-other"])(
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
  });
});
