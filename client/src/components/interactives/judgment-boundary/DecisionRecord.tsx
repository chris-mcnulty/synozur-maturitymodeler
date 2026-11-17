import type { Content } from "@shared/interactives/judgment-boundary/config";
import { template } from "@shared/interactives/judgment-boundary/config";
import type { DecisionResult } from "@shared/interactives/judgment-boundary/engine";

export function DecisionRecord({
  result,
  config,
  company,
}: {
  result: DecisionResult;
  config: Content;
  company: string;
}) {
  const copy = config.copy;
  return (
    <section className="jb-panel jb-print-area">
      <div className="jb-panel-inner">
        <header className="jb-record-header">
          <div>
            <p className="jb-eyebrow">{copy.brand}</p>
            <h2 id="jb-record-title" tabIndex={-1}>{copy.recordTitle}</h2>
          </div>
          <div className="jb-metrics">
            {company && <span className="jb-metric jb-wrap-anywhere">{company}</span>}
            <span className="jb-metric">{copy.recordDate}: {result.input.date}</span>
            <span className="jb-metric">{template(copy.processCount, { count: result.processes.length })}</span>
            <span className="jb-metric">{template(copy.businessCount, { count: result.decisionsOwned })}</span>
          </div>
        </header>
        {result.banner && <p className="jb-banner">{result.banner}</p>}

        <section className="jb-record-section jb-process-results" aria-label={copy.boundaryTitle}>
          {result.processes.map((process) => (
            <article className="jb-result-process" key={process.id}>
              <h4 className="jb-wrap-anywhere">{process.label}</h4>
              <div className="jb-result-tags">
                <span className="jb-tag jb-wrap-anywhere">{process.boundaryLabel}</span>
                <span className="jb-tag jb-wrap-anywhere">{process.investmentLabel}</span>
              </div>
              <p className="jb-result-meta jb-wrap-anywhere"><strong>{copy.ownerLabel}:</strong> {process.ownerLabel}</p>
              <p className="jb-result-meta jb-wrap-anywhere"><strong>{copy.baselineLabel}</strong> {process.baselineLabel}</p>
              <p className="jb-result-guidance jb-wrap-anywhere">{process.boundaryGuidance}</p>
              <p className="jb-result-guidance jb-wrap-anywhere">{process.investmentGuidance}</p>
              {process.flags.length > 0 && (
                <ul className="jb-result-flags">
                  {process.flags.map((flag) => <li className="jb-wrap-anywhere" key={flag.id}>{flag.text}</li>)}
                </ul>
              )}
            </article>
          ))}
        </section>

        <section className="jb-record-section">
          <h3>{copy.inheritedTitle}</h3>
          {result.inherited.length === 0 ? <p className="jb-result-meta">{copy.noInherited}</p> : (
            <div>
              {result.inherited.map((control) => (
                <div className="jb-inherited-item jb-wrap-anywhere" key={control.id}>
                  <strong>{control.question}</strong>
                  <span><strong>{copy.currentOwner}:</strong> {config.controlOwners.find((owner) => owner.id === result.input.controls[control.id])?.label}</span>
                  <span><strong>{copy.recommendedOwner}:</strong> {control.recommendedOwner}</span>
                  <span><strong>{copy.itConfigures}:</strong> {control.itConfigures}</span>
                  {control.defaultIfUndecided && <span><strong>{copy.defaultLabel}:</strong> {control.defaultIfUndecided}</span>}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="jb-record-section">
          <h3>{copy.movesTitle}</h3>
          <ol className="jb-moves">{result.nextMoves.map((move, index) => <li className="jb-wrap-anywhere" key={`${index}-${move}`}>{move}</li>)}</ol>
        </section>

        <footer className="jb-record-footer">
          <p>{template(copy.versionLabel, { version: result.config.version, ruleVersion: result.config.ruleVersion })}</p>
          <p>{template(copy.footer, { date: config.statusVerifiedAsOf })}</p>
        </footer>
      </div>
    </section>
  );
}
