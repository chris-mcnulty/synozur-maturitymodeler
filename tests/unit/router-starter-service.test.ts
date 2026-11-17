import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  call: vi.fn(), insert: vi.fn(), values: vi.fn(), returning: vi.fn(),
  guide: { id: "guide", name: "Shared guide", versionLabel: "1", content: "# Rules\nHuman-reviewed read-only pilots.\n## Platforms\nhttps://www.microsoft.com/" },
  item: {
    id: "item", userId: "owner", title: "Monitor uptime", description: "Read-only response-time monitoring",
    payload: { result: { route: "skill", stop: false }, consequentialDecision: false, namedOwner: false },
  },
}));

vi.mock("../../server/db", () => ({
  db: {
    select: () => {
      let ordered = false;
      const query = {
        from: () => query, innerJoin: () => query, where: () => query,
        limit: async () => ordered ? [] : [{ document: mocks.guide }],
        orderBy: () => { ordered = true; return query; },
      };
      return query;
    },
    insert: mocks.insert,
  },
}));
vi.mock("../../server/services/ai-providers/registry", () => ({
  providerRegistry: {
    get: () => ({ isAvailable: () => true, call: mocks.call }),
    getActiveConfig: async () => ({ providerId: "azure-foundry", modelId: "configured-model" }),
  },
}));
vi.mock("../../shared/interactives/automation-router/payload", () => ({
  deriveRouterItem: (payload: unknown) => ({ payload }),
}));
vi.mock("../../server/services/interactives/items-service", () => ({
  getItem: async () => mocks.item,
}));
// Usage logging is fire-and-forget infrastructure, not part of these provider tests.
// Do not instantiate the real session store through this test's mocked database.
vi.mock("../../server/storage", () => ({
  storage: { createAiUsageLog: vi.fn().mockResolvedValue(undefined) },
}));

import { generateStarter } from "../../server/services/interactives/router-starter-service";

function response(text: string, route = "skill") {
  return JSON.stringify({ status: "ready", output: {
    route, headline: "Create an uptime-checking skill", why: "Repeatable monitoring with human review.",
    where_to_build: "Confirm the approved platform before building.", before_you_start: [],
    starter: { type: "skill_request", title: "Read-only monitoring", text },
    first_experiment: { do: "Check one approved service.", success_looks_like: "A reviewer confirms the result." },
    watch_for: { climb_if: "Scope grows.", step_down_if: "A manual check suffices." },
    governance_notes: ["Keep human review."], flags: [], gut_check: "", sources: ["Platforms"],
  } });
}

describe("Router starter generation validation and retry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.call.mockReset();
    mocks.insert.mockReturnValue({ values: mocks.values });
    mocks.values.mockReturnValue({ returning: mocks.returning });
    mocks.returning.mockResolvedValue([{ id: "plan", content: {} }]);
  });

  it("corrects an ungrounded monitoring URL on retry before persisting", async () => {
    mocks.call.mockResolvedValueOnce(response("Check https://invented.example.com/uptime"))
      .mockResolvedValueOnce(response("Check [approved service URL] and have a human review the result."));
    const result = await generateStarter(mocks.item as any, "en");
    expect(result.plan?.id).toBe("plan");
    expect(mocks.call).toHaveBeenCalledTimes(2);
    const [prompt, options] = mocks.call.mock.calls[1];
    expect(JSON.parse(prompt).reference_guide.allowed_source_urls).toEqual(["https://www.microsoft.com/"]);
    expect(options.systemPrompt).toContain("previous response failed URL grounding validation");
    expect(options.systemPrompt).toContain("All route, governance");
    expect(options.systemPrompt).not.toContain("invented.example.com");
    expect(mocks.insert).toHaveBeenCalledTimes(1);
    expect(mocks.values.mock.calls[0][0].content.starter.text).toContain("[approved service URL]");
  });

  it("accepts grounded links followed by sentence punctuation without retry", async () => {
    mocks.call.mockResolvedValueOnce(response("Read https://www.microsoft.com/."));
    await generateStarter(mocks.item as any, "en");
    expect(mocks.call).toHaveBeenCalledTimes(1);
    expect(mocks.insert).toHaveBeenCalledTimes(1);
  });

  it("does not save a starter when both attempts contain invented URLs", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      mocks.call.mockResolvedValue(response("Check https://invented.example.com/uptime"));
      await expect(generateStarter(mocks.item as any, "en")).rejects.toThrow("could not be generated safely");
      expect(mocks.call).toHaveBeenCalledTimes(2);
      expect(mocks.insert).not.toHaveBeenCalled();
      expect(JSON.stringify(log.mock.calls)).not.toContain("invented.example.com");
    } finally { log.mockRestore(); }
  });

  it("still rejects route disagreement and never persists it", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      mocks.call.mockResolvedValue(response("Check [approved service URL].", "agent"));
      await expect(generateStarter(mocks.item as any, "en")).rejects.toThrow("could not be generated safely");
      expect(mocks.insert).not.toHaveBeenCalled();
    } finally { log.mockRestore(); }
  });

  it("does not retry or persist a governance block", async () => {
    mocks.call.mockResolvedValueOnce(JSON.stringify({ status: "blocked", reason: "Review the consequential decision first." }));
    await expect(generateStarter(mocks.item as any, "en")).rejects.toMatchObject({
      status: 409, message: "Review the consequential decision first.",
    });
    expect(mocks.call).toHaveBeenCalledTimes(1);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
