/** First-party reporting vocabulary. Never include raw URLs, answers or contact data. */
export const TRAFFIC_PAGE_LABELS: Record<string, string> = {
  homepage: "Assessment directory",
  signup: "Sign in / registration",
  login: "Sign in (legacy)",
  model: "Assessment overview",
  assessment: "Assessment questionnaire",
  results: "Assessment results",
  academies: "Academy directory",
  academy: "Academy",
  courses: "Course directory",
  course: "Course / training",
  my_courses: "My training",
  interactives: "Interactive directory",
  automation_router: "Automation Router",
  router_present: "Router presentation",
  router_card: "Router decision card",
  judgment_boundary: "Who Decides?",
};

export const ACTIVITY_LABELS: Record<string, string> = {
  registration_completed: "Accounts created",
  assessment_started: "Assessments started",
  assessment_completed: "Assessments completed",
  course_enrolled: "Course enrollments",
  course_started: "Courses started",
  course_completed: "Courses completed",
  lesson_completed: "Lessons completed",
  interactive_saved: "Saved interactive requests / records",
  starter_generated: "Build starters generated",
  interactive_started: "Interactive starts",
  interactive_completed: "Interactive results reached",
  interactive_shared: "Interactive share links copied",
  interactive_exported: "Interactive exports",
  router_score_changed: "Router scoring sessions",
  router_local_saved: "Router browser-only saves",
};

export const BROWSER_ACTIVITY_EVENTS = [
  "interactive_started", "interactive_completed", "interactive_shared",
  "interactive_exported", "router_score_changed", "router_local_saved",
] as const;
export type BrowserActivityEvent = typeof BROWSER_ACTIVITY_EVENTS[number];

export function trafficSection(page: string): string {
  if (["homepage", "model", "assessment", "results"].includes(page)) return "assessments";
  if (["academies", "academy"].includes(page)) return "academies";
  if (["courses", "course", "my_courses"].includes(page)) return "training";
  if (["interactives", "automation_router", "router_present", "router_card", "judgment_boundary"].includes(page)) return "interactives";
  return "account";
}

/** Classify paths without ever retaining variable IDs, query strings or fragments. */
export function classifyTrafficPath(raw: string): string | null {
  const path = raw.split(/[?#]/, 1)[0].replace(/\/+$/, "") || "/";
  const exact: Record<string, string> = {
    "/": "homepage", "/auth": "signup", "/courses": "courses",
    "/my-courses": "my_courses", "/academies": "academies",
    "/interactives": "interactives", "/finops/judgment-boundary": "judgment_boundary",
    "/interactives/automation-router": "automation_router",
    "/interactives/automation-router/present": "router_present",
  };
  if (exact[path]) return exact[path];
  if (/^\/interactives\/automation-router\/card\/[^/]+$/.test(path)) return "router_card";
  if (/^\/assessment\/[^/]+$/.test(path)) return "assessment";
  if (/^\/results\/[^/]+$/.test(path)) return "results";
  if (/^\/academies\/[^/]+$/.test(path)) return "academy";
  if (/^\/courses\/[^/]+$/.test(path)) return "course";
  // Explicitly exclude admin/account/security/support routes from a catch-all model slug.
  const reserved = new Set(["admin", "me", "profile", "insights", "support", "help",
    "changelog", "forgot-password", "reset-password", "verify-email", "complete-profile",
    "oauth", "api", "finops"]);
  if (/^\/[a-z0-9][a-z0-9-]*$/i.test(path) && !reserved.has(path.slice(1))) return "model";
  return null;
}

export function safeReferrerOrigin(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 4096) return null;
  try {
    const url = new URL(raw);
    return ["http:", "https:"].includes(url.protocol) ? url.origin : null;
  } catch { return null; }
}
