/** Turn an apiRequest error ("409: {\"error\":\"...\"}") into a readable message. */
export function apiErrorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!(err instanceof Error)) return fallback;
  const match = err.message.match(/^\d{3}: (.*)$/s);
  if (!match) return err.message || fallback;
  try {
    const body = JSON.parse(match[1]);
    if (body && typeof body.error === "string") return body.error;
  } catch {
    // Not JSON; fall through.
  }
  return match[1] || fallback;
}
