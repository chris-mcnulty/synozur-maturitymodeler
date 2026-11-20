import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TrafficDashboard } from "../../client/src/components/admin/TrafficDashboard";

afterEach(() => vi.useRealTimers());

describe("traffic dashboard reporting distinctions", () => {
  it("renders real activity by name and outcome without calling auth visits registrations", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-20T12:00:00Z"));
    const client = new QueryClient({defaultOptions:{queries:{retry:false,staleTime:Infinity}}});
    client.setQueryData(["/api/traffic","2026-10-21","2026-11-20","all","all","all","all"], {
      totalVisits:7,pageBreakdown:{signup:2,academy:5},topCountries:[],deviceBreakdown:{},
      topBrowsers:[],timeSeries:[],filterOptions:{countries:[],browsers:[],pages:["academy","signup"]},visits:[],
    });
    client.setQueryData(["/api/traffic/activity","2026-10-21","2026-11-20"], {
      totalEvents:3,byEvent:[{event:"assessment_completed",count:3,source:"record"}],
      byResource:[{resourceType:"model",resourceId:"id",resourceName:"FinOps for AI",count:3,byEvent:{assessment_completed:3}}],
      timeSeries:[{date:"2026-11-20",count:3}],notes:["Records are not unique visitors."],
    });
    const html = renderToStaticMarkup(createElement(QueryClientProvider,{client},createElement(TrafficDashboard)));
    expect(html).toContain("Auth page visits");
    expect(html).toContain("not registrations");
    expect(html).toContain("Assessments completed");
    expect(html).toContain("FinOps for AI");
    expect(html).toContain("3 actions");
    expect(html).toContain("Records are not unique visitors.");
    expect(html).toContain("apply to visits only");
    client.clear();
  });
});
