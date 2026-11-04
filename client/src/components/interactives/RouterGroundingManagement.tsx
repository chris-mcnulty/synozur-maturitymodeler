import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BookOpen, Check, Download, FileText, RefreshCw, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { unresolvedReferenceCount } from "@shared/interactives/automation-router/starter";

type Guide = { id: string; name: string; versionLabel: string; content: string; uploadedAt: string; uploadedBy: string };
type GuideList = { documents: Guide[]; activeId: string | null };
const endpoint = "/api/admin/interactives/automation-router/guides";

export function RouterGroundingManagement() {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [version, setVersion] = useState("");
  const [content, setContent] = useState("");
  const [confirming, setConfirming] = useState<Guide | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const { data, isLoading, isError, refetch } = useQuery<GuideList>({
    queryKey: [endpoint],
    queryFn: async () => {
      const response = await fetch(endpoint, { credentials: "include" });
      if (!response.ok) throw new Error("Could not load router guides.");
      return response.json();
    },
  });
  const upload = useMutation({
    mutationFn: () => apiRequest(endpoint, "POST", { name: name.trim(), versionLabel: version.trim(), content }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [endpoint] });
      setName(""); setVersion(""); setContent("");
      toast({ title: "Draft guide uploaded" });
    },
    onError: (error) => toast({ title: "Upload failed", description: error instanceof Error ? error.message : "Please try again.", variant: "destructive" }),
  });
  const activate = useMutation({
    mutationFn: (id: string) => apiRequest(`${endpoint}/${encodeURIComponent(id)}/activate`, "POST", { reviewed: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [endpoint] });
      setConfirming(null); setReviewed(false);
      toast({ title: "Grounding version is active" });
    },
    onError: (error) => toast({ title: "Could not activate this version", description: error instanceof Error ? error.message : "Resolve any source placeholders and retry.", variant: "destructive" }),
  });
  const placeholders = unresolvedReferenceCount(content);
  const download = async (guide: Guide) => {
    try {
      const response = await fetch(`${endpoint}/${encodeURIComponent(guide.id)}/download`, { credentials: "include" });
      if (!response.ok) throw new Error("Download unavailable.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = `${guide.name.replace(/[^a-z0-9_-]+/gi, "-")}-${guide.versionLabel}.md`;
      anchor.click(); URL.revokeObjectURL(url);
    } catch (error) {
      toast({ title: "Download failed", description: error instanceof Error ? error.message : "Please retry.", variant: "destructive" });
    }
  };
  return (
    <section className="space-y-5" aria-labelledby="router-grounding-title">
      <div className="flex items-start gap-3 border-s-4 border-primary bg-primary/5 p-4">
        <BookOpen className="mt-1 h-5 w-5 text-primary" aria-hidden="true" />
        <div>
          <h3 id="router-grounding-title" className="font-semibold">Automation Router grounding</h3>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Version the Markdown playbook used for practical build starters. Uploads remain drafts until a global admin reviews the source links and worked examples, then activates a version.</p>
        </div>
      </div>
      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <h4 className="font-semibold">Upload a draft guide</h4>
            <p className="text-sm text-muted-foreground">Markdown only · maximum 120 KB. Keep citations current and examples reproducible.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="router-guide-name">Guide name</Label><Input id="router-guide-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Automation Router next-step guide" /></div>
            <div className="space-y-2"><Label htmlFor="router-guide-version">Version label</Label><Input id="router-guide-version" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="0.2 · reviewed" /></div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="router-guide-file">Markdown file</Label>
            <Input id="router-guide-file" type="file" accept=".md,text/markdown,text/plain" onChange={async (e) => {
              const file = e.target.files?.[0]; if (!file) return;
              if (!file.name.toLowerCase().endsWith(".md") || file.size > 120 * 1024) {
                toast({ title: "Choose a Markdown file under 120 KB", variant: "destructive" }); e.target.value = ""; return;
              }
              setName((current) => current || file.name.replace(/\.md$/i, ""));
              setContent(await file.text());
            }} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="router-guide-content">Full-text preview and editor</Label>
            <Textarea id="router-guide-content" value={content} onChange={(e) => setContent(e.target.value)} rows={12} className="font-mono text-xs" placeholder="Select a .md file or paste Markdown here…" />
            <p className="text-xs text-muted-foreground">{new TextEncoder().encode(content).length.toLocaleString()} / 122,880 bytes</p>
          </div>
          {placeholders > 0 && <p role="alert" className="border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">{placeholders} unresolved [verify], [link], or [date] placeholder{placeholders === 1 ? "" : "s"} detected. The server will block activation until they are resolved.</p>}
          <Button onClick={() => upload.mutate()} disabled={upload.isPending || !name.trim() || !version.trim() || !content.trim() || new TextEncoder().encode(content).length > 120 * 1024} data-testid="button-upload-router-guide">
            <Upload className="me-2 h-4 w-4" />{upload.isPending ? "Uploading…" : "Upload as draft"}
          </Button>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div><h4 className="font-semibold">Guide versions</h4><p className="text-sm text-muted-foreground">Only the active version grounds learner build starters.</p></div>
            <Button variant="outline" size="sm" onClick={() => refetch()} data-testid="button-refresh-router-guides"><RefreshCw className="me-2 h-4 w-4" />Refresh</Button>
          </div>
          {isLoading ? <div className="space-y-3" aria-label="Loading guides"><div className="h-12 animate-pulse rounded bg-muted" /><div className="h-12 animate-pulse rounded bg-muted" /></div> : isError ? <div role="alert" className="flex items-center justify-between text-sm text-destructive">Could not load guide versions.<Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button></div> : !data?.documents.length ? <div className="rounded border border-dashed p-6 text-center"><FileText className="mx-auto mb-2 h-5 w-5 text-muted-foreground" /><p className="font-medium">No grounding guides yet</p><p className="text-sm text-muted-foreground">Upload the first reviewed Markdown playbook above.</p></div> : <div className="divide-y">
            {data.documents.map((guide) => {
              const active = guide.id === data.activeId;
              const marks = unresolvedReferenceCount(guide.content);
              return <div key={guide.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{guide.name}</span><Badge variant={active ? "default" : "secondary"}>{active ? "Active" : "Draft"}</Badge><Badge variant="outline">{guide.versionLabel}</Badge></div><p className="mt-1 text-xs text-muted-foreground">Uploaded {new Date(guide.uploadedAt).toLocaleString()} · {guide.uploadedBy}{marks > 0 ? ` · ${marks} unresolved placeholder${marks === 1 ? "" : "s"}` : ""}</p></div>
                <details className="min-w-0 flex-1 text-sm"><summary className="cursor-pointer font-medium">Preview source</summary><pre className="mt-2 max-h-80 max-w-full overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-3 text-xs">{guide.content}</pre></details>
                <div className="flex shrink-0 gap-2"><Button size="sm" variant="outline" onClick={() => void download(guide)} data-testid={`button-download-router-guide-${guide.id}`}><Download className="me-2 h-4 w-4" />Download</Button>{!active && <Button size="sm" onClick={() => { setConfirming(guide); setReviewed(false); }} data-testid={`button-activate-router-guide-${guide.id}`}><Check className="me-2 h-4 w-4" />Activate</Button>}</div>
              </div>;
            })}
          </div>}
        </CardContent>
      </Card>
      <Dialog open={!!confirming} onOpenChange={(open) => { if (!open) { setConfirming(null); setReviewed(false); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Review and activate this guide?</DialogTitle><DialogDescription>{confirming?.name} · {confirming?.versionLabel}. Activation changes the grounding used for future build starters. Existing saved starters remain available and may be marked stale.</DialogDescription></DialogHeader>
          <div className="flex items-start gap-3 rounded border p-3"><Checkbox id="reviewed-router-guide" checked={reviewed} onCheckedChange={(value) => setReviewed(value === true)} /><Label htmlFor="reviewed-router-guide" className="cursor-pointer text-sm leading-5">I reviewed the references and verified the worked examples in this guide.</Label></div>
          {!!confirming && unresolvedReferenceCount(confirming.content) > 0 && <p className="text-sm text-amber-800 dark:text-amber-200">This draft contains unresolved source-reference placeholders. Resolve them before activation. User-fillable starter fields may remain.</p>}
          <DialogFooter><Button variant="outline" onClick={() => setConfirming(null)} data-testid="button-cancel-router-guide-activation">Keep as draft</Button><Button disabled={!reviewed || activate.isPending} onClick={() => confirming && activate.mutate(confirming.id)} data-testid="button-confirm-router-guide-activation">{activate.isPending ? "Activating…" : "Confirm activation"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
