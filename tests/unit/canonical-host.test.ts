import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { canonicalHostRedirect } from "../../server/canonical-host";
import { PUBLIC_SITE_ORIGIN } from "../../shared/site";
import { applyPublicPageDocument } from "../../server/services/public-page-document";
import { readFileSync } from "node:fs";

function appFor(environment = "production") {
  const app = express();
  app.set("trust proxy", 1);
  app.use(canonicalHostRedirect(environment));
  app.use(express.json());
  app.use((_req, res) => res.status(200).send("unchanged"));
  return app;
}

describe("production canonical hostname", () => {
  it.each([
    "/", "/courses/course-slug", "/interactives/automation-router?utm_source=linkedin",
    "/finops/judgment-boundary?share=a%2Fb%2Bc&x=1&x=2",
    "/api/galaxy/v1/portal/traffic?from=2026-11-01T00%3A00%3A00Z",
    "/auth/sso/microsoft?returnUrl=%2Fmy-courses",
    "/auth/sso/callback?code=TEST&state=TEST",
    "//external.invalid/path", "/%2F%2Fexternal.invalid?q=%252F",
  ])("preserves the exact path and query for %s", async path => {
    const res = await request(appFor()).get(path).set("Host", "models.synozur.com");
    expect(res.status).toBe(308);
    expect(res.headers.location).toBe(`${PUBLIC_SITE_ORIGIN}${path}`);
    expect(new URL(res.headers.location).origin).toBe(PUBLIC_SITE_ORIGIN);
  });
  it.each(["post", "put", "patch", "delete", "head", "options"] as const)(
    "uses a method-preserving redirect for %s before parsing bodies", async method => {
      const res = await request(appFor())[method]("/api/example?x=1")
        .set("Host", "models.synozur.com").set("Content-Type", "application/json")
        .send(method === "head" ? undefined : "{invalid JSON");
      expect(res.status).toBe(308);
      expect(res.headers.location).toBe(`${PUBLIC_SITE_ORIGIN}/api/example?x=1`);
    });
  it.each(["MODELS.SYNOZUR.COM", "models.synozur.com:443", "models.synozur.com."])(
    "recognizes the legacy hostname %s", async host => {
      expect((await request(appFor()).get("/").set("Host", host)).status).toBe(308);
    });
  it.each(["orion.synozur.com", "polaris.synozur.com", "localhost:5000",
    "preview.replit.dev", "app.replit.app", "models.synozur.com.evil.invalid"])(
    "does not redirect other hostnames including %s", async host => {
      const res = await request(appFor()).get("/").set("Host", host)
        .set("X-Forwarded-Host", "models.synozur.com");
      expect(res.status).toBe(200);
      expect(res.headers.location).toBeUndefined();
    });
  it.each(["development", "test"])("leaves %s unchanged", async environment => {
    expect((await request(appFor(environment)).get("/")
      .set("Host", "models.synozur.com")).status).toBe(200);
  });
  it("does not let forwarded-host override an actual legacy host", async () => {
    const res = await request(appFor()).get("/").set("Host", "models.synozur.com")
      .set("X-Forwarded-Host", "evil.invalid");
    expect(res.headers.location).toBe(`${PUBLIC_SITE_ORIGIN}/`);
  });
  it("uses Orion in initial and decorated sharing metadata", () => {
    const template = readFileSync("client/index.html", "utf8");
    const decorated = applyPublicPageDocument(template, {
      path: "/courses/example", title: "Example", description: "Example", body: "<main>Example</main>",
    });
    expect(template).not.toContain("models.synozur.com");
    expect(decorated).not.toContain("models.synozur.com");
    expect(decorated).toContain(`rel="canonical" href="${PUBLIC_SITE_ORIGIN}/courses/example"`);
  });
});
