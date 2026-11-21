/** Remove third-party form/marketing collection on this consent-only decision tool. */
export function isJudgmentBoundaryPage(rawUrl: string): boolean {
  return rawUrl.split(/[?#]/, 1)[0].replace(/\/$/, "") === "/finops/judgment-boundary";
}
export function applyJudgmentBoundaryPrivacy(html: string, rawUrl: string): string {
  if (!isJudgmentBoundaryPage(rawUrl)) return html;
  return html
    .replace(/<script\b[^>]*\bid="hs-script-loader"[^>]*><\/script>/g,"")
    // This tool uses Orion's locally hosted Avenir fonts, not Google Fonts.
    .replace(/<link\b[^>]*href="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>/g,"")
    .replace("<head>",'<head><script src="/judgment-boundary-privacy.js"></script>');
}
