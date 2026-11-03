import {
  test, expect, INTERACTIVE_LOCALES, ITEMS, INPUT, ROUTER, VIEWPORTS,
  translations, switchLanguage, noHorizontalOverflow,
} from "./helpers/interactive-fixtures";
import { SIGNAL_KEYS, RUNGS } from "../../shared/interactives/automation-router/content";

// Browser-only records, anonymous auth, and a fail-closed API write guard.
// No signup, seeding, save/delete, or cleanup against the application database.
test.use({ video: "off" });

for (const locale of INTERACTIVE_LOCALES) {
  test.describe(`Interactives / ${locale}`, () => {
    test("live language switching preserves an unsaved draft at every breakpoint", async ({ page }) => {
      const { t } = await translations(locale);
      await page.goto(ROUTER);
      await page.getByTestId("input-request-title").fill("Unsaved multilingual draft");
      await page.getByTestId("input-request-description").fill("Do not translate or discard my draft.");
      for (const signal of SIGNAL_KEYS) {
        await page.getByTestId(`radio-${signal}-${INPUT.scores[signal]}`).click();
      }
      await page.getByTestId("checkbox-unsure-taskShape").click();
      await page.getByTestId("radio-consequentialDecision-no").click();
      await page.getByTestId("radio-namedOwner-yes").click();
      await page.getByTestId("select-gut-answer").click();
      const english = await translations("en");
      await page.getByRole("option", { name: english.t("interactives.content.rungs.cowork.label"), exact: true }).click();

      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        // A round trip catches RTL -> LTR as well as English -> target locale.
        for (const language of [locale, "en"] as const) {
          await switchLanguage(page, language);
          const expected = language === locale ? t : english.t;
          await expect(page.getByRole("heading", { level: 1 })).toHaveText(expected("interactives.ui.title"));
          await expect(page.getByTestId("input-request-title")).toHaveValue("Unsaved multilingual draft");
          await expect(page.getByTestId("input-request-description")).toHaveValue("Do not translate or discard my draft.");
          for (const signal of SIGNAL_KEYS) {
            await expect(page.getByTestId(`radio-${signal}-${INPUT.scores[signal]}`)).toHaveAttribute("aria-checked", "true");
          }
          await expect(page.getByTestId("checkbox-unsure-taskShape")).toHaveAttribute("aria-checked", "true");
          await expect(page.getByTestId("radio-consequentialDecision-no")).toHaveAttribute("aria-checked", "true");
          await expect(page.getByTestId("radio-namedOwner-yes")).toHaveAttribute("aria-checked", "true");
          await expect(page.getByTestId("select-gut-answer")).toHaveText(expected("interactives.content.rungs.cowork.label"));
          const localized = await translations(language);
          await expect(page.getByTestId("text-route-summary")).toHaveText(localized.result.summary);
          await expect(page.getByTestId("button-save-request")).toBeEnabled();
          await noHorizontalOverflow(page);
        }
      }
    });

    test("saved English results and printable cards localize without rewriting records", async ({ page }) => {
      const { t, result } = await translations(locale);
      await page.goto(`${ROUTER}?item=${ITEMS[0].id}`);
      await switchLanguage(page, locale);
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      const revisit = new Date(`${ITEMS[0].revisitDate}T12:00:00`).toLocaleDateString(locale, {
        year: "numeric", month: "long", day: "numeric",
      });
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        await expect(page.getByTestId("input-request-title")).toHaveValue(ITEMS[0].title);
        await expect(page.getByTestId("input-request-description")).toHaveValue(ITEMS[0].description);
        await expect(page.getByTestId("text-route")).toHaveText(t(`interactives.content.rungs.${result.route}.label`));
        await expect(page.getByTestId("text-route-summary")).toHaveText(result.summary);
        await expect(page.getByTestId("text-revisit")).toContainText(revisit);
        await expect(page.getByTestId("button-save-request")).toBeDisabled();
        await noHorizontalOverflow(page);
      }
      await page.getByTestId("link-routing-card").click();
      await expect(page).toHaveURL(`${ROUTER}/card/${ITEMS[0].id}`);
      const card = page.getByTestId("routing-card");
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        await expect(card.getByRole("heading", { level: 1 })).toHaveText(ITEMS[0].title);
        await expect(card).toContainText(ITEMS[0].description);
        await expect(card).toContainText(result.summary);
        await expect(card).toContainText(revisit);
        await expect(card).toContainText(t(`interactives.content.rungs.${result.route}.label`));
        await expect(card).not.toContainText("interactives.");
        await noHorizontalOverflow(page);
      }
    });

    test("presentation fits responsive viewports and supports directional keyboard navigation", async ({ page }) => {
      const { t } = await translations(locale);
      await page.goto(`${ROUTER}?item=${ITEMS[0].id}`);
      await switchLanguage(page, locale);
      await page.getByTestId("link-present-item").click();
      const frame = page.getByTestId("presentation-frame");
      const stage = frame.locator("section");
      const grid = page.getByTestId("routing-grid-stage");
      await expect(stage).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
      await expect(page.getByTestId("text-stage-title")).toHaveText(ITEMS[0].title);

      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        // The transformed 1920x1080 canvas must fit inside the viewport.
        await expect.poll(async () => {
          const box = (await stage.boundingBox())!;
          return box.x >= -1 && box.y >= -1 &&
            box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1;
        }).toBe(true);
        const headers = grid.locator("thead th[scope=col]");
        await expect(headers).toHaveCount(5);
        const xs: number[] = [];
        for (const [index, rung] of RUNGS.entries()) {
          await expect(headers.nth(index + 1)).toHaveText(t(`interactives.content.rungs.${rung}.label`));
          xs.push((await headers.nth(index + 1).boundingBox())!.x);
        }
        for (let index = 1; index < xs.length; index++) {
          expect(locale === "ar" ? xs[index] < xs[index - 1] : xs[index] > xs[index - 1],
            "rungs follow reading direction, not merely DOM order").toBe(true);
        }
        for (const signal of SIGNAL_KEYS) {
          for (const score of [1, 2, 3, 4]) {
            await expect(page.getByTestId(`grid-cell-${signal}-${score}`)).toHaveAttribute("aria-pressed", String(INPUT.scores[signal] === score));
          }
        }
        await noHorizontalOverflow(page);
      }

      await frame.focus();
      await page.keyboard.press("Space");
      await expect(page.getByTestId("text-stage-routed")).toBeVisible();
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("text-stage-routed")).toBeHidden();
      const next = locale === "ar" ? "ArrowLeft" : "ArrowRight";
      const previous = locale === "ar" ? "ArrowRight" : "ArrowLeft";
      await page.keyboard.press(previous); // First-slide boundary.
      await expect(page.getByTestId("text-stage-title")).toHaveText(ITEMS[0].title);
      await page.keyboard.press(next);
      await expect(page.getByTestId("text-stage-title")).toHaveText(ITEMS[1].title);
      await page.keyboard.press(next); // Last-slide boundary.
      await expect(page.getByTestId("text-stage-title")).toHaveText(ITEMS[1].title);
      await page.keyboard.press("PageUp");
      await expect(page.getByTestId("text-stage-title")).toHaveText(ITEMS[0].title);
      await page.keyboard.press("PageDown");
      await expect(page.getByTestId("text-stage-title")).toHaveText(ITEMS[1].title);
      await page.keyboard.press(previous);

      // DOM tab order follows score order even when the columns run right-to-left.
      const first = page.getByTestId("grid-cell-taskShape-1");
      await first.focus();
      await page.keyboard.press("Tab");
      await expect(page.getByTestId("grid-cell-taskShape-2")).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(first).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(first).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("text-stage-routed")).toBeHidden();
      const fourth = page.getByTestId("grid-cell-taskShape-4");
      await fourth.focus();
      await page.keyboard.press("Space");
      await expect(fourth).toHaveAttribute("aria-pressed", "true");
      await expect(page.getByTestId("text-stage-routed")).toBeHidden();
      await frame.focus();
      await page.keyboard.press("r");
      await expect(page.getByTestId(`grid-cell-taskShape-${INPUT.scores.taskShape}`)).toHaveAttribute("aria-pressed", "true");
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL(ROUTER);
      await expect(frame).toBeHidden();
    });
  });
}
