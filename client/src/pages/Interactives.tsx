import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink } from "wouter";
import type { ComponentProps } from "react";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { ArrowRight, Compass, LockKeyhole, Route as RouteIcon, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { CLIENT_INTERACTIVES } from "@/lib/interactives/registry";
import type { CatalogEntry } from "@shared/interactives/catalog";

function Link(props: ComponentProps<typeof RouterLink>) {
  return <RouterLink {...props} onClick={(event) => {
    props.onClick?.(event);
    if (!event.defaultPrevented && props.href === "/finops/judgment-boundary") {
      event.preventDefault();
      window.location.assign(props.href);
    }
  }} />;
}

const specificDetails: Record<string, { question: string; outcome: string; time: string }> = {
  "automation-router": { question: "routerQuestion", outcome: "routerOutcome", time: "routerTime" },
  "judgment-boundary": { question: "boundaryQuestion", outcome: "boundaryOutcome", time: "boundaryTime" },
};

export default function Interactives() {
  const { t } = useTranslation();
  const { user, isLoading: authLoading } = useAuth();
  const identity = user?.id ? String(user.id) : "anonymous";
  const catalog = useQuery<{ interactives: CatalogEntry[] }>({
    queryKey: ["/api/interactives/catalog", identity],
    enabled: !authLoading,
    queryFn: async () => {
      const response = await fetch("/api/interactives/catalog", { credentials: "include" });
      if (!response.ok) throw new Error("The interactive catalog is unavailable.");
      return response.json();
    },
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
    retry: false,
  });
  const entries = catalog.data?.interactives ?? [];
  const textFor = (entry: CatalogEntry) => {
    const definition = CLIENT_INTERACTIVES.find((item) => item.slug === entry.slug);
    return {
      title: entry.titleOverride ?? (definition ? t(definition.nameKey, { defaultValue: definition.name }) : entry.title),
      description: entry.descriptionOverride ?? (definition ? t(definition.descriptionKey, { defaultValue: definition.description }) : entry.description),
    };
  };

  return <div className="min-h-[100dvh] overflow-hidden bg-background">
    <Helmet><title>{t("interactives.hubTitle")} | Orion</title><meta name="description" content={t("interactives.directoryHeadline")} /></Helmet>
    <div className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[32rem] bg-[radial-gradient(ellipse_at_68%_10%,hsl(var(--primary)/.12),transparent_58%)]" />
    <main className="relative mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-8 lg:px-12">
      <header className="mb-14 flex items-center justify-between">
        <div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Compass className="h-5 w-5" /></span><span className="font-semibold tracking-tight">Orion <span className="font-normal text-muted-foreground">/ {t("interactives.navLabel")}</span></span></div>
        <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex"><ShieldCheck className="h-4 w-4 text-primary" />{t("interactives.promise")}</div>
      </header>
      <section className="mb-10 max-w-4xl">
        <p className="mb-4 text-xs font-semibold uppercase tracking-[.22em] text-primary">{t("interactives.eyebrow")}</p>
        <h1 className="font-serif text-4xl font-semibold leading-[1.04] tracking-[-.04em] sm:text-6xl">{t("interactives.directoryHeadline")}</h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">{t("interactives.directoryIntro")}</p>
      </section>

      <section aria-labelledby="tool-catalog-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
          <div><p className="text-xs font-semibold uppercase tracking-[.18em] text-primary">{t("interactives.catalogEyebrow")}</p><h2 id="tool-catalog-heading" className="mt-2 text-2xl font-semibold tracking-tight">{t("interactives.catalogTitle")}</h2></div>
          <p className="text-sm text-muted-foreground">{user ? t("interactives.accountSaved") : t("interactives.exploreFree")}</p>
        </div>
        {catalog.isLoading || authLoading ? <ul className="space-y-3" aria-label={t("interactives.access.loading")}>{[0, 1].map((index) => <li key={index}><Skeleton className="h-44 rounded-xl" /></li>)}</ul>
          : catalog.isError ? <Card><CardContent className="flex flex-wrap items-center justify-between gap-4 p-6"><p role="alert" className="text-sm text-muted-foreground">{t("interactives.catalogError")}</p><Button variant="outline" onClick={() => void catalog.refetch()}>{t("interactives.retry")}</Button></CardContent></Card>
            : entries.length === 0 ? <Card className="border-dashed"><CardContent className="p-8 text-center"><Compass className="mx-auto mb-3 h-6 w-6 text-primary" /><h3 className="font-semibold">{t("interactives.emptyTitle")}</h3><p className="mt-1 text-sm text-muted-foreground">{t("interactives.emptyBody")}</p></CardContent></Card>
              : <ul className="space-y-3">{entries.map((entry) => {
                const copy = textFor(entry);
                const details = specificDetails[entry.slug];
                const locked = !entry.allowed;
                const definition = CLIENT_INTERACTIVES.find((item) => item.slug === entry.slug);
                const Icon = definition?.icon ?? (entry.slug === "automation-router" ? RouteIcon : Compass);
                return <li key={entry.slug}>
                  <Card className="overflow-hidden transition-colors hover:border-primary/35">
                    <CardContent className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:p-6">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold tracking-tight">{copy.title}</h3>
                          {entry.featured && <span className="rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t("interactives.featuredLabel")}</span>}
                          {entry.reason === "admin_preview" && <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-medium text-amber-800 dark:text-amber-200">{t("interactives.adminPreview")}</span>}
                        </div>
                        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">{copy.description}</p>
                        <dl className="mt-4 grid gap-3 border-t pt-4 md:grid-cols-2 xl:grid-cols-[minmax(0,.8fr)_minmax(0,1.6fr)_auto] sm:gap-6">
                          <div><dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t("interactives.questionLabel")}</dt><dd className="mt-1 text-sm font-medium">{details ? t(`interactives.${details.question}`) : copy.title}</dd></div>
                          <div><dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t("interactives.outcomeLabel")}</dt><dd className="mt-1 text-sm leading-relaxed">{details ? t(`interactives.${details.outcome}`) : t("interactives.genericToolOutcome")}</dd></div>
                          <div><dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{t("interactives.timeLabel")}</dt><dd className="mt-1 text-sm">{details ? t(`interactives.${details.time}`) : t("interactives.toolTimeUnspecified")}</dd></div>
                        </dl>
                      </div>
                      <Button className="w-full shrink-0 sm:mt-1 sm:w-auto" variant={locked ? "outline" : "default"} asChild>
                        <Link href={entry.path}>{locked && <LockKeyhole className="me-2 h-4 w-4" />}{locked ? t("interactives.lockedCta") : t("interactives.open")}<ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" /></Link>
                      </Button>
                    </CardContent>
                  </Card>
                </li>;
              })}</ul>}
      </section>
      {!user && !authLoading && <p className="mt-8 rounded-xl bg-muted/45 px-5 py-4 text-sm leading-relaxed text-muted-foreground">{t("interactives.signInSaveNote")}</p>}
      <footer className="mt-12 border-t pt-5 text-xs text-muted-foreground">{t("interactives.responsibleNote")}</footer>
    </main>
  </div>;
}
