import { describe, expect, it } from "vitest";
import { filterDirectoryModels, type DirectoryModel, type ModelDirectoryFilters } from "../../client/src/lib/model-directory";

const models = [
  { id: "b", name: "Beta", slug: "beta-model", description: "Governance", status: "published", visibility: "private", ownerTenantId: "tenant-b", questionCount: 12 },
  { id: "a", name: "Alpha", slug: "alpha-model", description: "AI strategy", status: "draft", visibility: "public", ownerTenantId: "tenant-a", questionCount: 8 },
  { id: "c", name: "Gamma", slug: "gamma-model", description: "", status: "archived", visibility: "private", ownerTenantId: "tenant-a", questionCount: 12 },
] as DirectoryModel[];
const defaults: ModelDirectoryFilters = { search: "", status: "all", visibility: "all", tenant: "all", sort: "name" };
const select = (updates: Partial<ModelDirectoryFilters>) => filterDirectoryModels(models, { ...defaults, ...updates }).map(model => model.id);

describe("Model management filtering and sorting", () => {
  it("sorts by name without mutating the API response", () => {
    expect(select({})).toEqual(["a", "b", "c"]);
    expect(models.map(model => model.id)).toEqual(["b", "a", "c"]);
  });
  it("searches titles, slugs and descriptions without case or whitespace sensitivity", () => {
    expect(select({ search: " GOVERNANCE " })).toEqual(["b"]);
    expect(select({ search: "alpha-model" })).toEqual(["a"]);
  });
  it("updates results when the selected tenant changes", () => {
    expect(select({ tenant: "tenant-a" })).toEqual(["a", "c"]);
    expect(select({ tenant: "tenant-b" })).toEqual(["b"]);
  });
  it("combines status, visibility and tenant filters", () => {
    expect(select({ status: "archived", visibility: "private", tenant: "tenant-a" })).toEqual(["c"]);
    expect(select({ status: "published", visibility: "public" })).toEqual([]);
  });
  it("sorts question counts with stable alphabetical ties", () => {
    expect(select({ sort: "questions" })).toEqual(["b", "c", "a"]);
  });
  it("handles an empty catalog", () => {
    expect(filterDirectoryModels([], defaults)).toEqual([]);
  });
});
