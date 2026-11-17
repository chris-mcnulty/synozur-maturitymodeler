import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Content } from "@shared/interactives/judgment-boundary/config";

export function IntroPanel({ config, onStart }: { config: Content; onStart: () => void }) {
  const copy = config.copy;
  return (
    <section className="jb-intro">
      <p className="jb-eyebrow">{copy.eyebrow}</p>
      <h1 id="jb-intro-title" tabIndex={-1}>{copy.headline}</h1>
      <p className="jb-intro-copy">{copy.intro}</p>
      <p className="jb-attribution">{copy.attribution}</p>
      <Button className="mt-7 min-h-12 px-6 text-base" onClick={onStart}>
        {copy.start}<ArrowRight className="ms-2 h-4 w-4" aria-hidden="true" />
      </Button>
      <p className="jb-privacy">{copy.privacy}</p>
    </section>
  );
}
