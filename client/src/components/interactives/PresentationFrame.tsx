import { useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize, Minimize, X } from "lucide-react";
import { useTranslation } from "react-i18next";

export const STAGE_WIDTH = 1920;
export const STAGE_HEIGHT = 1080;

interface PresentationFrameProps {
  /** Accessible name for the stage region. */
  label: string;
  children: ReactNode;
  onExit: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  /** Extra key handling (e.g. Space to reveal). Return true when handled. */
  onKey?: (e: KeyboardEvent) => boolean;
}

function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

/**
 * Reusable full-screen stage for interactives: renders children on a fixed
 * 1920×1080 canvas scaled to fit the window, with keyboard navigation
 * (←/→, PageUp/PageDown for presenter clickers, Esc to exit).
 */
export function PresentationFrame({ label, children, onExit, onNext, onPrev, onKey }: PresentationFrameProps) {
  const { t, i18n } = useTranslation();
  const [scale, setScale] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const resize = () => setScale(Math.min(window.innerWidth / STAGE_WIDTH, window.innerHeight / STAGE_HEIGHT));
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (onKey?.(e)) {
        e.preventDefault();
        return;
      }
      if ((e.key === (i18n.dir() === "rtl" ? "ArrowLeft" : "ArrowRight") || e.key === "PageDown") && onNext) {
        e.preventDefault();
        onNext();
      } else if ((e.key === (i18n.dir() === "rtl" ? "ArrowRight" : "ArrowLeft") || e.key === "PageUp") && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "Escape" && !document.fullscreenElement) {
        e.preventDefault();
        onExit();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onKey, onNext, onPrev, onExit, i18n, i18n.resolvedLanguage]);

  useEffect(() => {
    rootRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-black outline-none"
      data-testid="presentation-frame"
    >
      <section
        dir={i18n.dir()}
        aria-label={label}
        className="relative shrink-0 overflow-hidden bg-[#0b0b12] text-white"
        style={{
          width: STAGE_WIDTH,
          height: STAGE_HEIGHT,
          transform: `scale(${scale})`,
          transformOrigin: "center center",
        }}
      >
        {children}
      </section>
      <div className="absolute end-3 top-3 flex gap-2">
        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex items-center gap-1 rounded-md border border-white/40 bg-black/60 px-3 py-1.5 text-sm text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-300"
          data-testid="button-fullscreen"
        >
          {isFullscreen ? <Minimize className="h-4 w-4" aria-hidden="true" /> : <Maximize className="h-4 w-4" aria-hidden="true" />}
          {t("interactives.fullScreen")}
        </button>
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-1 rounded-md border border-white/40 bg-black/60 px-3 py-1.5 text-sm text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-300"
          data-testid="button-exit-presentation"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          {t("interactives.exitPresentation")}
        </button>
      </div>
    </div>
  );
}
