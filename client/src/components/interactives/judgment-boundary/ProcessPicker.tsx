import type { Content } from "@shared/interactives/judgment-boundary/config";
import { Button } from "@/components/ui/button";

export function ProcessPicker({
  config,
  selectedIds,
  customLabels,
  customDraft,
  error,
  onDraftChange,
  onToggle,
  onAdd,
}: {
  config: Content;
  selectedIds: string[];
  customLabels: Record<string, string>;
  customDraft: string;
  error: string;
  onDraftChange: (value: string) => void;
  onToggle: (id: string, selected: boolean) => void;
  onAdd: () => void;
}) {
  const copy = config.copy;
  const groups = Array.from(new Set(config.processes.map((process) => process.group)));

  return (
    <section className="jb-panel" aria-labelledby="jb-process-title">
      <div className="jb-panel-inner">
        <h2 className="jb-section-heading" id="jb-process-title" tabIndex={-1}>{copy.pickTitle}</h2>
        <p className="jb-section-lede">{copy.pickBody}</p>
        <div className="jb-groups">
          {groups.map((group) => (
            <section className="jb-group" key={group} aria-labelledby={`jb-group-${group.toLowerCase()}`}>
              <h3 id={`jb-group-${group.toLowerCase()}`}>{group}</h3>
              <div className="jb-choice-list">
                {config.processes.filter((process) => process.group === group).map((process) => (
                  <label className="jb-check-option" key={process.id}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(process.id)}
                      onChange={(event) => onToggle(process.id, event.target.checked)}
                    />
                    <span className="jb-choice-text jb-wrap-anywhere">{process.label}</span>
                  </label>
                ))}
              </div>
            </section>
          ))}
          <section className="jb-group" aria-labelledby="jb-custom-group">
            <h3 id="jb-custom-group">{copy.customLabel}</h3>
            {Object.keys(customLabels).length > 0 && (
              <div className="jb-choice-list">
                {Object.entries(customLabels).map(([id, label]) => (
                  <label className="jb-check-option" key={id}>
                    <input type="checkbox" checked={selectedIds.includes(id)} onChange={(event) => onToggle(id, event.target.checked)} />
                    <span className="jb-choice-text jb-wrap-anywhere">{label}</span>
                  </label>
                ))}
              </div>
            )}
            <div className="jb-custom-add">
              <div className="jb-min-width-0">
                <label className="jb-field-label" htmlFor="jb-custom-process">{copy.customLabel}</label>
                <input
                  className="jb-input jb-wrap-anywhere"
                  id="jb-custom-process"
                  value={customDraft}
                  maxLength={60}
                  onChange={(event) => onDraftChange(event.target.value)}
                />
              </div>
              <Button type="button" variant="outline" onClick={onAdd}>{copy.add}</Button>
            </div>
          </section>
        </div>
        {error && <p className="jb-error" id="jb-flow-error" tabIndex={-1} role="alert">{error}</p>}
      </div>
    </section>
  );
}
