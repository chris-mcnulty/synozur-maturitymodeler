import { describe, expect, it } from "vitest";
import {
  assertGroundedStarterLinks, guideUrls, isGuideUrl, StarterLinkError, starterRetryInstructions,
} from "../../server/services/interactives/router-starter-links";

describe("Router starter grounded links", () => {
  const allowed = guideUrls("# Platforms\n[Reference](https://learn.microsoft.com/en-us/copilot/overview)\n" +
    "| Microsoft | https://www.microsoft.com/ |");

  it("accepts grounded Markdown links and normal sentence punctuation", () => {
    expect(() => assertGroundedStarterLinks({
      where_to_build: "See https://learn.microsoft.com/en-us/copilot/overview.",
      starter: { text: "[Reference](https://learn.microsoft.com/en-us/copilot/overview)." },
      sources: ["https://www.microsoft.com/"],
    }, allowed)).not.toThrow();
    expect(isGuideUrl("https://www.microsoft.com", allowed)).toBe(true);
  });

  it("extracts complete table references without Markdown delimiters", () => {
    expect(guideUrls("| https://example.com/reference|")).toEqual(new Set(["https://example.com/reference"]));
    expect(allowed.size).toBe(2);
  });

  it.each([
    "https://learn.microsoft.com/en-us/copilot/over",
    "https://learn.microsoft.com/en-us/copilot/overview/invented",
    "https://learn.microsoft.com/en-us/copilot/overview?madeup=true",
    "https://www.microsoft.com.evil.example/",
    "https://monitoring.example.com/health",
  ])("rejects an ungrounded or partial URL: %s", (url) => {
    expect(() => assertGroundedStarterLinks({ starter: { text: `Check ${url}` } }, allowed))
      .toThrow(StarterLinkError);
    expect(isGuideUrl(url, allowed)).toBe(false);
  });

  it("works with a guide without links and doesn't require domain-specific uploads", () => {
    expect(() => assertGroundedStarterLinks({
      starter: { text: "Check [approved service URL] using a read-only pilot and human review." },
      sources: ["9. Where to build"],
    }, guideUrls("# Shared guide"))).not.toThrow();
  });

  it("provides actionable retry feedback without disclosing rejected content", () => {
    const feedback = starterRetryInstructions(new StarterLinkError());
    expect(feedback).toContain("allowed_source_urls");
    expect(feedback).toContain("[approved service URL]");
    expect(feedback).toContain("governance");
    expect(feedback).not.toContain("monitoring.example.com");
  });
});
