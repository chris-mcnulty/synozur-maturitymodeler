import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { routeLabel, type Route } from "@shared/interactives/automation-router/content";
import { ROUTE_STYLES } from "./route-style";

export function RouteBadge({ route, className, testId }: { route: Route | null; className?: string; testId?: string }) {
  const { t } = useTranslation();
  if (!route) {
    return (
      <span
        className={cn("inline-flex items-center rounded-md border border-dashed px-2 py-0.5 text-xs font-medium text-muted-foreground", className)}
        data-testid={testId}
      >
        {t("interactives.ui.unrouted")}
      </span>
    );
  }
  return (
    <span
      className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap", ROUTE_STYLES[route].chip, className)}
      data-testid={testId}
    >
      {routeLabel(route, t)}
    </span>
  );
}
