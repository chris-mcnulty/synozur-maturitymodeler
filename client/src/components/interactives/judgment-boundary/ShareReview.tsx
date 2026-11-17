import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import type { Content } from "@shared/interactives/judgment-boundary/config";
import { recordSections, type DecisionInput } from "@shared/interactives/judgment-boundary/engine";

export function ShareReview({
  open,
  record,
  config,
  labels,
  reviewed,
  message,
  onLabelChange,
  onReviewedChange,
  onClose,
  onCopy,
}: {
  open: boolean;
  record: DecisionInput | null;
  config: Content;
  labels: Record<string, string>;
  reviewed: boolean;
  message: string;
  onLabelChange: (id: string, value: string) => void;
  onReviewedChange: (value: boolean) => void;
  onClose: () => void;
  onCopy: () => void;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const reviewRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    reviewRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocus?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (message) messageRef.current?.focus();
  }, [message]);

  if (!open || !record) return null;

  const reviewedRecord: DecisionInput = {
    ...record,
    processes: record.processes.map((process) => process.id.startsWith("custom-")
      ? { ...process, label: labels[process.id] ?? process.label ?? "" }
      : { ...process }),
  };
  let preview: ReturnType<typeof recordSections> = [];
  let previewValid = true;
  try {
    preview = recordSections(reviewedRecord);
  } catch {
    previewValid = false;
  }

  return (
    <div className="jb-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeRef.current(); }}>
      <section ref={dialogRef} className="jb-dialog" role="dialog" aria-modal="true" aria-labelledby="jb-share-title">
        <header className="jb-dialog-header">
          <h2 id="jb-share-title">{config.copy.shareTitle}</h2>
          <p>{config.copy.shareBody}</p>
        </header>
        <div className="jb-dialog-body">
          {record.processes.filter((process) => process.id.startsWith("custom-")).map((process) => (
            <div className="jb-min-width-0" key={process.id}>
              <label className="jb-field-label" htmlFor={`jb-share-${process.id}`}>{config.copy.previewLabel}</label>
              <input
                className="jb-input"
                id={`jb-share-${process.id}`}
                maxLength={60}
                value={labels[process.id] ?? ""}
                onChange={(event) => onLabelChange(process.id, event.target.value)}
              />
            </div>
          ))}
          <div className="jb-preview" aria-label={config.copy.sharePreview}>
            <h3>{config.copy.sharePreview}</h3>
            {!previewValid && <p className="jb-error" role="alert">{config.copy.labelError}</p>}
            {previewValid && preview.map((section, index) => (
              <section className="jb-preview-section" key={`${index}-${section.title}`}>
                <h4>{section.title}</h4>
                {section.lines.map((line, lineIndex) => <p key={`${lineIndex}-${line}`}>{line}</p>)}
              </section>
            ))}
          </div>
          <label className="jb-check-line mt-4">
            <input ref={reviewRef} type="checkbox" checked={reviewed} onChange={(event) => onReviewedChange(event.target.checked)} />
            <span>{config.copy.shareReviewed}</span>
          </label>
          {message && (
            <p
              ref={messageRef}
              className={message === config.copy.copied ? "jb-guidance" : "jb-error"}
              tabIndex={-1}
              role={message === config.copy.copied ? "status" : "alert"}
            >
              {message}
            </p>
          )}
          <div className="jb-step-actions">
            <Button type="button" variant="outline" onClick={() => closeRef.current()}>{config.copy.cancel}</Button>
            <Button type="button" disabled={!reviewed || !previewValid} onClick={onCopy}>{config.copy.copyReviewed}</Button>
          </div>
        </div>
      </section>
    </div>
  );
}
