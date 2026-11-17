import type { Content } from "@shared/interactives/judgment-boundary/config";

export function StepProgress({ config, currentStep }: { config: Content; currentStep: number }) {
  const labels = [config.copy.processStep, config.copy.boundaryStep, config.copy.controlStep];
  const progress = ((currentStep + 1) / labels.length) * 100;
  return (
    <div className="jb-progress-wrap" aria-label={config.copy.steps}>
      <div className="jb-progress-heading">
        <span>{config.copy.steps}</span>
        <strong>{labels[currentStep]}</strong>
      </div>
      <div className="jb-progress-track" role="progressbar" aria-label={config.copy.steps} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <div className="jb-progress-fill" style={{ transform: `scaleX(${progress / 100})` }} />
      </div>
      <ol className="jb-sr-only">
        {labels.map((label, index) => <li key={label} aria-current={index === currentStep ? "step" : undefined}>{label}</li>)}
      </ol>
    </div>
  );
}
