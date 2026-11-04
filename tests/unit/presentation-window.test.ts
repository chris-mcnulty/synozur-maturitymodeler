import { afterEach, describe, expect, it, vi } from "vitest";
import type { MouseEvent } from "react";
import { openPresentationPopout, presentationWindowUrl } from "../../client/src/lib/interactives/presentation-window";

function click(overrides = {}) {
  return { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false,
    currentTarget: { href: "https://orion.example/interactives/automation-router/present?popout=1" },
    preventDefault: vi.fn(), ...overrides } as unknown as MouseEvent<HTMLAnchorElement>;
}
afterEach(() => vi.unstubAllGlobals());
describe("Presentation pop-out", () => {
  it("opens a resizable named window without navigating the main screen", () => {
    const focus = vi.fn(), open = vi.fn(() => ({ focus }));
    vi.stubGlobal("window", { open });
    const event = click();
    openPresentationPopout(event);
    expect(open).toHaveBeenCalledWith(event.currentTarget.href, "orion-automation-router-presentation",
      expect.stringContaining("popup=yes"));
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledOnce();
  });
  it("preserves the ordinary new-tab fallback when popups are blocked", () => {
    vi.stubGlobal("window", { open: vi.fn(() => null) });
    const event = click(); openPresentationPopout(event);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
  it("respects modified clicks", () => {
    const open = vi.fn(); vi.stubGlobal("window", { open });
    openPresentationPopout(click({ ctrlKey: true }));
    expect(open).not.toHaveBeenCalled();
  });
  it("preserves selected-request identity safely in the pop-out URL", () => {
    const url = new URL(presentationWindowUrl("id/&test"), "https://orion.example");
    expect(url.searchParams.get("item")).toBe("id/&test");
    expect(url.searchParams.get("popout")).toBe("1");
    expect(new URL(presentationWindowUrl(), url.origin).searchParams.has("item")).toBe(false);
  });
});
