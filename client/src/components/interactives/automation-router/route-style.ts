import type { Route } from "@shared/interactives/automation-router/content";

/** Theme-aware (light/dark) colour classes per route, chosen for WCAG AA text contrast. */
export const ROUTE_STYLES: Record<Route, { chip: string; solid: string; cell: string }> = {
  prompt: {
    chip: "bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-950 dark:text-sky-100 dark:border-sky-700",
    solid: "bg-sky-700 text-white",
    cell: "bg-sky-600 text-white",
  },
  cowork: {
    chip: "bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-100 dark:border-emerald-700",
    solid: "bg-emerald-700 text-white",
    cell: "bg-emerald-600 text-white",
  },
  skill: {
    chip: "bg-violet-100 text-violet-900 border-violet-300 dark:bg-violet-950 dark:text-violet-100 dark:border-violet-700",
    solid: "bg-violet-700 text-white",
    cell: "bg-violet-600 text-white",
  },
  agent: {
    chip: "bg-amber-100 text-amber-950 border-amber-300 dark:bg-amber-950 dark:text-amber-100 dark:border-amber-700",
    solid: "bg-amber-800 text-white",
    cell: "bg-amber-700 text-white",
  },
  do_not_automate: {
    chip: "bg-red-100 text-red-900 border-red-300 dark:bg-red-950 dark:text-red-100 dark:border-red-700",
    solid: "bg-red-700 text-white",
    cell: "bg-red-700 text-white",
  },
};
