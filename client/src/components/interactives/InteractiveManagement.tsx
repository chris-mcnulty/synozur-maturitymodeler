import { lazy, Suspense, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, BookOpen, RefreshCw, Save, Sparkles } from "lucide-react";
import type { CatalogEntry, InteractiveSettings } from "@shared/interactives/catalog";
import { content as judgmentContent } from "@shared/interactives/judgment-boundary/config";

type Tenant = { id: string; name: string };
type AdminResponse = { interactives: CatalogEntry[]; tenants: Tenant[] };
const catalogKey = ["/api/interactives/catalog"];
const adminKey = ["/api/admin/interactives"];
const RouterGroundingManagement = lazy(() =>
  import("./RouterGroundingManagement").then((module) => ({ default: module.RouterGroundingManagement })),
);

function InteractiveForm({ entry, tenants }: { entry: CatalogEntry; tenants: Tenant[] }) {
  const [groundingOpen, setGroundingOpen] = useState(false);
  const [form, setForm] = useState<InteractiveSettings>({
    status: entry.status,
    audience: entry.audience,
    tenantIds: entry.tenantIds ?? [],
    featured: entry.featured,
    sortOrder: entry.sortOrder,
    title: entry.titleOverride,
    description: entry.descriptionOverride,
  });
  const [notice, setNotice] = useState("");
  const mutation = useMutation({
    mutationFn: () => apiRequest(`/api/admin/interactives/${encodeURIComponent(entry.slug)}`, "PUT", form),
    onSuccess: async () => {
      setNotice("Saved. Catalog and access permissions refreshed.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKey }),
        queryClient.invalidateQueries({ queryKey: catalogKey }),
        queryClient.invalidateQueries({ queryKey: ["/api/interactives", entry.slug, "access"] }),
      ]);
    },
    onError: (error: Error) => setNotice(error.message || "Changes could not be saved."),
  });
  const toggleTenant = (id: string, checked: boolean) =>
    setForm((old) => ({
      ...old,
      tenantIds: checked ? [...old.tenantIds, id] : old.tenantIds.filter((tenantId) => tenantId !== id),
    }));

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b bg-muted/20">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-lg">{entry.title}</CardTitle>
            <CardDescription className="mt-1">{entry.slug} · {entry.path}</CardDescription>
          </div>
          <Badge variant={entry.status === "published" ? "default" : "secondary"}>{entry.status}</Badge>
        </div>
      </CardHeader>
      <CardContent className="grid gap-x-7 gap-y-5 p-5 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`title-${entry.slug}`}>Display title override</Label>
          <Input id={`title-${entry.slug}`} maxLength={160} placeholder={entry.title} value={form.title ?? ""} onChange={(e) => setForm({ ...form, title: e.target.value || null })} />
          <p className="text-xs text-muted-foreground">Leave blank to use the translated default title.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`description-${entry.slug}`}>Description override</Label>
          <Textarea id={`description-${entry.slug}`} maxLength={1200} rows={3} placeholder={entry.description} value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value || null })} />
          <p className="text-xs text-muted-foreground">Leave blank to use the translated default description.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`interactive-status-${entry.slug}`}>Status</Label>
          <Select value={form.status} onValueChange={(status) => setForm({ ...form, status: status as InteractiveSettings["status"] })}>
            <SelectTrigger id={`interactive-status-${entry.slug}`} aria-label={`Status for ${entry.title}`}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="disabled">Disabled</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`interactive-audience-${entry.slug}`}>Audience</Label>
          <Select value={form.audience} onValueChange={(audience) => setForm({ ...form, audience: audience as InteractiveSettings["audience"] })}>
            <SelectTrigger id={`interactive-audience-${entry.slug}`} aria-label={`Audience for ${entry.title}`}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="everyone">Everyone</SelectItem>
              <SelectItem value="signed_in">Signed-in users</SelectItem>
              <SelectItem value="selected_tenants">Selected tenants</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {form.audience === "selected_tenants" && (
          <fieldset className="space-y-3 md:col-span-2">
            <legend className="text-sm font-medium">Tenants with access</legend>
            {tenants.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {tenants.map((tenant) => (
                  <label key={tenant.id} className="flex cursor-pointer items-center gap-2 rounded-md border p-3 text-sm">
                    <Checkbox checked={form.tenantIds.includes(tenant.id)} onCheckedChange={(checked) => toggleTenant(tenant.id, checked === true)} />
                    {tenant.name}
                  </label>
                ))}
              </div>
            ) : <p className="text-sm text-muted-foreground">No tenants are available.</p>}
            {form.tenantIds.length === 0 && <p className="text-sm text-destructive">Select at least one tenant before saving.</p>}
          </fieldset>
        )}
        <div className="flex flex-wrap items-center gap-5 md:col-span-2">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={form.featured} onCheckedChange={(featured) => setForm({ ...form, featured: featured === true })} />
            Feature on catalog
          </label>
          <div className="flex items-center gap-2">
            <Label htmlFor={`order-${entry.slug}`}>Sort order</Label>
            <Input id={`order-${entry.slug}`} type="number" min={0} max={10000} step={1} className="w-28" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} />
          </div>
          <Button
            className="ms-auto"
            disabled={mutation.isPending || (form.audience === "selected_tenants" && form.tenantIds.length === 0) || !Number.isInteger(form.sortOrder) || form.sortOrder < 0 || form.sortOrder > 10000 || (form.title?.length ?? 0) > 160 || (form.description?.length ?? 0) > 1200}
            onClick={() => { setNotice(""); mutation.mutate(); }}
          >
            <Save className="me-2 h-4 w-4" />{mutation.isPending ? "Saving…" : "Save changes"}
          </Button>
        </div>
        {notice && <p role={mutation.isError ? "alert" : "status"} className={`text-sm md:col-span-2 ${mutation.isError ? "text-destructive" : "text-muted-foreground"}`}>{notice}</p>}
      </CardContent>
      {entry.slug === "judgment-boundary" && <section className="border-t p-5 space-y-2">
        <h3 className="font-semibold">{judgmentContent.copy.readinessTitle}</h3>
        <p className="text-sm text-muted-foreground">{judgmentContent.ctas.some(c=>!c.url) ? judgmentContent.copy.readinessBody : judgmentContent.copy.ready}</p>
        <ul className="space-y-1 text-sm">{judgmentContent.ctas.map(c=><li key={c.id}>{c.label}: {c.url ?? judgmentContent.copy.unavailable}</li>)}</ul>
      </section>}
      {entry.slug === "automation-router" && (
        <section className="border-t">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <h3 className="text-sm font-semibold">Automation Router grounding</h3>
              <p className="text-sm text-muted-foreground">Manage this tool’s shared guide, versions and activation.</p>
            </div>
            <Button
              variant="outline"
              aria-expanded={groundingOpen}
              aria-controls={`grounding-${entry.slug}`}
              onClick={() => setGroundingOpen((open) => !open)}
              data-testid="button-manage-router-grounding"
            >
              <BookOpen className="me-2 h-4 w-4" aria-hidden="true" />
              {groundingOpen ? "Hide grounding" : "Manage grounding"}
            </Button>
          </div>
          {groundingOpen && (
            <div id={`grounding-${entry.slug}`} className="border-t p-5" data-testid="router-grounding-panel">
              <Suspense fallback={<Skeleton className="h-24 w-full" aria-label="Loading grounding management" />}>
                <RouterGroundingManagement />
              </Suspense>
            </div>
          )}
        </section>
      )}
    </Card>
  );
}

export default function InteractiveManagement() {
  const { data, isLoading, isError, error, refetch } = useQuery<AdminResponse>({
    queryKey: adminKey,
    queryFn: async () => {
      const res = await fetch("/api/admin/interactives", { credentials: "include" });
      if (!res.ok) throw new Error("Could not load interactive settings.");
      return res.json();
    },
    refetchOnWindowFocus: true,
    retry: false,
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Orion · catalog operations</p>
          <h2 className="mt-2 text-3xl font-semibold">Interactives</h2>
          <p className="mt-2 max-w-2xl text-muted-foreground">Control what teams can discover, who can use each tool, and how the catalog explains it.</p>
        </div>
        <Button variant="outline" asChild><a href="#knowledge"><BookOpen className="me-2 h-4 w-4" />Assessment Knowledge Base</a></Button>
      </header>
      <aside className="flex gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p><strong>Admin preview bypass:</strong> Global admins can open draft and disabled experiences for review. This preview does not grant access to other users; published audience rules still apply.</p>
      </aside>
      {isLoading && <div className="space-y-4" aria-label="Loading interactive management">{[1, 2].map((i) => <Skeleton key={i} className="h-64 w-full rounded-xl" />)}</div>}
      {isError && (
        <Card><CardContent className="space-y-3 p-6">
          <div className="flex items-center gap-2 font-medium"><AlertCircle className="h-4 w-4 text-destructive" />Settings unavailable</div>
          <p className="text-sm text-muted-foreground">{(error as Error)?.message || "The catalog settings could not be loaded."}</p>
          <Button variant="outline" onClick={() => void refetch()}><RefreshCw className="me-2 h-4 w-4" />Retry</Button>
        </CardContent></Card>
      )}
      {!isLoading && !isError && data?.interactives?.length === 0 && (
        <Card><CardContent className="p-8 text-center"><h3 className="font-semibold">No interactive entries yet</h3><p className="mt-2 text-sm text-muted-foreground">Entries appear here when registered in the catalog.</p></CardContent></Card>
      )}
      {!isLoading && !isError && data?.interactives?.map((entry) => <InteractiveForm key={entry.slug} entry={entry} tenants={data.tenants ?? []} />)}
    </div>
  );
}
