import { describe, expect, it } from "vitest";
import { createInstance } from "i18next";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nextProvider } from "react-i18next";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { INTERACTIVE_LOCALES, interactiveTranslations } from "../../client/src/lib/interactives/translations";
import { RoutingGrid } from "../../client/src/components/interactives/automation-router/RoutingGrid";
import { SIGNAL_KEYS, RUNGS, IGNITE_DEMO_SEEDS } from "../../shared/interactives/automation-router/content";
import { routeRequest, type RouterInput } from "../../shared/interactives/automation-router/routing";
import type { RouterTranslate } from "../../shared/interactives/automation-router/messages";
import { parseLines, parseTitledCsv } from "../../shared/interactives/csv";

const today = "2026-11-03";
const base: RouterInput = {
  scores: { taskShape: 2, dataGravity: 2, governance: 1, reuse: 2 },
  unsure: { taskShape: false, dataGravity: false, governance: false, reuse: false },
  consequentialDecision: false, namedOwner: null,
};

async function translator(locale: typeof INTERACTIVE_LOCALES[number]) {
  const i18n = createInstance();
  await i18n.init({
    lng: locale, fallbackLng: false, initImmediate: false,
    resources: { [locale]: { translation: { interactives: interactiveTranslations(locale) } } },
    interpolation: { escapeValue: false },
  });
  const t: RouterTranslate = (key, values) => i18n.t(key, values ?? {});
  return { i18n, t };
}

function leaves(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object") return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    // Shared English content also contains engine metadata, not display strings.
    key === "key" || key === "score" ? [] : leaves(child, prefix ? `${prefix}.${key}` : key),
  );
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(file) : /\.tsx?$/.test(file) ? [file] : [];
  });
}

describe("Automation Router translation coverage", () => {
  for (const locale of INTERACTIVE_LOCALES) {
    it(`${locale}: provides every display key and every static UI reference without fallback`, async () => {
      const { i18n, t } = await translator(locale);
      const required = leaves(interactiveTranslations("en"));
      for (const key of required) {
        expect(i18n.exists(`interactives.${key}`), key).toBe(true);
        expect(t(`interactives.${key}`), key).not.toBe("");
      }
      const sources = [
        ...sourceFiles("client/src/components/interactives"),
        ...sourceFiles("client/src/pages/interactives"),
        "client/src/pages/Interactives.tsx",
      ];
      for (const file of sources) {
        const text = readFileSync(file, "utf8");
        for (const match of text.matchAll(/t\("(interactives\.[^"]+)"/g)) {
          // pendingLocal uses i18next plural suffix resolution.
          expect(i18n.exists(match[1], { count: 2 }), `${file}: ${match[1]}`).toBe(true);
        }
      }
      for (const signal of SIGNAL_KEYS) {
        expect(t(`interactives.content.signals.${signal}.question`)).not.toContain("interactives.");
        for (const score of [1, 2, 3, 4]) {
          expect(t(`interactives.content.signals.${signal}.anchors.${score}`)).not.toContain("interactives.");
        }
      }
      for (const rung of RUNGS) {
        expect(t(`interactives.content.rungs.${rung}.description`)).not.toContain("interactives.");
      }
    });

    it(`${locale}: translates all rationale branches without changing routing decisions`, async () => {
      const { t } = await translator(locale);
      const cases: RouterInput[] = [
        base,
        ...IGNITE_DEMO_SEEDS.map((seed) => ({ ...base, ...seed })),
        { ...base, scores: { ...base.scores, taskShape: null, dataGravity: null } },
        { ...base, scores: { ...base.scores, taskShape: null }, consequentialDecision: true },
        { ...base, scores: { ...base.scores, taskShape: 4 } },
        { ...base, scores: { ...base.scores, reuse: 4 } },
        { ...base, unsure: { ...base.unsure, taskShape: true, dataGravity: true } },
        { ...base, scores: { ...base.scores, taskShape: 3 }, unsure: { ...base.unsure, taskShape: true } },
        { ...base, scores: { ...base.scores, taskShape: 3 }, unsure: { ...base.unsure, dataGravity: true } },
      ];
      for (const input of cases) {
        const english = routeRequest(input, today);
        const translated = routeRequest(input, today, t);
        for (const field of ["route", "scoreRoute", "status", "stop", "decidingSignals", "appliedRules", "revisitDate", "missingSignals", "ownerMissing"] as const) {
          expect(translated[field], field).toEqual(english[field]);
        }
        const sentences = [
          translated.summary, ...Object.values(translated.signalRationales),
          translated.ownerWarning, translated.humanInTheLoopAlternative,
          translated.whatWouldChange.up, translated.whatWouldChange.down,
        ].filter((v): v is string => v !== null);
        for (const sentence of sentences) {
          expect(sentence).not.toMatch(/interactives\.|\{\{|\bundefined\b/);
        }
        if (locale !== "en") {
          expect(translated.summary).not.toBe(english.summary);
          for (const signal of SIGNAL_KEYS) expect(translated.signalRationales[signal]).not.toBe(english.signalRationales[signal]);
          if (translated.whatWouldChange.up) expect(translated.whatWouldChange.up).not.toBe(english.whatWouldChange.up);
          if (translated.whatWouldChange.down) expect(translated.whatWouldChange.down).not.toBe(english.whatWouldChange.down);
        }
      }
    });

    it(`${locale}: translates CSV validation and stage grid labels`, async () => {
      const { t, i18n } = await translator(locale);
      for (const issues of [
        parseTitledCsv("", t).issues,
        parseTitledCsv("name\nexample", t).issues,
        parseTitledCsv("title,description\n,empty\n" + "x".repeat(301) + ",\nvalid," + "x".repeat(4001), t).issues,
        parseLines("x".repeat(301), t).issues,
      ]) {
        expect(issues.length).toBeGreaterThan(0);
        expect(JSON.stringify(issues)).not.toMatch(/interactives\.|\{\{/);
      }
      const markup = renderToStaticMarkup(createElement(I18nextProvider, { i18n },
        createElement(RoutingGrid, {
          scores: base.scores, decidingSignals: ["taskShape"], unsure: { ...base.unsure, taskShape: true },
          stop: false, variant: "stage", onSelect: () => {},
        }),
      ));
      expect(markup).toContain(`dir="${locale === "ar" ? "rtl" : "ltr"}"`);
      expect(markup).toContain('data-testid="routing-grid-stage"');
      expect(markup.match(/aria-pressed="true"/g)).toHaveLength(4);
      expect(markup).not.toMatch(/interactives\.|\{\{/);
      expect(markup).toContain(t("interactives.content.signals.taskShape.label"));
      expect(markup).toContain(t("interactives.ui.unsureParen"));
    });
  }

  it("uses Arabic plural forms for saved requests", async () => {
    const { t } = await translator("ar");
    for (const count of [0, 1, 2, 3, 11, 102]) {
      const text = t("interactives.pendingLocal", { count });
      expect(text).toMatch(/[\u0600-\u06ff]/);
      expect(text).not.toMatch(/interactives\.|\{\{|requests/);
    }
  });
});
