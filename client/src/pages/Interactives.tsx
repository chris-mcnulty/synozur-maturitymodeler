import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink } from "wouter";
import type { ComponentProps } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { ArrowRight, Bookmark, Boxes, BriefcaseBusiness, Compass, LockKeyhole, Presentation, Route as RouteIcon, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { CLIENT_INTERACTIVES } from "@/lib/interactives/registry";
import { openPresentationPopout, presentationWindowUrl } from "@/lib/interactives/presentation-window";
import type { CatalogEntry } from "@shared/interactives/catalog";

function Link(props: ComponentProps<typeof RouterLink>) {
  return <RouterLink {...props} onClick={(event) => {
    props.onClick?.(event);
    // Start the consent-only tool without marketing collectors from this page.
    if (!event.defaultPrevented && props.href === "/finops/judgment-boundary") {
      event.preventDefault();
      window.location.assign(props.href);
    }
  }} />;
}

export default function Interactives() {
  const { t } = useTranslation();
  const { user, isLoading: authLoading } = useAuth();
  const identity = user?.id ? String(user.id) : "anonymous";
  const catalog = useQuery<{ interactives: CatalogEntry[] }>({
    queryKey: ["/api/interactives/catalog", identity],
    enabled: !authLoading,
    queryFn: async () => {
      const res = await fetch("/api/interactives/catalog", { credentials: "include" });
      if (!res.ok) throw new Error("The interactive catalog is unavailable.");
      return res.json();
    },
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
    retry: false,
  });
  const entries = catalog.data?.interactives ?? [];
  const featuredEntry = entries.find((entry) => entry.featured);
  const router = entries.find((entry) => entry.slug === "automation-router");
  const routerDefinition = CLIENT_INTERACTIVES.find((entry) => entry.slug === router?.slug);
  const featuredIsRouter = featuredEntry?.slug === "automation-router" && !!routerDefinition;
  const textFor = (entry: CatalogEntry) => {
    const definition = CLIENT_INTERACTIVES.find((item) => item.slug === entry.slug);
    return {
      title: entry.titleOverride ?? (definition ? t(definition.nameKey, { defaultValue: definition.name }) : entry.title),
      description: entry.descriptionOverride ?? (definition ? t(definition.descriptionKey, { defaultValue: definition.description }) : entry.description),
    };
  };
  return <div className="min-h-[100dvh] overflow-hidden bg-background">
    <Helmet><title>{t("interactives.hubTitle")} | Orion</title><meta name="description" content={t("interactives.hubSubtitle")} /></Helmet>
    <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[38rem] bg-[radial-gradient(ellipse_at_68%_10%,hsl(var(--primary)/.13),transparent_58%)]" />
    <main className="relative mx-auto max-w-7xl px-4 pb-20 pt-9 sm:px-8 lg:px-12">
      <header className="mb-12 flex items-center justify-between"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Compass className="h-5 w-5" /></span><span className="font-semibold tracking-tight">Orion <span className="font-normal text-muted-foreground">/ {t("interactives.navLabel")}</span></span></div><div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex"><ShieldCheck className="h-4 w-4 text-primary" />{t("interactives.promise")}</div></header>
      <section className="grid gap-9 pb-14 lg:grid-cols-[1fr_.74fr] lg:items-end">
        <div className="max-w-3xl"><p className="mb-5 text-xs font-semibold uppercase tracking-[.22em] text-primary">{t("interactives.eyebrow")}</p><h1 className="font-serif text-5xl font-semibold leading-[1.02] tracking-[-.045em] sm:text-6xl lg:text-7xl">{t("interactives.heroTitle")}</h1><p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">{t("interactives.heroBody")}</p></div>
        <Card className="overflow-hidden border-primary/20 bg-card/70 shadow-lg shadow-primary/5">
          <CardContent className="p-6 sm:p-7">
            {catalog.isLoading || authLoading ? (
              <div className="space-y-3" aria-label={t("interactives.access.loading")}>
                <Skeleton className="h-10 w-10 rounded-xl" />
                <Skeleton className="h-7 w-2/3" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : featuredEntry ? (
              <>
                <div className="mb-5 flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    {featuredIsRouter ? <RouteIcon className="h-5 w-5" /> : <Compass className="h-5 w-5" />}
                  </div>
                  <span className="flex items-center gap-2">
                    <span className="rounded-full border px-3 py-1 text-xs font-medium text-muted-foreground">{t("interactives.featuredLabel")}</span>
                    {featuredEntry.reason === "admin_preview" && <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-medium text-amber-800 dark:text-amber-200">{t("interactives.adminPreview")}</span>}
                  </span>
                </div>
                <h2 className="text-2xl font-semibold tracking-tight">{textFor(featuredEntry).title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{textFor(featuredEntry).description}</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  {featuredEntry.allowed ? (
                    <Button asChild>
                      <Link href={featuredEntry.path}>
                        {featuredIsRouter ? t("interactives.routeCta") : t("interactives.open")}
                        <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild variant="outline">
                      <Link href={featuredEntry.path}><LockKeyhole className="me-2 h-4 w-4" />{t("interactives.lockedCta")}</Link>
                    </Button>
                  )}
                  {featuredIsRouter && featuredEntry.allowed && <Button asChild variant="ghost"><Link href={`${featuredEntry.path}?demo=1`}>{t("interactives.tryExample")}</Link></Button>}
                </div>
                {featuredIsRouter && featuredEntry.allowed && featuredEntry.audience === "everyone" && <p className="mt-4 text-sm text-foreground/85">{t("interactives.starterTeaser")}</p>}
                {featuredIsRouter && <p className="mt-4 text-xs text-muted-foreground">{t("interactives.responsibleNote")}</p>}
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Compass className="h-5 w-5" /></div>
                <h2 className="text-xl font-semibold">{t("interactives.noFeaturedTitle")}</h2>
                <p className="text-sm text-muted-foreground">{t("interactives.noFeaturedBody")}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
      <section className="mb-16 border-y py-7"><div className="mb-5 flex items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-primary">{t("interactives.routesEyebrow")}</p><h2 className="mt-2 text-2xl font-semibold">{t("interactives.routesTitle")}</h2></div><p className="hidden max-w-sm text-sm text-muted-foreground md:block">{t("interactives.routesBody")}</p></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[{ icon: Sparkles, name: t("interactives.routePrompt"), detail: t("interactives.routePromptBody") }, { icon: BriefcaseBusiness, name: t("interactives.routeCowork"), detail: t("interactives.routeCoworkBody") }, { icon: Boxes, name: t("interactives.routeSkill"), detail: t("interactives.routeSkillBody") }, { icon: RouteIcon, name: t("interactives.routeAgent"), detail: t("interactives.routeAgentBody") }].map((route, index) => <article key={route.name} className={`rounded-xl border p-4 ${index === 0 ? "bg-primary/5" : "bg-card/50"}`}><route.icon className="mb-4 h-4 w-4 text-primary" /><h3 className="font-semibold">{route.name}</h3><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{route.detail}</p></article>)}
      </div></section>
      <section className="space-y-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-primary">{t("interactives.catalogEyebrow")}</p><h2 className="mt-2 text-3xl font-semibold tracking-tight">{t("interactives.catalogTitle")}</h2></div><p className="text-sm text-muted-foreground">{user ? t("interactives.accountSaved") : t("interactives.exploreFree")}</p></div>
        {catalog.isLoading || authLoading ? <div className="grid gap-3 md:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)}</div> : catalog.isError ? <Card><CardContent className="flex flex-wrap items-center justify-between gap-4 p-6"><p role="alert" className="text-sm text-muted-foreground">{t("interactives.catalogError")}</p><Button variant="outline" onClick={() => void catalog.refetch()}>{t("interactives.retry")}</Button></CardContent></Card> : entries.length === 0 ? <Card className="border-dashed"><CardContent className="p-8 text-center"><Compass className="mx-auto mb-3 h-6 w-6 text-primary" /><h3 className="font-semibold">{t("interactives.emptyTitle")}</h3><p className="mt-1 text-sm text-muted-foreground">{t("interactives.emptyBody")}</p></CardContent></Card> : <ul className="grid gap-3 md:grid-cols-2">{entries.map((entry) => { const copy = textFor(entry); const locked = !entry.allowed; return <li key={entry.slug}><Link href={entry.path} className="group flex h-full items-start gap-4 rounded-xl border bg-card/60 p-5 transition-colors hover:border-primary/40 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">{entry.slug === "automation-router" ? <RouteIcon className="h-5 w-5" /> : <Compass className="h-5 w-5" />}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{copy.title}</h3>{entry.featured && <span className="text-[10px] font-semibold uppercase tracking-widest text-primary">{t("interactives.featuredLabel")}</span>}{entry.reason === "admin_preview" && <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-200">{t("interactives.adminPreview")}</span>}</div><p className="mt-1 text-sm leading-relaxed text-muted-foreground">{copy.description}</p><span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">{locked ? <><LockKeyhole className="h-3.5 w-3.5" />{t("interactives.lockedCta")}</> : t("interactives.open")}<ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1 rtl:rotate-180" /></span></div></Link></li>; })}</ul>}
      </section>
      <footer className="mt-16 grid gap-5 rounded-2xl bg-muted/40 p-6 sm:grid-cols-3 sm:p-8"><div><Bookmark className="mb-3 h-5 w-5 text-primary" /><h3 className="font-semibold">{t("interactives.saveTitle")}</h3><p className="mt-1 text-sm text-muted-foreground">{t("interactives.saveBody")}</p>{!user && <Button className="mt-2 px-0 text-primary hover:text-primary" variant="ghost" asChild><Link href={`/auth?redirect=${encodeURIComponent(router?.path ?? "/interactives")}`}>{t("interactives.access.accountCta")}<ArrowRight className="ms-1 h-4 w-4 rtl:rotate-180" /></Link></Button>}</div><div><ShieldCheck className="mb-3 h-5 w-5 text-primary" /><h3 className="font-semibold">{t("interactives.responsibleTitle")}</h3><p className="mt-1 text-sm text-muted-foreground">{t("interactives.responsibleBody")}</p></div><div><Presentation className="mb-3 h-5 w-5 text-primary" /><h3 className="font-semibold">{t("interactives.presentTitle")}</h3><p className="mt-1 text-sm text-muted-foreground">{t("interactives.presentBody")}</p>{router?.allowed && <Button className="mt-3 px-0 text-primary hover:text-primary" variant="ghost" asChild><a href={presentationWindowUrl()} target="_blank" rel="noopener noreferrer" onClick={openPresentationPopout}>{t("interactives.presentCta")}<ArrowRight className="ms-1 h-4 w-4 rtl:rotate-180" /></a></Button>}</div></footer>
    </main>
  </div>;
}
