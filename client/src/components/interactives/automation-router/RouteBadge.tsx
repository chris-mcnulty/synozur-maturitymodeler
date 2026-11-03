import { cn } from "@/lib/utils";
import { routeLabel, type Route } from "@shared/interactives/automation-router/content";
import { ROUTE_STYLES } from "./route-style";

export function RouteBadge({ route, className, testId }: { route: Route | null; className?: string; testId?: string }) {
  if (!route) {
    return (
      <span
        className={cn("inline-flex items-center rounded-md border border-dashed px-2 py-0.5 text-xs font-medium text-muted-foreground", className)}
        data-testid={testId}
      >
        Not routed yet
      </span>
    );
  }
  return (
    <span
      className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap", ROUTE_STYLES[route].chip, className)}
      data-testid={testId}
    >
      {routeLabel(route)}
    </span>
  );
}
