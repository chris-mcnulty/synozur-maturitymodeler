import type { MouseEvent } from "react";

export function presentationWindowUrl(itemId?: string) {
  const query = new URLSearchParams({ popout: "1" });
  if (itemId) query.set("item", itemId);
  return `/interactives/automation-router/present?${query}`;
}

/** Open synchronously from a click so browsers can allow a draggable window.
 * If blocked, leave the real target=_blank link to open a normal new tab.
 */
export function openPresentationPopout(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const popup = window.open(
    event.currentTarget.href,
    "orion-automation-router-presentation",
    "popup=yes,width=1280,height=720,resizable=yes,scrollbars=yes",
  );
  if (!popup) return;
  event.preventDefault();
  popup.focus();
}
