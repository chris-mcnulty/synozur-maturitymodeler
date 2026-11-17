import type { FormEvent, RefObject } from "react";
import { ArrowDownToLine, ExternalLink, Link2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Content } from "@shared/interactives/judgment-boundary/config";
import { ctaUrl, type Utm } from "@shared/interactives/judgment-boundary/share";
import { trackJudgment } from "@/lib/interactives/judgment-boundary-analytics";

type SavedState = "saved" | "emailed" | "emailFailed" | "";

export function RecordActions({
  config,
  utm,
  company,
  email,
  consent,
  sendEmail,
  captureBusy,
  captureMessage,
  savedState,
  captureMessageRef,
  onCompanyChange,
  onEmailChange,
  onConsentChange,
  onSendEmailChange,
  onSubmit,
  onDownload,
  onPrint,
  onShare,
}: {
  config: Content;
  utm: Utm;
  company: string;
  email: string;
  consent: boolean;
  sendEmail: boolean;
  captureBusy: boolean;
  captureMessage: string;
  savedState: SavedState;
  captureMessageRef: RefObject<HTMLParagraphElement>;
  onCompanyChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onConsentChange: (value: boolean) => void;
  onSendEmailChange: (value: boolean) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDownload: () => void;
  onPrint: () => void;
  onShare: () => void;
}) {
  const copy = config.copy;
  return (
    <>
      <section className="jb-panel jb-screen-only">
        <div className="jb-panel-inner">
          <h2 className="jb-section-heading">{copy.resourcesTitle}</h2>
          <div className="jb-resources">
            {config.ctas.map((cta) => {
              const url = ctaUrl(cta.url, utm);
              return url ? (
                <a
                  className="jb-resource"
                  key={cta.id}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackJudgment("jb_cta_clicked", { cta: cta.id })}
                >
                  <span className="jb-wrap-anywhere">{cta.label}</span>
                  <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <div className="jb-unavailable jb-wrap-anywhere" key={cta.id}>
                  <span>{cta.label}</span><span>{copy.unavailable}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      <section className="jb-panel jb-screen-only">
        <div className="jb-panel-inner">
          <h2 className="jb-section-heading">{copy.captureTitle}</h2>
          <p className="jb-section-lede">{copy.captureBody}</p>
          <form className="jb-capture hs-do-not-collect" data-hs-do-not-collect="true" onSubmit={onSubmit}>
            <div className="jb-capture-fields">
              <div className="jb-min-width-0">
                <label className="jb-field-label" htmlFor="jb-company">{copy.companyLabel}</label>
                <input className="jb-input jb-wrap-anywhere" id="jb-company" value={company} maxLength={160} onChange={(event) => onCompanyChange(event.target.value)} />
              </div>
              <div className="jb-min-width-0">
                <label className="jb-field-label" htmlFor="jb-email">{copy.emailLabel}</label>
                <input className="jb-input jb-wrap-anywhere" id="jb-email" type="text" inputMode="email" autoComplete="email" value={email} maxLength={254} onChange={(event) => onEmailChange(event.target.value)} />
              </div>
            </div>
            <label className="jb-check-line">
              <input type="checkbox" checked={consent} onChange={(event) => onConsentChange(event.target.checked)} />
              <span>{copy.consentLabel}</span>
            </label>
            <label className="jb-check-line">
              <input type="checkbox" checked={sendEmail} onChange={(event) => onSendEmailChange(event.target.checked)} />
              <span>{copy.sendEmailLabel}</span>
            </label>
            {captureMessage && (
              <p className={savedState ? "jb-guidance" : "jb-error"} id="jb-capture-message" ref={captureMessageRef} tabIndex={-1} role={savedState ? "status" : "alert"}>
                {captureMessage}
              </p>
            )}
            <div className="jb-step-actions">
              <Button type="submit" disabled={captureBusy || Boolean(savedState)}>
                {captureBusy ? copy.saving : sendEmail ? copy.saveAndEmail : copy.save}
              </Button>
            </div>
          </form>
        </div>
      </section>
      <div className="jb-action-row jb-screen-only">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={onDownload}>
            <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />{copy.download}
          </Button>
          <Button type="button" variant="outline" onClick={onPrint}>
            <Printer className="h-4 w-4" aria-hidden="true" />{copy.print}
          </Button>
          <Button type="button" variant="outline" onClick={onShare}>
            <Link2 className="h-4 w-4" aria-hidden="true" />{copy.share}
          </Button>
        </div>
      </div>
    </>
  );
}
