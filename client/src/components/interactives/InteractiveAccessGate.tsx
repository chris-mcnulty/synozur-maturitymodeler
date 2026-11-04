import { useQuery } from "@tanstack/react-query";
import { type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { queryClient } from "@/lib/queryClient";
import { LockKeyhole, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { InteractiveAccess } from "@shared/interactives/catalog";

const accessKey = (slug: string, identity: string) => ["/api/interactives", slug, "access", identity] as const;

export function InteractiveAccessGate({ slug, children }: { slug: string; children: ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const [location] = useLocation();
  const search = useSearch();
  const { t } = useTranslation();
  const identity = user?.id ? String(user.id) : "anonymous";
  const access = useQuery<InteractiveAccess>({
    queryKey: accessKey(slug, identity),
    enabled: !authLoading,
    queryFn: async () => {
      const res = await fetch(`/api/interactives/${encodeURIComponent(slug)}/access`, { credentials: "include" });
      if (!res.ok) throw new Error("Access could not be confirmed.");
      const payload = await res.json();
      if (typeof payload?.allowed !== "boolean") throw new Error("Invalid access response.");
      return payload;
    },
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
    retry: false,
    staleTime: 0,
  });

  if (authLoading || access.isLoading) {
    return <div className="mx-auto max-w-3xl space-y-4 px-4 py-12" aria-label={t("interactives.access.loading")}><div className="h-8 w-1/3 animate-pulse rounded bg-muted" /><div className="h-28 animate-pulse rounded-xl bg-muted" /></div>;
  }
  if (access.isError || !access.data) {
    return <section className="mx-auto max-w-xl p-6"><Card><CardContent className="space-y-4 p-6 text-center"><h1 className="text-xl font-semibold">{t("interactives.access.errorTitle")}</h1><p className="text-muted-foreground">{t("interactives.access.errorBody")}</p><Button onClick={() => void queryClient.invalidateQueries({ queryKey: accessKey(slug, identity) })}><RefreshCw className="me-2 h-4 w-4" />{t("interactives.access.retry")}</Button></CardContent></Card></section>;
  }
  if (access.data.allowed) return <>{access.data.reason === "admin_preview" && <aside role="status" className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-sm">{t("interactives.adminPreview")}</aside>}{children}</>;

  const needsSignIn = access.data.reason === "sign_in_required";
  const currentTarget = `${location}${search ? `?${search}` : ""}`;
  const authTarget = `/auth?redirect=${encodeURIComponent(currentTarget)}`;
  return <section className="mx-auto max-w-xl px-4 py-14"><Card className="border-border/70 bg-card/90"><CardContent className="space-y-5 p-7 text-center sm:p-10"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary"><LockKeyhole className="h-5 w-5" aria-hidden="true" /></span><h1 className="text-2xl font-semibold">{t(needsSignIn ? "interactives.access.signInTitle" : "interactives.access.deniedTitle")}</h1><p className="text-muted-foreground">{t(needsSignIn ? "interactives.access.signInBody" : "interactives.access.deniedBody")}</p>{needsSignIn && <Button asChild><Link href={authTarget}>{t("interactives.access.accountCta")}</Link></Button>}<Button variant="outline" onClick={() => void queryClient.invalidateQueries({ queryKey: accessKey(slug, identity) })}>{t("interactives.access.retry")}</Button></CardContent></Card></section>;
}
