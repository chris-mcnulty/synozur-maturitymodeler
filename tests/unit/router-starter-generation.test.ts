import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { requestRouterStarter, starterGenerationKey, starterStatusKey, starterDialogKey, transferStarterDialog, type Envelope } from "../../client/src/hooks/use-router-starter";

const mocks = vi.hoisted(() => ({ apiRequest: vi.fn() }));
vi.mock("../../client/src/lib/queryClient", () => ({ apiRequest: mocks.apiRequest }));
const clients: QueryClient[] = [];
function client() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(queryClient); return queryClient;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
const result: Envelope = {
  plan: { id: "plan", guideVersion: "1.1", locale: "en", createdAt: "2026-11-04",
    content: { route: "prompt", headline: "Draft the report", why: "A bounded draft.",
      where_to_build: "https://copilot.cloud.microsoft/home", before_you_start: ["Choose an input."],
      starter: { type: "prompt", title: "Report", text: "Draft a report." },
      first_experiment: { do: "Try one example.", success_looks_like: "Accurate." },
      watch_for: { climb_if: "Governed actions.", step_down_if: "Not needed." },
      governance_notes: ["Human review."], flags: [], gut_check: "Prompt fits.", sources: [] } },
  stale: false, guideAvailable: true,
};
afterEach(() => { clients.forEach((queryClient) => queryClient.clear()); clients.length = 0; vi.resetAllMocks(); });
describe("Starter generation independent of the modal", () => {
  it("preserves an open modal when a new request receives its saved ID", () => {
    const queryClient = client();
    queryClient.setQueryData(starterDialogKey(null, "en"), true);
    transferStarterDialog(queryClient, null, "saved-item", "en");
    expect(queryClient.getQueryData(starterDialogKey("saved-item", "en"))).toBe(true);
    expect(queryClient.getQueryData(starterDialogKey(null, "en"))).toBe(false);
    queryClient.setQueryData(starterDialogKey(null, "en"), false);
    transferStarterDialog(queryClient, null, "another-item", "en");
    expect(queryClient.getQueryData(starterDialogKey("another-item", "en"))).toBe(false);
  });
  it("keeps one request running after its observer closes and supports reopening", async () => {
    const queryClient = client(), pending = deferred<Envelope>();
    mocks.apiRequest.mockReturnValue(pending.promise);
    const options = { queryKey: starterGenerationKey("item", "en"), enabled: false };
    const observer = new QueryObserver(queryClient, options);
    const unsubscribe = observer.subscribe(() => {});
    const first = requestRouterStarter(queryClient, "item", "en");
    expect(observer.getCurrentResult().fetchStatus).toBe("fetching");
    unsubscribe(); observer.destroy();
    const reopened = new QueryObserver(queryClient, options);
    const stop = reopened.subscribe(() => {});
    expect(reopened.getCurrentResult().fetchStatus).toBe("fetching");
    const duplicate = requestRouterStarter(queryClient, "item", "en");
    expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
    pending.resolve(result); await Promise.all([first, duplicate]);
    expect(queryClient.getQueryData(starterStatusKey("item", "en"))).toEqual(result);
    expect(reopened.getCurrentResult().data).toEqual(result);
    stop(); reopened.destroy();
  });
  it("does not let an older status read overwrite completed generation", async () => {
    const queryClient = client(), oldStatus = deferred<Envelope>();
    const oldRead = queryClient.fetchQuery({
      queryKey: starterStatusKey("item", "en"), queryFn: () => oldStatus.promise,
    }).catch(() => undefined);
    mocks.apiRequest.mockResolvedValue(result);
    await requestRouterStarter(queryClient, "item", "en");
    oldStatus.resolve({ plan: null, stale: false, guideAvailable: true });
    await oldRead;
    expect(queryClient.getQueryData(starterStatusKey("item", "en"))).toEqual(result);
  });
  it("keeps results isolated by request and language and does not retry failed POSTs", async () => {
    const queryClient = client();
    mocks.apiRequest.mockRejectedValue(new Error("Unavailable"));
    await expect(requestRouterStarter(queryClient, "item", "en")).rejects.toThrow("Unavailable");
    expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(starterStatusKey("other", "en"))).toBeUndefined();
    expect(queryClient.getQueryData(starterStatusKey("item", "fr"))).toBeUndefined();
    mocks.apiRequest.mockResolvedValue(result);
    await requestRouterStarter(queryClient, "item", "en");
    expect(mocks.apiRequest).toHaveBeenCalledTimes(2);
  });
});
