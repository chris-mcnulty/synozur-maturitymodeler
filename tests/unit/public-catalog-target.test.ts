import { describe, expect, it } from "vitest";
import { publicCatalogTarget } from "../../server/services/public-catalog-document";
import { applyPublicPageDocument } from "../../server/services/public-page-document";
import { readFileSync } from "node:fs";

describe("public catalog route boundaries", () => {
  it.each([
    ["/","assessment",undefined],["/?tenant=PRIVATE","assessment",undefined],
    ["/courses/","course",undefined],["/academies","academy",undefined],
    ["/public-model?assessmentId=PRIVATE#ANSWERS","assessment","public-model"],
    ["/courses/public-course/","course","public-course"],
    ["/academies/public-academy","academy","public-academy"],
  ])("recognizes public introduction candidate %s", (url,kind,slug) => {
    expect(publicCatalogTarget(url!)).toEqual({kind,slug});
  });
  it.each(["/assessment/private","/results/private","/courses/private/lesson",
    "/my-courses","/admin","/auth","/profile","/insights","/support",
    "/api/courses","/finops/judgment-boundary","/interactives","/assets/app.js",
    "/favicon.png","/oauth/consent"])("does not treat %s as a public catalog page", url => {
    expect(publicCatalogTarget(url)).toBeNull();
  });
  it("escapes hostile author text, including JavaScript replacement tokens", () => {
    const html = applyPublicPageDocument(readFileSync("client/index.html","utf8"),{
      path:"/safe",title:'<script>secret</script> $&',
      description:'<img src=x onerror="secret"> $&',body:"<main>Public only</main>",
    });
    expect(html).not.toContain('<script>secret');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain("&lt;script&gt;secret&lt;/script&gt; $&");
    expect(html).toContain("<title>&lt;script&gt;secret&lt;/script&gt; $&amp;</title>");
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html).toContain('<div id="root"><main>Public only</main></div>');
  });
});
