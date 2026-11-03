import { Link } from "wouter";
import { Helmet } from "react-helmet-async";
import { useTranslation } from "react-i18next";
import { ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CLIENT_INTERACTIVES } from "@/lib/interactives/registry";

export default function Interactives() {
  const { t } = useTranslation();
  return (
    <div className="container mx-auto max-w-5xl space-y-8 px-4 py-10">
      <Helmet>
        <title>{t("interactives.hubTitle")} | Orion</title>
        <meta name="description" content={t("interactives.hubSubtitle")} />
      </Helmet>
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-foreground">{t("interactives.hubTitle")}</h1>
        <p className="max-w-2xl text-muted-foreground">{t("interactives.hubSubtitle")}</p>
      </div>
      <ul className="grid gap-4 md:grid-cols-2">
        {CLIENT_INTERACTIVES.map((i) => {
          const Icon = i.icon;
          return (
            <li key={i.slug}>
              <Link
                href={i.path}
                className="group block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                data-testid={`link-interactive-${i.slug}`}
              >
                <Card className="h-full transition-colors group-hover:border-primary">
                  <CardHeader className="space-y-3">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <CardTitle className="text-xl leading-snug">{t(i.nameKey, { defaultValue: i.name })}</CardTitle>
                    <CardDescription className="text-foreground/80">{t(i.descriptionKey, { defaultValue: i.description })}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <span className="inline-flex items-center text-sm font-medium text-primary">
                      {t("interactives.open")}
                      <ArrowRight className="ms-1 h-4 w-4 transition-transform rtl:rotate-180" aria-hidden="true" />
                    </span>
                  </CardContent>
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
