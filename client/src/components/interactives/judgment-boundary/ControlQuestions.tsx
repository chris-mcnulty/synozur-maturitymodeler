import type { Content } from "@shared/interactives/judgment-boundary/config";
import { StepActions } from "@/components/interactives/judgment-boundary/StepActions";

export function ControlQuestions({
  config,
  answers,
  error,
  onChange,
  onBack,
  onFinish,
}: {
  config: Content;
  answers: Record<string, string>;
  error: string;
  onChange: (controlId: string, ownerId: string) => void;
  onBack: () => void;
  onFinish: () => void;
}) {
  const copy = config.copy;
  return (
    <section className="jb-panel" aria-labelledby="jb-controls-title">
      <div className="jb-panel-inner">
        <h2 className="jb-section-heading" id="jb-controls-title" tabIndex={-1}>{copy.controlsTitle}</h2>
        <div className="jb-controls">
          {config.controls.map((control) => (
            <article className="jb-control-card" key={control.id}>
              <h3 className="jb-wrap-anywhere">{control.question}</h3>
              <fieldset className="jb-fieldset">
                <legend>{copy.currentOwner}</legend>
                <div className="jb-option-grid">
                  {config.controlOwners.map((owner) => (
                    <label className="jb-radio-option" key={owner.id}>
                      <input
                        type="radio"
                        name={`control-${control.id}`}
                        value={owner.id}
                        checked={answers[control.id] === owner.id}
                        onChange={() => onChange(control.id, owner.id)}
                      />
                      <span className="jb-choice-text jb-wrap-anywhere">{owner.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {answers[control.id] && (
                <div className="jb-recommendation" aria-live="polite">
                  <span><strong>{copy.recommendedOwner}:</strong> {control.recommendedOwner}</span>
                  <span><strong>{copy.itConfigures}:</strong> {control.itConfigures}</span>
                  {control.defaultIfUndecided && <span><strong>{copy.defaultLabel}:</strong> {control.defaultIfUndecided}</span>}
                </div>
              )}
            </article>
          ))}
        </div>
        {error && <p className="jb-error" id="jb-flow-error" tabIndex={-1} role="alert">{error}</p>}
        <StepActions config={config} onBack={onBack} onNext={onFinish} finish />
      </div>
    </section>
  );
}
