import { afterEach, describe, expect, it, vi } from "vitest";
import { AzureFoundryProvider } from "../../server/services/ai-providers/azure-foundry";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers(); });
describe("Foundry content-free transport timing", () => {
  it("records HTTP attempts and retry backoff without logging a private error body", async () => {
    vi.useFakeTimers();
    const provider = new AzureFoundryProvider();
    vi.spyOn(provider, "isAvailable").mockReturnValue(true);
    // Use synthetic settings, never read real keys or endpoints in this test.
    vi.spyOn(provider as any, "baseUrl", "get").mockReturnValue("https://foundry.example");
    vi.spyOn(provider as any, "apiKey", "get").mockReturnValue("synthetic");
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: { message: "PRIVATE CONTENT" } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ choices: [{ message: { content: "PRIVATE OUTPUT" } }] }) });
    vi.stubGlobal("fetch", fetchMock);
    const events = vi.fn();
    const call = provider.call("PRIVATE PROMPT", {
      systemPrompt: "PRIVATE GUIDE", contentSafeLogging: true, onTransportTiming: events, modelOverride: "gpt-5.4",
    });
    await vi.runAllTimersAsync();
    await expect(call).resolves.toBe("PRIVATE OUTPUT");
    expect(events.mock.calls.map(([e]) => e.kind)).toEqual(["attempt", "retry_wait", "attempt"]);
    expect(events.mock.calls[1][0]).toMatchObject({ durationMs: 2000, modelId: "gpt-5.4" });
    expect(JSON.stringify(events.mock.calls)).not.toContain("PRIVATE");
    expect(JSON.stringify(error.mock.calls)).not.toContain("PRIVATE");
    const submitted = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(submitted.max_completion_tokens).toBe(8192);
    expect(submitted.messages[1].content).toBe("PRIVATE PROMPT");
  });
});
