import i18n from "@/lib/i18n";

const ERROR_KEYS: Record<string, string> = {
  "This request no longer exists.": "missingItem",
  "Item not found": "missingItem",
  "Unknown sample set": "unknownDemo",
  "Sample set not found": "missingDemo",
  "Invalid data": "invalidData",
  "Interactive not found": "missingInteractive",
  "Failed to load items": "loadFailed",
  "Failed to save item": "saveFailed",
  "Failed to import items": "importFailed",
  "Failed to update item": "scoreFailed",
  "Failed to delete item": "deleteFailed",
  "Failed to load sample set": "demoLoadFailed",
  "Failed to remove sample set": "demoRemoveFailed",
  "You've used AI suggestions a lot this hour. Try again later or score it yourself.": "aiRateLimit",
  "The AI returned an answer we couldn't use. Try again or score it yourself.": "aiInvalid",
  "AI suggestions are unavailable right now. You can still score the request yourself.": "aiFailed",
  "Add a title before asking for suggestions.": "aiNeedsTitle",
};

function localize(message: string): string {
  const key = ERROR_KEYS[message];
  if (key) return i18n.t(`interactives.ui.${key}`);
  const limit = message.match(/^You can keep up to (\d+) items here\. Delete some before adding more\.$/);
  if (limit) return i18n.t("interactives.ui.itemLimit", { max: limit[1] });
  return message;
}

/** Translate known API messages; preserve unexpected details rather than hiding errors. */
export function apiErrorMessage(err: unknown, fallback = i18n.t("interactives.ui.error")): string {
  if (!(err instanceof Error)) return fallback;
  const match = err.message.match(/^\d{3}: (.*)$/s);
  if (!match) return localize(err.message || fallback);
  try {
    const body = JSON.parse(match[1]);
    if (body && typeof body.error === "string") return localize(body.error);
  } catch {
    // Not JSON; fall through.
  }
  return localize(match[1] || fallback);
}
