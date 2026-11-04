import { describe, it, expect } from "vitest";
import { defaultInteractiveSettings, evaluateInteractiveAccess, interactiveSettingsInput, catalogEntry } from "../../shared/interactives/catalog";
import { INTERACTIVES } from "../../shared/interactives/registry";

describe("Interactive catalog policy", () => {
  const defaults = defaultInteractiveSettings();
  const member = { id: "u", role: "user", tenantId: "allowed" };
  it("preserves public Router use by default", () => {
    expect(evaluateInteractiveAccess(defaults).allowed).toBe(true);
  });
  it.each(["draft", "disabled"] as const)("hides %s from regular users including tenant admins", (status) => {
    for (const user of [null, member, { ...member, role: "tenant_admin" }]) {
      expect(evaluateInteractiveAccess({ ...defaults, status }, user)).toEqual({ allowed: false, reason: "not_available" });
    }
    expect(evaluateInteractiveAccess({ ...defaults, status }, { ...member, role: "global_admin" }).reason).toBe("admin_preview");
  });
  it("requires an account for signed-in-only tools", () => {
    const settings = { ...defaults, audience: "signed_in" as const };
    expect(evaluateInteractiveAccess(settings).reason).toBe("sign_in_required");
    expect(evaluateInteractiveAccess(settings, member).allowed).toBe(true);
  });
  it("enforces tenant membership rather than tenant admin role", () => {
    const settings = { ...defaults, audience: "selected_tenants" as const, tenantIds: ["allowed"] };
    expect(evaluateInteractiveAccess(settings).allowed).toBe(false);
    expect(evaluateInteractiveAccess(settings, member).allowed).toBe(true);
    expect(evaluateInteractiveAccess(settings, { ...member, tenantId: null }).reason).toBe("tenant_restricted");
    expect(evaluateInteractiveAccess(settings, { ...member, role: "tenant_admin", tenantId: "other" }).allowed).toBe(false);
  });
  it("rejects empty tenant selection, unsupported settings and unsafe ordering", () => {
    expect(interactiveSettingsInput.safeParse({ ...defaults, audience: "selected_tenants" }).success).toBe(false);
    expect(interactiveSettingsInput.safeParse({ ...defaults, status: "hidden" }).success).toBe(false);
    expect(interactiveSettingsInput.safeParse({ ...defaults, sortOrder: -1 }).success).toBe(false);
    expect(interactiveSettingsInput.safeParse({ ...defaults, sortOrder: 1.5 }).success).toBe(false);
    expect(interactiveSettingsInput.safeParse({ ...defaults, title: " " }).success).toBe(false);
  });
  it("resolves display overrides without changing registered routes", () => {
    const entry = catalogEntry(INTERACTIVES[0], { ...defaults, title: "My tool", description: "New description" });
    expect(entry.title).toBe("My tool");
    expect(entry.descriptionOverride).toBe("New description");
    expect(entry.path).toBe(INTERACTIVES[0].path);
  });
});
