import { test as base, expect, type Page } from "@playwright/test";
import { createInstance } from "i18next";
import { interactiveTranslations, INTERACTIVE_LOCALES } from "../../../client/src/lib/interactives/translations";
import { deriveRouterItem, type RouterPayload } from "../../../shared/interactives/automation-router/payload";
import { routeRequest } from "../../../shared/interactives/automation-router/routing";

export { expect, INTERACTIVE_LOCALES };
export type Locale = typeof INTERACTIVE_LOCALES[number];
export const ROUTER = "/interactives/automation-router";
export const LOCAL_KEY = "orion:interactive:automation-router:items";
export const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];
export const INPUT: RouterPayload = {
  scores: { taskShape: 3, dataGravity: 2, governance: 1, reuse: 2 },
  unsure: { taskShape: true, dataGravity: false, governance: false, reuse: false },
  consequentialDecision: false, namedOwner: true, gutAnswer: "cowork",
};

// Deliberately old English results: changing language must not refresh their
// revisit dates, translate user-authored text, or rewrite these stored bytes.
const derived = deriveRouterItem(INPUT, { today: "2026-01-05" });
export const ITEMS = ["First English request", "Second English request"].map((title, index) => ({
  id: `browser-only-${index}`, title,
  description: "User-authored description — keep exactly as written.",
  ...derived, demoSet: null,
  createdAt: "2026-01-05T12:00:00.000Z", updatedAt: "2026-01-05T12:00:00.000Z",
}));

export const test = base.extend<{ isolatedItems: void }>({
  isolatedItems: [async ({ page }, use) => {
    const writes: string[] = [];
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      // Fail closed BEFORE any write can reach the application's database.
      if (!["GET", "HEAD"].includes(request.method())) {
        writes.push(`${request.method()} ${path}`);
        await route.abort("blockedbyclient");
      } else if (path === "/api/user") {
        await route.fulfill({ status: 401, json: { message: "Browser-local test" } });
      } else if (path === "/api/interactives/automation-router/ai-status") {
        await route.fulfill({ json: { available: false } });
      } else if (path.startsWith("/api/interactives/")) {
        writes.push(`Unexpected account read: ${path}`);
        await route.abort("blockedbyclient");
      } else {
        await route.continue();
      }
    });
    await page.addInitScript(({ key, items }) => {
      // Seed once per isolated context; reloads must not conceal a rewrite or
      // reset the language chosen through the real menu.
      if (!sessionStorage.getItem("interactive-fixture-initialized")) {
        localStorage.setItem(key, JSON.stringify(items));
        localStorage.setItem("i18nextLng", "en");
        sessionStorage.setItem("interactive-fixture-initialized", "true");
      }
    }, { key: LOCAL_KEY, items: ITEMS });
    await use();
    expect(writes, "No account reads, writes, AI calls, or real saved requests").toEqual([]);
    expect(await page.evaluate((key) => localStorage.getItem(key), LOCAL_KEY),
      "Language changes and live presentation edits must not persist").toBe(JSON.stringify(ITEMS));
  }, { auto: true }],
});

export async function translations(locale: Locale) {
  const i18n = createInstance();
  await i18n.init({
    lng: locale, fallbackLng: false,
    resources: { [locale]: { translation: { interactives: interactiveTranslations(locale) } } },
    interpolation: { escapeValue: false },
  });
  const t = (key: string, values?: Record<string, unknown>) => String(i18n.t(key, values ?? {}));
  return { t, result: routeRequest(INPUT, "2026-01-05", t) };
}

export async function switchLanguage(page: Page, locale: Locale) {
  const mobile = page.viewportSize()!.width < 640;
  await page.getByTestId(mobile ? "button-mobile-overflow" : "button-language-switcher").click();
  await page.getByTestId(`button-language-${mobile ? "mobile-" : ""}${locale}`).click();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
}

export async function noHorizontalOverflow(page: Page) {
  const sizes = await page.evaluate(() => ({
    body: document.body.scrollWidth,
    html: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  expect(sizes.body, "body fits viewport").toBeLessThanOrEqual(sizes.width + 1);
  expect(sizes.html, "document fits viewport").toBeLessThanOrEqual(sizes.width + 1);
}
