import type { Model } from "@shared/schema";

export type DirectoryModel = Model & { dimensionCount?: number; questionCount?: number };
export type ModelDirectoryFilters = {
  search: string;
  status: string;
  visibility: string;
  tenant: string;
  sort: string;
};

export function filterDirectoryModels(models: DirectoryModel[], filters: ModelDirectoryFilters) {
  const query = filters.search.trim().toLowerCase();
  return models.filter((model) => {
    const text = `${model.name} ${model.slug} ${model.description ?? ""}`.toLowerCase();
    return text.includes(query) &&
      (filters.status === "all" || (model.status || "draft") === filters.status) &&
      (filters.visibility === "all" || (model.visibility || "public") === filters.visibility) &&
      (filters.tenant === "all" || model.ownerTenantId === filters.tenant);
  }).sort((a, b) => filters.sort === "questions"
    ? (b.questionCount ?? 0) - (a.questionCount ?? 0) || a.name.localeCompare(b.name)
    : filters.sort === "status"
      ? (a.status || "draft").localeCompare(b.status || "draft") || a.name.localeCompare(b.name)
      : a.name.localeCompare(b.name));
}
