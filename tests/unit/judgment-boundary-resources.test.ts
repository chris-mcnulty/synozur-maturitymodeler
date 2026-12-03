import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { content, getContent, type Content } from "../../shared/interactives/judgment-boundary/config";
import { landingUtm } from "../../shared/interactives/judgment-boundary/share";
import { RecordActions } from "../../client/src/components/interactives/judgment-boundary/RecordActions";
import InteractiveManagement from "../../client/src/components/interactives/InteractiveManagement";

beforeEach(() => vi.stubGlobal("React", React));
afterEach(() => vi.unstubAllGlobals());

function actions(config: Content) {
  return renderToStaticMarkup(createElement(RecordActions, {
    config, signedIn: false,
    utm: landingUtm("?utm_source=newsletter&utm_medium=email&utm_campaign=worksheet&email=private@test.invalid"),
    company: "", email: "", consent: false, sendEmail: false,
    captureBusy: false, captureMessage: "", savedState: "", captureMessageRef: { current: null },
    onCompanyChange: vi.fn(), onEmailChange: vi.fn(), onConsentChange: vi.fn(),
    onSendEmailChange: vi.fn(), onSubmit: vi.fn(), onDownload: vi.fn(),
    onPrint: vi.fn(), onShare: vi.fn(),
  }));
}

describe("Judgment Boundary worksheet resource display", () => {
  it("renders all new-record resources publicly with safe new-tab links and permitted UTMs", () => {
    const html = actions(content);
    const links = html.match(/<a class="jb-resource"[^>]*>.*?<\/a>/g) ?? [];
    expect(links).toHaveLength(4);
    for (const [index, cta] of content.ctas.entries()) {
      const link = links[index];
      expect(link).toContain(`href="${cta.url}?utm_source=newsletter&amp;utm_medium=email&amp;utm_campaign=worksheet"`);
      expect(link).toContain('target="_blank"');
      expect(link).toContain('rel="noopener noreferrer"');
      expect(link).toContain(cta.label);
    }
    expect(html).toContain("Get the 17-question AI Control Decisions Worksheet.");
    expect(html).not.toContain("jb-unavailable");
    expect(html).not.toContain("private@test.invalid");
  });

  it("continues to show the unavailable worksheet for a historical shared record", () => {
    const html = actions(getContent("2026-11-17.4"));
    expect(html.match(/<a class="jb-resource"/g)).toHaveLength(3);
    expect(html).toContain('class="jb-unavailable jb-wrap-anywhere"');
    expect(html).toContain("Request the 17-question AI Control Decisions Worksheet");
    expect(html).not.toContain("ai-control-decisions-worksheet");
  });

  it("reports all resources configured in admin readiness without editing settings", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(["/api/admin/interactives"], {
      interactives: [{
        slug: "judgment-boundary", title: content.copy.name, description: content.copy.description,
        path: "/finops/judgment-boundary", status: "published", audience: "everyone",
        tenantIds: [], featured: false, sortOrder: 0, titleOverride: null, descriptionOverride: null,
      }],
      tenants: [],
    });
    try {
      const html = renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(InteractiveManagement)));
      expect(html).toContain(content.copy.ready);
      expect(html).toContain("Get the 17-question AI Control Decisions Worksheet.");
      expect(html).toContain("https://www.synozur.com/white-papers/ai-control-decisions-worksheet");
      expect(html).not.toContain(content.copy.unavailable);
      expect(html).not.toContain(content.copy.readinessBody);
    } finally {
      client.clear();
    }
  });
});
