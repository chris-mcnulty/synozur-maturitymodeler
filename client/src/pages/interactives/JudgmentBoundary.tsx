import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Helmet } from "react-helmet-async";
import { Button } from "@/components/ui/button";
import { content as currentContent, getContent, template } from "@shared/interactives/judgment-boundary/config";
import {
  evaluateRecord,
  newRecord,
  type DecisionInput,
  type ProcessInput,
} from "@shared/interactives/judgment-boundary/engine";
import { decodeShare, landingUtm, type Utm } from "@shared/interactives/judgment-boundary/share";
import { useAuth } from "@/hooks/use-auth";
import { queryClient } from "@/lib/queryClient";
import { trackJudgment } from "@/lib/interactives/judgment-boundary-analytics";
import { ControlQuestions } from "@/components/interactives/judgment-boundary/ControlQuestions";
import { DecisionRecord } from "@/components/interactives/judgment-boundary/DecisionRecord";
import { IntroPanel } from "@/components/interactives/judgment-boundary/IntroPanel";
import { ProcessBoundaryFields } from "@/components/interactives/judgment-boundary/ProcessBoundaryFields";
import { ProcessPicker } from "@/components/interactives/judgment-boundary/ProcessPicker";
import { RecordActions } from "@/components/interactives/judgment-boundary/RecordActions";
import { ShareReview } from "@/components/interactives/judgment-boundary/ShareReview";
import { StepActions } from "@/components/interactives/judgment-boundary/StepActions";
import { StepProgress } from "@/components/interactives/judgment-boundary/StepProgress";
import "@/components/interactives/judgment-boundary/JudgmentBoundary.css";

declare global {
  interface Window {
    __judgmentBoundaryLanding?: { fragment: string; search: string };
  }
}

type Screen = "intro" | "processes" | "boundaries" | "controls" | "results";
type Answers = Record<string, Partial<ProcessInput>>;
type InitialState = { screen: Screen; record: DecisionInput | null; invalidShare: boolean };
type SavedState = "saved" | "emailed" | "emailFailed" | "";

function readInitialState(): InitialState {
  if (typeof window === "undefined") {
    return { screen: "intro", record: null, invalidShare: false };
  }
  const fragment = typeof window.__judgmentBoundaryLanding?.fragment === "string"
    ? window.__judgmentBoundaryLanding.fragment
    : window.location.hash;
  if (!fragment) return { screen: "intro", record: null, invalidShare: false };
  try {
    return { screen: "results", record: decodeShare(fragment), invalidShare: false };
  } catch {
    return { screen: "intro", record: null, invalidShare: true };
  }
}

function answersFrom(record: DecisionInput | null): Answers {
  return record ? Object.fromEntries(record.processes.map((process) => [process.id, { ...process }])) : {};
}

function customLabelsFrom(record: DecisionInput | null): Record<string, string> {
  if (!record) return {};
  return Object.fromEntries(record.processes.filter((process) => process.id.startsWith("custom-")).map((process) => [process.id, process.label ?? ""]));
}

export default function JudgmentBoundaryPage() {
  const { user } = useAuth();
  const initial = useMemo(readInitialState, []);
  const [screen, setScreen] = useState<Screen>(initial.screen);
  const [invalidShare, setInvalidShare] = useState(initial.invalidShare);
  const [record, setRecord] = useState<DecisionInput | null>(initial.record);
  const [selectedIds, setSelectedIds] = useState<string[]>(initial.record?.processes.map((process) => process.id) ?? []);
  const [customLabels, setCustomLabels] = useState<Record<string, string>>(() => customLabelsFrom(initial.record));
  const [customDraft, setCustomDraft] = useState("");
  const [answers, setAnswers] = useState<Answers>(() => answersFrom(initial.record));
  const [controlAnswers, setControlAnswers] = useState<Record<string, string>>(() => initial.record?.controls ?? {});
  const [error, setError] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [shareLabels, setShareLabels] = useState<Record<string, string>>({});
  const [shareReviewed, setShareReviewed] = useState(false);
  const [shareMessage, setShareMessage] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [sendEmail, setSendEmail] = useState(false);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [captureMessage, setCaptureMessage] = useState("");
  const [savedCompany, setSavedCompany] = useState("");
  const [savedState, setSavedState] = useState<SavedState>("");
  const requestId = useRef<string | null>(null);
  const completedOnce = useRef(false);
  const captureMessageRef = useRef<HTMLParagraphElement>(null);
  const [utm] = useState<Utm>(() => {
    if (typeof window === "undefined") return {};
    const landingSearch = typeof window.__judgmentBoundaryLanding?.search === "string"
      ? window.__judgmentBoundaryLanding.search
      : window.location.search;
    return landingUtm(landingSearch);
  });

  const activeContent = useMemo(
    () => record ? getContent(record.configVersion) : currentContent,
    [record],
  );
  // Access/legal policy is current even when viewing an archived decision record.
  const copy = { ...activeContent.copy, ...Object.fromEntries(
    ["privacy", "captureTitle", "captureBody", "consentLabel", "emailOutro"].map(key => [
      key, currentContent.copy[key as keyof typeof currentContent.copy],
    ]),
  ) };
  const displayContent = { ...activeContent, copy };
  const result = useMemo(() => record ? evaluateRecord(record) : null, [record]);
  const selectedProcesses = useMemo(() => selectedIds.map((id) => ({
    id,
    label: activeContent.processes.find((process) => process.id === id)?.label ?? customLabels[id] ?? "",
  })), [activeContent, customLabels, selectedIds]);
  const currentStep = screen === "processes" ? 0 : screen === "boundaries" ? 1 : screen === "controls" ? 2 : -1;

  useEffect(() => {
    const headingId: Record<Screen, string> = {
      intro: "jb-intro-title",
      processes: "jb-process-title",
      boundaries: "jb-boundary-title",
      controls: "jb-controls-title",
      results: "jb-record-title",
    };
    const heading = document.getElementById(headingId[screen]);
    if (!heading) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
  }, [screen]);

  useEffect(() => {
    if (error) document.getElementById("jb-flow-error")?.focus();
  }, [error]);

  useEffect(() => {
    if (captureMessage) captureMessageRef.current?.focus();
  }, [captureMessage]);

  useEffect(() => {
    const refresh = () => { void queryClient.invalidateQueries({ queryKey: ["/api/user"] }); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  useEffect(() => {
    if (user?.email) setEmail(current => current || user.email || "");
  }, [user?.email]);

  function requireAccount(): boolean {
    if (user) return true;
    setCaptureMessage("Sign in to save, download, print or share your record.");
    return false;
  }

  useEffect(() => {
    if (invalidShare && screen === "intro") {
      document.getElementById("jb-invalid-share")?.focus();
    }
  }, [invalidShare, screen]);

  function resetRequest() {
    requestId.current = null;
    setCaptureMessage("");
    setSavedState("");
    setSavedCompany("");
  }

  function start() {
    if (invalidShare) {
      if (window.__judgmentBoundaryLanding) {
        window.__judgmentBoundaryLanding = { ...window.__judgmentBoundaryLanding, fragment: "" };
      }
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
    }
    setInvalidShare(false);
    setError("");
    setScreen("processes");
    trackJudgment("jb_started");
  }

  function startFresh() {
    if (window.__judgmentBoundaryLanding) {
      window.__judgmentBoundaryLanding = { ...window.__judgmentBoundaryLanding, fragment: "" };
    }
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${window.location.search}`);
    setInvalidShare(false);
    setRecord(null);
    setSelectedIds([]);
    setCustomLabels({});
    setCustomDraft("");
    setAnswers({});
    setControlAnswers({});
    setError("");
    setCompany("");
    setEmail("");
    setConsent(false);
    setSendEmail(false);
    setCaptureBusy(false);
    setCaptureMessage("");
    setSavedCompany("");
    setSavedState("");
    setShareOpen(false);
    setShareLabels({});
    setShareReviewed(false);
    setShareMessage("");
    requestId.current = null;
    completedOnce.current = false;
    setScreen("intro");
  }

  function toggleProcess(id: string, checked: boolean) {
    setError("");
    resetRequest();
    if (checked) {
      if (selectedIds.length >= 6) {
        setError(copy.validationError);
        return;
      }
      const chosenLabel = activeContent.processes.find((process) => process.id === id)?.label ?? customLabels[id] ?? "";
      const duplicate = selectedProcesses.some((process) =>
        process.id !== id && process.label.trim().toLocaleLowerCase() === chosenLabel.trim().toLocaleLowerCase(),
      );
      if (duplicate) {
        setError(copy.labelError);
        return;
      }
      setSelectedIds((current) => current.includes(id) ? current : [...current, id]);
    } else {
      setSelectedIds((current) => current.filter((value) => value !== id));
    }
  }

  function addCustomProcess() {
    const label = customDraft.trim();
    if (!label || label.length > 60 || selectedIds.length >= 6) {
      setError(label ? copy.validationError : copy.labelError);
      return;
    }
    if (selectedProcesses.some((process) => process.label.trim().toLocaleLowerCase() === label.toLocaleLowerCase())) {
      setError(copy.labelError);
      return;
    }
    const id = `custom-${crypto.randomUUID()}`;
    setCustomLabels((current) => ({ ...current, [id]: label }));
    setSelectedIds((current) => [...current, id]);
    setCustomDraft("");
    setError("");
    resetRequest();
  }

  function updateAnswer(id: string, field: keyof ProcessInput, value: string) {
    setAnswers((current) => ({ ...current, [id]: { ...current[id], [field]: value } }));
    setError("");
    resetRequest();
  }

  function updateControl(controlId: string, value: string) {
    setControlAnswers((current) => ({ ...current, [controlId]: value }));
    setError("");
    resetRequest();
  }

  function validateProcesses() {
    const labels = selectedProcesses.map((process) => process.label.trim().toLocaleLowerCase());
    if (selectedIds.length < 3 || selectedIds.length > 6 || labels.some((label) => !label || label.length > 60) || new Set(labels).size !== labels.length) {
      setError(copy.validationError);
      return false;
    }
    return true;
  }

  function processRecord(): ProcessInput[] | null {
    if (!validateProcesses()) return null;
    const incomplete = selectedIds.some((id) => {
      const answer = answers[id];
      return !answer?.boundary || !answer.investment || !answer.baseline || !answer.owner;
    });
    if (incomplete) {
      setError(copy.validationError);
      return null;
    }
    return selectedIds.map((id) => ({
      id,
      ...(id.startsWith("custom-") ? { label: customLabels[id]?.trim() } : {}),
      boundary: answers[id]?.boundary!,
      investment: answers[id]?.investment!,
      baseline: answers[id]?.baseline!,
      owner: answers[id]?.owner!,
    }));
  }

  function nextFromProcesses() {
    if (!validateProcesses()) return;
    trackJudgment("jb_step_completed", { step: "processes" });
    setError("");
    setScreen("boundaries");
  }

  function nextFromBoundaries() {
    if (!processRecord()) return;
    trackJudgment("jb_step_completed", { step: "boundaries" });
    setError("");
    setScreen("controls");
  }

  function finish() {
    const processes = processRecord();
    if (!processes || activeContent.controls.some((control) => !controlAnswers[control.id])) {
      setError(copy.validationError);
      return;
    }
    const baseRecord = record ?? newRecord();
    const nextRecord: DecisionInput = {
      ...baseRecord,
      processes,
      controls: { ...controlAnswers },
    };
    try {
      evaluateRecord(nextRecord);
      setRecord(nextRecord);
      setScreen("results");
      setError("");
      if (!completedOnce.current) {
        completedOnce.current = true;
        trackJudgment("jb_step_completed", { step: "controls" });
        trackJudgment("jb_completed");
      }
    } catch {
      setError(copy.validationError);
    }
  }

  function openShareReview() {
    if (!record || !requireAccount()) return;
    const labels = Object.fromEntries(record.processes.filter((process) => process.id.startsWith("custom-")).map((process, index) => [
      process.id,
      template(copy.neutralLabel, { index: index + 1 }),
    ]));
    setShareLabels(labels);
    setShareReviewed(false);
    setShareMessage("");
    setShareOpen(true);
  }

  function updateShareLabel(id: string, value: string) {
    setShareLabels((current) => ({ ...current, [id]: value }));
    setShareReviewed(false);
    setShareMessage("");
  }

  async function copyShareLink() {
    if (!record || !shareReviewed || !requireAccount()) return;
    const shareRecord: DecisionInput = {
      ...record,
      processes: record.processes.map((process) => process.id.startsWith("custom-")
        ? { ...process, label: shareLabels[process.id] ?? process.label ?? "" }
        : { ...process }),
    };
    let fragment: string;
    try {
      const response = await fetch("/api/interactives/judgment-boundary/share", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ record: shareRecord }),
      });
      if (!response.ok) throw new Error("Unable to share");
      fragment = (await response.json()).fragment;
    } catch {
      setShareMessage(copy.invalidShare);
      return;
    }
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}${fragment}`);
      setShareMessage(copy.copied);
      trackJudgment("jb_share_copied");
    } catch {
      setShareMessage(copy.actionError);
    }
  }

  async function downloadPdf() {
    if (!record || !requireAccount()) return;
    try {
      const pdf = await import("@/services/judgmentBoundaryPdf");
      await pdf.downloadJudgmentPdf(record, savedCompany || undefined);
      trackJudgment("jb_pdf_downloaded");
    } catch {
      setCaptureMessage(copy.actionError);
    }
  }

  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record || !requireAccount()) return;
    if (!consent || (sendEmail && !email.trim()) || company.length > 160 || email.length > 254) {
      setCaptureMessage(copy.captureError);
      return;
    }
    if ((sendEmail || email.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setCaptureMessage(copy.captureError);
      return;
    }
    const stableRequestId = requestId.current ?? crypto.randomUUID();
    requestId.current = stableRequestId;
    setCaptureBusy(true);
    setCaptureMessage("");
    try {
      const response = await fetch("/api/interactives/judgment-boundary/record", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          record,
          ...(company.trim() ? { company: company.trim() } : {}),
          ...(email.trim() ? { email: email.trim() } : {}),
          consent: true,
          sendEmail,
          requestId: stableRequestId,
          utm,
        }),
      });
      if (!response.ok) {
        const statusCopy: Record<number, string> = {
          401: "Sign in again to save your record.",
          400: copy.captureError,
          409: copy.duplicateError,
          429: copy.rateError,
          503: copy.requestError,
        };
        setCaptureMessage(statusCopy[response.status] ?? copy.requestError);
        return;
      }
      const payload = await response.json() as { saved?: boolean; emailStatus?: "not_requested" | "sent" | "failed" };
      if (payload.saved !== true) {
        setCaptureMessage(copy.requestError);
        return;
      }
      setSavedCompany(company.trim());
      if (sendEmail) {
        trackJudgment("jb_email_submitted");
        if (payload.emailStatus === "sent") {
          setSavedState("emailed");
          setCaptureMessage(copy.emailed);
        } else {
          setSavedState("emailFailed");
          setCaptureMessage(copy.emailFailed);
        }
      } else {
        setSavedState("saved");
        setCaptureMessage(copy.saved);
      }
    } catch {
      setCaptureMessage(copy.requestError);
    } finally {
      setCaptureBusy(false);
    }
  }

  function setContact(setter: (value: string) => void, value: string) {
    setter(value);
    resetRequest();
  }

  return (
    <main className="jb-page">
      <Helmet>
        <title>{copy.name} | {copy.brand}</title>
        <meta name="description" content={copy.description} />
      </Helmet>
      <div className="jb-shell">
        <div className="jb-brandline"><strong>{copy.brand}</strong><span>{copy.eyebrow}</span></div>
        {screen === "intro" ? (
          <IntroPanel config={displayContent} onStart={start} />
        ) : (
          <>
            {currentStep >= 0 && <StepProgress config={activeContent} currentStep={currentStep} />}
            {screen === "processes" && (
              <div className="jb-flow-panel">
                <ProcessPicker
                  config={activeContent}
                  selectedIds={selectedIds}
                  customLabels={customLabels}
                  customDraft={customDraft}
                  error={error}
                  onDraftChange={setCustomDraft}
                  onToggle={toggleProcess}
                  onAdd={addCustomProcess}
                />
                <StepActions
                  config={activeContent}
                  onBack={() => { setError(""); setScreen("intro"); }}
                  onNext={nextFromProcesses}
                />
              </div>
            )}
            {screen === "boundaries" && (
              <section className="jb-panel" aria-labelledby="jb-boundary-title">
                <div className="jb-panel-inner">
                  <h2 className="jb-section-heading" id="jb-boundary-title" tabIndex={-1}>{copy.boundaryTitle}</h2>
                  {selectedProcesses.map((process) => (
                    <ProcessBoundaryFields
                      key={process.id}
                      process={process}
                      answer={answers[process.id] ?? {}}
                      config={activeContent}
                      onChange={(field, value) => updateAnswer(process.id, field, value)}
                    />
                  ))}
                  {error && <p className="jb-error" id="jb-flow-error" tabIndex={-1} role="alert">{error}</p>}
                  <StepActions
                    config={activeContent}
                    onBack={() => { setError(""); setScreen("processes"); }}
                    onNext={nextFromBoundaries}
                  />
                </div>
              </section>
            )}
            {screen === "controls" && (
              <ControlQuestions
                config={activeContent}
                answers={controlAnswers}
                error={error}
                onChange={updateControl}
                onBack={() => { setError(""); setScreen("boundaries"); }}
                onFinish={finish}
              />
            )}
            {screen === "results" && result && (
              <div className="jb-results-root">
                <div className="jb-results-stack">
                  <DecisionRecord result={result} config={activeContent} company={savedCompany} />
                  <RecordActions
                    config={displayContent}
                    signedIn={Boolean(user)}
                    utm={utm}
                    company={company}
                    email={email}
                    consent={consent}
                    sendEmail={sendEmail}
                    captureBusy={captureBusy}
                    captureMessage={captureMessage}
                    savedState={savedState}
                    captureMessageRef={captureMessageRef}
                    onCompanyChange={(value) => setContact(setCompany, value)}
                    onEmailChange={(value) => setContact(setEmail, value)}
                    onConsentChange={(value) => { setConsent(value); resetRequest(); }}
                    onSendEmailChange={(value) => { setSendEmail(value); resetRequest(); }}
                    onSubmit={saveRecord}
                    onDownload={() => void downloadPdf()}
                    onPrint={() => { if (requireAccount()) window.print(); }}
                    onShare={openShareReview}
                  />
                </div>
              </div>
            )}
          </>
        )}
        {invalidShare && screen === "intro" && (
          <section className="jb-panel mt-5" role="alert">
            <div className="jb-panel-inner">
              <p className="jb-error mt-0" id="jb-invalid-share" tabIndex={-1}>{copy.invalidShare}</p>
              <Button className="mt-3" onClick={startFresh}>{copy.startFresh}</Button>
            </div>
          </section>
        )}
        <footer className="jb-footer">
          <p>{template(copy.footer, { date: activeContent.statusVerifiedAsOf })}</p>
          <p>Use of this tool is subject to Synozur’s <a className="underline" href="https://www.synozur.com/terms" target="_blank" rel="noopener noreferrer">Terms and Conditions</a> and <a className="underline" href="https://www.synozur.com/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>.</p>
        </footer>
      </div>
      <ShareReview
        open={shareOpen}
        record={record}
        config={activeContent}
        labels={shareLabels}
        reviewed={shareReviewed}
        message={shareMessage}
        onLabelChange={updateShareLabel}
        onReviewedChange={setShareReviewed}
        onClose={() => setShareOpen(false)}
        onCopy={() => void copyShareLink()}
      />
    </main>
  );
}
