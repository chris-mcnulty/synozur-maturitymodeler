import type { Content } from "@shared/interactives/judgment-boundary/config";
import type { ProcessInput } from "@shared/interactives/judgment-boundary/engine";

type Fields = Pick<ProcessInput, "boundary" | "investment" | "baseline" | "owner">;

export function ProcessBoundaryFields({
  process,
  answer,
  config,
  onChange,
}: {
  process: { id: string; label: string };
  answer: Partial<Fields>;
  config: Content;
  onChange: (field: keyof Fields, value: string) => void;
}) {
  const copy = config.copy;
  const fieldNames = {
    boundary: copy.boundaryLabel,
    investment: copy.investmentLabel,
    baseline: copy.baselineLabel,
    owner: copy.ownerLabel,
  };

  return (
    <article className="jb-process-card">
      <h3 className="jb-wrap-anywhere">{process.label}</h3>
      <fieldset className="jb-fieldset">
        <legend>{fieldNames.boundary}</legend>
        <div className="jb-option-grid">
          {config.boundaries.map((option) => {
            const labelId = `jb-boundary-name-${process.id}-${option.id}`;
            const descriptionId = `jb-boundary-description-${process.id}-${option.id}`;
            return (
              <label className="jb-option-card" key={option.id}>
                <input
                  type="radio"
                  name={`boundary-${process.id}`}
                  value={option.id}
                  checked={answer.boundary === option.id}
                  aria-labelledby={labelId}
                  aria-describedby={descriptionId}
                  onChange={() => onChange("boundary", option.id)}
                />
                <span className="jb-option-copy">
                  <strong id={labelId}>{option.label}</strong>
                  <small id={descriptionId}>{option.definition}</small>
                </span>
              </label>
            );
          })}
        </div>
        {answer.boundary && (
          <p className="jb-guidance">
            {config.boundaries.find((option) => option.id === answer.boundary)?.guidance}
          </p>
        )}
      </fieldset>
      <fieldset className="jb-fieldset">
        <legend>{fieldNames.investment}</legend>
        <div className="jb-option-grid">
          {config.investments.map((option) => {
            const labelId = `jb-investment-name-${process.id}-${option.id}`;
            const descriptionId = `jb-investment-description-${process.id}-${option.id}`;
            return (
              <label className="jb-option-card" key={option.id}>
                <input
                  type="radio"
                  name={`investment-${process.id}`}
                  value={option.id}
                  checked={answer.investment === option.id}
                  aria-labelledby={labelId}
                  aria-describedby={descriptionId}
                  onChange={() => onChange("investment", option.id)}
                />
                <span className="jb-option-copy">
                  <strong id={labelId}>{option.label}</strong>
                  <small id={descriptionId}>{option.guidance}</small>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset className="jb-fieldset">
        <legend>{fieldNames.baseline}</legend>
        <div className="jb-option-grid">
          {config.baselines.map((option) => (
            <label className="jb-radio-option" key={option.id}>
              <input
                type="radio"
                name={`baseline-${process.id}`}
                value={option.id}
                checked={answer.baseline === option.id}
                onChange={() => onChange("baseline", option.id)}
              />
              <span className="jb-choice-text">{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="jb-fieldset">
        <legend>{fieldNames.owner}</legend>
        <div className="jb-option-grid">
          {config.owners.map((option) => (
            <label className="jb-radio-option" key={option.id}>
              <input
                type="radio"
                name={`owner-${process.id}`}
                value={option.id}
                checked={answer.owner === option.id}
                onChange={() => onChange("owner", option.id)}
              />
              <span className="jb-choice-text">{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </article>
  );
}
