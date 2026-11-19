import { useMemo, useState } from "react";
import { filterDirectoryModels, type DirectoryModel } from "@/lib/model-directory";
import { Archive, ArchiveRestore, BarChart3, Copy, Database, Edit, Eye, FileSpreadsheet, FileText, MoreHorizontal, Search, Star, Trash } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type { DirectoryModel } from "@/lib/model-directory";
type ModelActions = {
  onEdit(model: DirectoryModel): void;
  onImportExport(model: DirectoryModel): void;
  onView(model: DirectoryModel): void;
  onMaturityScale(model: DirectoryModel): void;
  onExportInterview(model: DirectoryModel): void;
  onDuplicate(model: DirectoryModel): void;
  onArchive(model: DirectoryModel): void;
  onDeleteData(model: DirectoryModel): void;
  onDelete(model: DirectoryModel): void;
  onToggleFeatured(model: DirectoryModel): void;
  duplicatePending: boolean;
  archivePending: boolean;
  assessmentCount(model: DirectoryModel): number;
};

export function ModelDirectory({ models, tenants = [], actions }: { models: DirectoryModel[]; tenants?: Array<{ id: string; name: string }>; actions: ModelActions }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [visibility, setVisibility] = useState("all");
  const [tenant, setTenant] = useState("all");
  const [sort, setSort] = useState("name");
  const filtered = useMemo(() => filterDirectoryModels(models, {
    search, status, visibility, tenant, sort,
  }), [models, search, status, visibility, tenant, sort]);

  return <section className="space-y-3" aria-label="Assessment model directory">
    <div className="flex flex-wrap gap-2">
      <div className="relative min-w-48 flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Search models" placeholder="Search models" value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" />
      </div>
      <Select value={status} onValueChange={setStatus}><SelectTrigger aria-label="Filter by status" className="w-full sm:w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="published">Published</SelectItem><SelectItem value="draft">Draft</SelectItem><SelectItem value="archived">Archived</SelectItem></SelectContent></Select>
      <Select value={visibility} onValueChange={setVisibility}><SelectTrigger aria-label="Filter by visibility" className="w-full sm:w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All visibility</SelectItem><SelectItem value="public">Public</SelectItem><SelectItem value="private">Private</SelectItem><SelectItem value="individual">Individual</SelectItem></SelectContent></Select>
      <Select value={sort} onValueChange={setSort}><SelectTrigger aria-label="Sort models" className="w-full sm:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="name">Name</SelectItem><SelectItem value="status">Status</SelectItem><SelectItem value="questions">Most questions</SelectItem></SelectContent></Select>
      {models.some((model) => !!model.ownerTenantId) && <Select value={tenant} onValueChange={setTenant}><SelectTrigger aria-label="Filter by tenant" className="w-full sm:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All tenants</SelectItem>{[...new Set(models.map((model) => model.ownerTenantId).filter((id): id is string => !!id))].map((id) => <SelectItem key={id} value={id}>{tenants.find((item) => item.id === id)?.name ?? id}</SelectItem>)}</SelectContent></Select>}
    </div>
    <p className="text-xs text-muted-foreground" role="status">{filtered.length} of {models.length} models</p>
    {filtered.length === 0 ? <div className="rounded-xl border border-dashed p-8 text-center"><p className="font-medium">{models.length ? "No models match these filters" : "No models found"}</p><p className="mt-1 text-sm text-muted-foreground">{models.length ? "Adjust your search or filters to see more models." : "Create or import an assessment model to get started."}</p></div> : <div className="overflow-hidden rounded-xl border bg-card">
      <ul className="divide-y">
        {filtered.map((model) => {
          const statusLabel = model.status || "draft";
          return <li key={model.id} className="flex min-w-0 items-center gap-3 px-3 py-3 sm:gap-5 sm:px-4" data-testid={`model-row-${model.id}`}>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="truncate font-semibold" title={model.name}>{model.name}</h3>
                <Badge variant={statusLabel === "published" ? "default" : statusLabel === "archived" ? "outline" : "secondary"}>{statusLabel}</Badge>
                <Badge variant="outline">{model.visibility || "public"}</Badge>
                {model.featured && <Badge variant="outline" className="border-yellow-500/30 bg-yellow-500/10 text-yellow-800 dark:text-yellow-300"><Star className="mr-1 h-3 w-3 fill-current" />Featured</Badge>}
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground" title={`/${model.slug}`}>/{model.slug}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                <span className="sm:hidden">{model.questionCount ?? 0} questions · {actions.assessmentCount(model)} assessments</span>
                <span className="hidden sm:inline">{model.dimensionCount ?? 0} dimensions · {model.questionCount ?? 0} questions · {actions.assessmentCount(model)} assessments</span>
                {model.ownerTenantId && <span> · {tenants.find((item) => item.id === model.ownerTenantId)?.name ?? `Tenant ${model.ownerTenantId}`}</span>}
              </p>
            </div>
            <Button size="sm" variant="outline" className="shrink-0" onClick={() => actions.onEdit(model)} data-testid={`button-edit-${model.id}`}><Edit className="mr-2 hidden h-3.5 w-3.5 sm:block" />Edit</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`More actions for ${model.name}`} data-testid={`button-model-actions-${model.id}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>More actions</DropdownMenuLabel><DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => actions.onToggleFeatured(model)}><Star />{model.featured ? "Remove from featured" : "Mark as featured"}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.onView(model)}><Eye />View model</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.onImportExport(model)}><FileSpreadsheet />Import / Export</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.onMaturityScale(model)}><BarChart3 />Maturity scale</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.onExportInterview(model)}><FileText />Export interview guide</DropdownMenuItem>
                <DropdownMenuItem disabled={actions.duplicatePending} onSelect={() => actions.onDuplicate(model)}><Copy />Duplicate model</DropdownMenuItem>
                <DropdownMenuItem disabled={actions.archivePending} onSelect={() => actions.onArchive(model)}>{model.status === "archived" ? <ArchiveRestore /> : <Archive />}{model.status === "archived" ? "Restore from archive" : "Archive model"}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => actions.onDeleteData(model)}><Database className="text-destructive" />Delete assessment data</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.onDelete(model)} className="text-destructive focus:text-destructive"><Trash />Delete model</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>;
        })}
      </ul>
    </div>}
  </section>;
}
