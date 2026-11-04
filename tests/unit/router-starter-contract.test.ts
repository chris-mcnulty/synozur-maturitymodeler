import { describe, expect, it } from "vitest";
import { guideWarnings, STARTER_TYPES, starterOutputSchema } from "../../shared/interactives/automation-router/starter";

describe("Starter grounding contract", () => {
  it("requires resolving placeholder references before activation", () => {
    expect(guideWarnings("# Guide\n| Copilot | [verify] | [link] | [date] |")).toHaveLength(1);
    expect(guideWarnings("# Guide\n## Rules\nConfirm availability before building.")).toEqual([]);
    expect(guideWarnings("# Guide\nRun the prompt on [date].\nResolve reference placeholders such as [verify] before activation.")).toEqual([]);
    expect(guideWarnings("Unstructured content without section headings")).toHaveLength(1);
  });
  it("maps Stop to safe-alternative starters, never agent instructions", () => {
    expect(STARTER_TYPES.do_not_automate).toBe("stop_alternative");
    expect(STARTER_TYPES.cowork).toBe("cowork_task");
    expect(STARTER_TYPES.skill).toBe("skill_request");
  });
  it("rejects partial outputs rather than inventing missing fields", () => {
    expect(starterOutputSchema.safeParse({ route: "skill", headline: "Build a skill" }).success).toBe(false);
  });
});
