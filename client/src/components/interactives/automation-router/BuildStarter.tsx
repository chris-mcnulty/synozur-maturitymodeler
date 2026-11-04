import { useState } from "react";
import { AlertTriangle, BookOpenCheck, Copy, Download, Hammer, Loader2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useRouterStarter } from "@/hooks/use-router-starter";
import { useRouterTranslation } from "@/lib/interactives/use-router-translation";
import { apiErrorMessage } from "@/lib/interactives/errors";
import type { Route } from "@shared/interactives/automation-router/content";
import type { StarterOutput } from "@shared/interactives/automation-router/starter";
import { StarterMarkdown } from "./StarterMarkdown";

type Labels = {
  cta: string;
  title: string;
  build: string;
  stopCta: string;
  stopBuild: string;
  stale: string;
  dirty: string;
  unavailable: string;
  statusError: string;
  retry: string;
  warning: string;
  copy: string;
  copied: string;
  copyError: string;
  download: string;
  downloadError: string;
  saved: string;
  signIn: string;
  owner: string;
  before: string;
  experiment: string;
  success: string;
  watch: string;
  climb: string;
  stepDown: string;
  governance: string;
  flags: string;
  gut: string;
  sources: string;
  guide: string;
  location: string;
  open: string;
  updated: string;
  estimate: string;
  pending: string;
  resume: string;
  dialogDescription: string;
  ready: string;
};

const localeText: Record<string, Labels> = {
  en: {
    cta: "Would you like to know how to start building it?",
    title: "Build starter",
    build: "Get started building",
    stopCta: "Would you like a safer alternative?",
    stopBuild: "Explore the safer alternative",
    stale: "This starter uses an older guide version or request revision. Review it or generate an updated one.",
    dirty: "Your request has unsaved changes. This saved starter reflects the earlier version.",
    unavailable: "Grounding is not available right now. Your public route result remains valid; try again later.",
    statusError: "We couldn't check guide availability.",
    retry: "Retry",
    warning: "Safety note: this is a practical starting point, not approval to automate a consequential decision. Keep a named human owner and test with limited scope.",
    copy: "Copy starter",
    copied: "Starter copied",
    copyError: "We couldn't copy the starter. Check clipboard permissions and try again.",
    download: "Download text",
    downloadError: "We couldn't download the starter. Please try again.",
    saved: "Starter saved",
    signIn: "Save your request and create a free account or sign in to generate a private starter.",
    owner: "Agent routes require a named accountable owner before a build starter can be generated. Add an owner in Governance checks, then try again.",
    before: "Before you start",
    experiment: "First experiment",
    success: "Success looks like",
    watch: "Watch for",
    climb: "Climb if",
    stepDown: "Step down if",
    governance: "Governance notes",
    flags: "Flags to resolve",
    gut: "Gut check",
    sources: "Sources",
    guide: "Guide",
    location: "Where to build",
    open: "Open starter",
    updated: "Generate updated starter",
    estimate: "Plan for about 30 seconds to prepare your starter.",
    pending: "Preparing your starter. This can take longer than expected. You can close this window and reopen it; generation will keep running.",
    resume: "You can refresh or close the browser. Return to this saved request to resume progress or view your starter.",
    dialogDescription: "A practical, reviewable starting point for a small, responsible automation experiment.",
    ready: "Your starter is ready to review.",
  },
  es: {
    cta: "¿Te gustaría saber cómo empezar a construirlo?",
    title: "Guía para empezar",
    build: "Empezar a construir",
    stopCta: "¿Quieres una alternativa más segura?",
    stopBuild: "Ver una alternativa más segura",
    stale: "Esta guía o solicitud usa una versión anterior. Revísala o genera una actualizada.",
    dirty: "La solicitud tiene cambios sin guardar. Esta guía refleja la versión anterior.",
    unavailable: "La guía no está disponible ahora. El resultado público sigue siendo válido; inténtalo más tarde.",
    statusError: "No pudimos comprobar la disponibilidad de la guía.",
    retry: "Reintentar",
    warning: "Seguridad: este es un punto de partida, no una aprobación para automatizar decisiones importantes. Mantén una persona responsable y prueba con alcance limitado.",
    copy: "Copiar guía",
    copied: "Guía copiada",
    copyError: "No pudimos copiar la guía. Revisa los permisos del portapapeles e inténtalo de nuevo.",
    download: "Descargar texto",
    downloadError: "No pudimos descargar la guía. Inténtalo de nuevo.",
    saved: "Guía guardada",
    signIn: "Guarda la solicitud y crea una cuenta gratuita o inicia sesión para generar una guía privada.",
    owner: "Las rutas de agente requieren una persona responsable identificada. Añádela en las comprobaciones de gobernanza antes de generar la guía.",
    before: "Antes de empezar",
    experiment: "Primer experimento",
    success: "Señal de éxito",
    watch: "Qué observar",
    climb: "Subir de nivel si",
    stepDown: "Bajar de nivel si",
    governance: "Notas de gobernanza",
    flags: "Puntos por resolver",
    gut: "Comprobación intuitiva",
    sources: "Fuentes",
    guide: "Guía",
    location: "Dónde construir",
    open: "Abrir guía",
    updated: "Generar una guía actualizada",
    estimate: "Reserva unos 30 segundos para preparar la guía.",
    pending: "Estamos preparando la guía. Puede tardar más de lo esperado. Puedes cerrar esta ventana y volver a abrirla; la generación continuará.",
    resume: "Puedes actualizar la página o cerrar el navegador. Vuelve a esta solicitud guardada para ver el progreso o la guía.",
    dialogDescription: "Un punto de partida práctico y revisable para un pequeño experimento de automatización responsable.",
    ready: "La guía está lista para revisarla.",
  },
  fr: {
    cta: "Souhaitez-vous savoir comment commencer à le construire ?",
    title: "Démarrer la construction",
    build: "Commencer à construire",
    stopCta: "Souhaitez-vous une alternative plus sûre ?",
    stopBuild: "Voir l’alternative plus sûre",
    stale: "Cette proposition utilise une ancienne version du guide ou de la demande. Vérifiez-la ou actualisez-la.",
    dirty: "Votre demande comporte des modifications non enregistrées. Cette proposition reflète la version précédente.",
    unavailable: "Le guide est indisponible. Votre résultat public reste valable ; réessayez plus tard.",
    statusError: "Impossible de vérifier la disponibilité du guide.",
    retry: "Réessayer",
    warning: "Sécurité : ceci est un point de départ, pas une autorisation d’automatiser une décision importante. Gardez un responsable humain et testez à petite échelle.",
    copy: "Copier",
    copied: "Proposition copiée",
    copyError: "Impossible de copier la proposition. Vérifiez les autorisations du presse-papiers puis réessayez.",
    download: "Télécharger le texte",
    downloadError: "Impossible de télécharger la proposition. Veuillez réessayer.",
    saved: "Proposition enregistrée",
    signIn: "Enregistrez la demande puis créez un compte gratuit ou connectez-vous pour générer une proposition privée.",
    owner: "Les parcours Agent nécessitent un responsable identifié. Ajoutez-le dans les contrôles de gouvernance avant de générer la proposition.",
    before: "Avant de commencer",
    experiment: "Premier test",
    success: "Critère de réussite",
    watch: "À surveiller",
    climb: "Monter d’un niveau si",
    stepDown: "Redescendre si",
    governance: "Notes de gouvernance",
    flags: "Points à résoudre",
    gut: "Vérification intuitive",
    sources: "Sources",
    guide: "Guide",
    location: "Où construire",
    open: "Ouvrir la proposition",
    updated: "Générer une proposition actualisée",
    estimate: "Prévoyez environ 30 secondes pour préparer la proposition.",
    pending: "Préparation de la proposition. Cela peut prendre plus de temps que prévu. Vous pouvez fermer cette fenêtre et la rouvrir ; la génération continuera.",
    resume: "Vous pouvez actualiser la page ou fermer le navigateur. Revenez à cette demande enregistrée pour retrouver la progression ou la proposition.",
    dialogDescription: "Un point de départ pratique et vérifiable pour une petite expérience d’automatisation responsable.",
    ready: "Votre proposition est prête à être vérifiée.",
  },
  de: {
    cta: "Möchten Sie wissen, wie Sie mit dem Aufbau beginnen können?",
    title: "Build-Starter",
    build: "Mit dem Aufbau beginnen",
    stopCta: "Möchten Sie eine sicherere Alternative?",
    stopBuild: "Sicherere Alternative ansehen",
    stale: "Dieser Starter basiert auf einer älteren Guide- oder Anfrageversion. Bitte prüfen oder aktualisieren.",
    dirty: "Ihre Anfrage enthält ungespeicherte Änderungen. Dieser Starter basiert auf der vorherigen Version.",
    unavailable: "Die Grundlage ist derzeit nicht verfügbar. Das öffentliche Routing-Ergebnis bleibt gültig; versuchen Sie es später erneut.",
    statusError: "Die Verfügbarkeit des Guides konnte nicht geprüft werden.",
    retry: "Erneut versuchen",
    warning: "Sicherheit: Dies ist ein praktischer Startpunkt, keine Freigabe zur Automatisierung folgenreicher Entscheidungen. Eine verantwortliche Person muss beteiligt bleiben; testen Sie begrenzt.",
    copy: "Starter kopieren",
    copied: "Starter kopiert",
    copyError: "Der Starter konnte nicht kopiert werden. Prüfen Sie die Zwischenablageberechtigung und versuchen Sie es erneut.",
    download: "Text herunterladen",
    downloadError: "Der Starter konnte nicht heruntergeladen werden. Bitte versuchen Sie es erneut.",
    saved: "Starter gespeichert",
    signIn: "Speichern Sie die Anfrage und erstellen Sie ein kostenloses Konto oder melden Sie sich an, um einen privaten Starter zu erstellen.",
    owner: "Agent-Routen benötigen eine benannte verantwortliche Person. Ergänzen Sie diese in den Governance-Prüfungen, bevor Sie einen Starter erzeugen.",
    before: "Vor dem Start",
    experiment: "Erstes Experiment",
    success: "Erfolg bedeutet",
    watch: "Achten Sie auf",
    climb: "Höherstufen, wenn",
    stepDown: "Zurückstufen, wenn",
    governance: "Governance-Hinweise",
    flags: "Offene Punkte",
    gut: "Plausibilitätsprüfung",
    sources: "Quellen",
    guide: "Guide",
    location: "Wo erstellen",
    open: "Starter öffnen",
    updated: "Aktualisierten Starter erstellen",
    estimate: "Planen Sie etwa 30 Sekunden für die Vorbereitung ein.",
    pending: "Der Starter wird vorbereitet. Das kann länger dauern als erwartet. Sie können dieses Fenster schließen und wieder öffnen; die Erstellung läuft weiter.",
    resume: "Sie können die Seite aktualisieren oder den Browser schließen. Kehren Sie zu dieser gespeicherten Anfrage zurück, um den Fortschritt oder den Starter zu sehen.",
    dialogDescription: "Ein praktischer, überprüfbarer Ausgangspunkt für ein kleines, verantwortungsvolles Automatisierungsexperiment.",
    ready: "Ihr Starter kann jetzt geprüft werden.",
  },
  ar: {
    cta: "هل ترغب في معرفة كيفية البدء ببنائه؟",
    title: "دليل البدء",
    build: "ابدأ البناء",
    stopCta: "هل ترغب في بديل أكثر أمانًا؟",
    stopBuild: "استكشف البديل الأكثر أمانًا",
    stale: "يستخدم هذا الدليل إصدارًا أقدم من الدليل أو الطلب. راجعه أو أنشئ إصدارًا محدّثًا.",
    dirty: "لديك تغييرات غير محفوظة في الطلب. يعكس هذا الدليل الإصدار السابق.",
    unavailable: "الدليل غير متاح الآن. تظل نتيجة التوجيه العامة صالحة؛ حاول لاحقًا.",
    statusError: "تعذر التحقق من توفر الدليل.",
    retry: "إعادة المحاولة",
    warning: "تنبيه السلامة: هذه نقطة بداية عملية وليست موافقة على أتمتة قرار مؤثر. أبقِ مسؤولًا بشريًا واختبر ضمن نطاق محدود.",
    copy: "نسخ الدليل",
    copied: "تم نسخ الدليل",
    copyError: "تعذر نسخ الدليل. تحقق من أذونات الحافظة ثم حاول مرة أخرى.",
    download: "تنزيل النص",
    downloadError: "تعذر تنزيل الدليل. حاول مرة أخرى.",
    saved: "تم حفظ الدليل",
    signIn: "احفظ الطلب وأنشئ حسابًا مجانيًا أو سجّل الدخول لإنشاء دليل خاص.",
    owner: "تتطلب مسارات الوكيل مسؤولًا محددًا. أضف المسؤول في فحوصات الحوكمة قبل إنشاء الدليل.",
    before: "قبل البدء",
    experiment: "التجربة الأولى",
    success: "علامة النجاح",
    watch: "راقب",
    climb: "صعّد إذا",
    stepDown: "خفّض إذا",
    governance: "ملاحظات الحوكمة",
    flags: "نقاط يجب حلها",
    gut: "مراجعة الحدس",
    sources: "المصادر",
    guide: "الدليل",
    location: "مكان البناء",
    open: "افتح الدليل",
    updated: "أنشئ دليلًا محدّثًا",
    estimate: "خطط لنحو 30 ثانية لإعداد الدليل.",
    pending: "جارٍ إعداد الدليل. قد يستغرق وقتًا أطول من المتوقع. يمكنك إغلاق هذه النافذة وإعادة فتحها؛ سيستمر الإنشاء.",
    resume: "يمكنك تحديث الصفحة أو إغلاق المتصفح. عُد إلى هذا الطلب المحفوظ لمتابعة التقدم أو عرض دليل البدء.",
    dialogDescription: "نقطة بداية عملية قابلة للمراجعة لتجربة أتمتة صغيرة ومسؤولة.",
    ready: "الدليل جاهز للمراجعة.",
  },
};

const bulletList = (items: string[] | undefined) => (items ?? []).map((item) => `- ${item}`).join("\n");

function asText(output: StarterOutput, guideVersion: string, labels: Labels) {
  return [
    `# ${output.headline}`,
    `${labels.guide}: ${guideVersion}`,
    "",
    output.why,
    "",
    `## ${labels.location}\n${output.where_to_build}`,
    `## ${labels.before}\n${bulletList(output.before_you_start)}`,
    `## ${output.starter.title}\n${output.starter.text}`,
    `## ${labels.experiment}\n${output.first_experiment.do}\n${labels.success}: ${output.first_experiment.success_looks_like}`,
    `## ${labels.watch}\n${labels.climb}: ${output.watch_for.climb_if}\n${labels.stepDown}: ${output.watch_for.step_down_if}`,
    `## ${labels.governance}\n${bulletList(output.governance_notes)}`,
    `## ${labels.flags}\n${bulletList(output.flags)}`,
    `## ${labels.gut}\n${output.gut_check}`,
    `## ${labels.sources}\n${bulletList(output.sources)}`,
  ].join("\n");
}

function BulletSection({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="space-y-2">
      <h3 className="text-base font-semibold tracking-tight">{title}</h3>
      <ul className="list-disc space-y-1.5 ps-5 text-sm leading-6">
        {items.map((item, index) => <li key={`${index}-${item}`}><StarterMarkdown>{item}</StarterMarkdown></li>)}
      </ul>
    </section>
  );
}

function StarterDocument({ output, guideVersion, labels }: { output: StarterOutput; guideVersion: string; labels: Labels }) {
  return (
    <div className="min-w-0 space-y-7">
      <header className="space-y-3 border-b border-border/70 pb-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="rounded-full bg-primary/10 px-2.5 py-1 font-medium text-primary">{labels.guide} {guideVersion}</span>
        </div>
        <h2 className="max-w-4xl text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{output.headline}</h2>
        <div className="max-w-4xl text-sm leading-7 text-muted-foreground sm:text-base"><StarterMarkdown>{output.why}</StarterMarkdown></div>
      </header>

      <section className="grid gap-3 rounded-xl border border-primary/20 bg-primary/[0.045] p-4 sm:p-5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">{labels.location}</h3>
        <div className="text-sm leading-7"><StarterMarkdown>{output.where_to_build}</StarterMarkdown></div>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-semibold tracking-tight">{output.starter.title}</h3>
        <div className="rounded-xl border border-border/80 bg-card p-4 sm:p-6">
          <StarterMarkdown>{output.starter.text}</StarterMarkdown>
        </div>
      </section>

      <BulletSection title={labels.before} items={output.before_you_start} />

      <section className="space-y-3 rounded-xl border border-border/80 bg-muted/35 p-4 sm:p-5">
        <h3 className="text-base font-semibold tracking-tight">{labels.experiment}</h3>
        <div className="text-sm leading-7"><StarterMarkdown>{output.first_experiment.do}</StarterMarkdown></div>
        <div className="space-y-1 border-s-2 border-primary/40 ps-3 text-sm leading-6 text-muted-foreground">
          <p className="font-medium text-foreground">{labels.success}</p>
          <StarterMarkdown>{output.first_experiment.success_looks_like}</StarterMarkdown>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-base font-semibold tracking-tight">{labels.watch}</h3>
        <div className="space-y-1 text-sm leading-7"><strong>{labels.climb}: </strong><StarterMarkdown>{output.watch_for.climb_if}</StarterMarkdown></div>
        <div className="space-y-1 text-sm leading-7"><strong>{labels.stepDown}: </strong><StarterMarkdown>{output.watch_for.step_down_if}</StarterMarkdown></div>
      </section>

      <BulletSection title={labels.governance} items={output.governance_notes} />
      <BulletSection title={labels.flags} items={output.flags} />

      <section className="space-y-2">
        <h3 className="text-base font-semibold tracking-tight">{labels.gut}</h3>
        <div className="text-sm leading-7"><StarterMarkdown>{output.gut_check}</StarterMarkdown></div>
      </section>

      <BulletSection title={labels.sources} items={output.sources} />
    </div>
  );
}

export function BuildStarter({
  itemId,
  route,
  dirty,
  ownerConfirmed,
  signedIn,
  onPrepare,
}: {
  itemId: string | null;
  route: Route;
  dirty: boolean;
  ownerConfirmed: boolean;
  signedIn: boolean;
  onPrepare: () => Promise<string | null>;
}) {
  const { i18n } = useRouterTranslation();
  const { toast } = useToast();
  const lang = i18n.resolvedLanguage?.split("-")[0] ?? "en";
  const labels = localeText[lang] ?? localeText.en;
  const locale = ["en", "es", "fr", "de", "ar"].includes(lang) ? lang : "en";
  const [preparationError, setPreparationError] = useState("");
  const { data, statusError, statusQueryError, refetch, isFetching, generate, isPending, error, dialogOpen: open, setDialogOpen: setOpen } =
    useRouterStarter({ itemId, locale, signedIn, onPrepare, savedMessage: labels.saved });
  const plan = data?.plan;
  const output = plan?.content;
  const staleFromRequest = !!plan && dirty;
  const stale = !!plan && (data.stale || staleFromRequest);
  const text = output && plan ? asText(output, plan.guideVersion, labels) : "";
  const blockedByOwner = route === "agent" && !ownerConfirmed;
  const direction = lang === "ar" ? "rtl" : undefined;

  const openDialog = () => setOpen(true);
  const generateStarter = () => {
    setPreparationError("");
    if (signedIn && !isPending && !output) {
      void generate();
    } else if (signedIn && !isPending && output) {
      void generate();
    } else if (!signedIn && !isPending) {
      void onPrepare().catch((prepareError) => {
        setPreparationError(apiErrorMessage(prepareError, labels.signIn));
      });
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: labels.copied });
    } catch {
      toast({ title: labels.copyError, variant: "destructive" });
    }
  };
  const download = () => {
    try {
      const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `orion-build-starter-${locale}.md`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch {
      toast({ title: labels.downloadError, variant: "destructive" });
    }
  };

  return (
    <>
      <Card className="border-primary/25 bg-primary/[0.035]">
        <CardContent className="space-y-4 p-5" dir={direction}>
          <div className="flex items-start gap-3">
            <Hammer className="mt-1 h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                {route === "do_not_automate" ? labels.stopCta : labels.cta}
              </p>
              <h3 className="mt-1 text-lg font-semibold">{labels.title}</h3>
            </div>
          </div>
          {!signedIn && <p className="text-sm leading-6 text-muted-foreground">{labels.signIn}</p>}
          {statusError && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive">
              <span>{labels.statusError} {apiErrorMessage(statusQueryError)}</span>
              {!open && <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching} data-testid="button-retry-starter-status">
                {labels.retry}
              </Button>}
            </div>
          )}
          {data && !data.guideAvailable && <p role="status" className="text-sm text-muted-foreground">{labels.unavailable}</p>}
          {stale && (
            <div role="status" className="space-y-1 text-sm text-amber-800 dark:text-amber-200">
              <p className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0" />{staleFromRequest ? labels.dirty : labels.stale}</p>
              {staleFromRequest && data?.stale && <p className="ps-6">{labels.stale}</p>}
            </div>
          )}
          {blockedByOwner && (
            <p role="alert" className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
              {labels.owner}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={openDialog} data-testid="button-open-build-starter">
              {isPending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <BookOpenCheck className="me-2 h-4 w-4" />}
              {labels.open}
            </Button>
            {output && !open && (
              <>
                <Button variant="outline" onClick={() => void copy()} data-testid="button-copy-build-starter">
                  <Copy className="me-2 h-4 w-4" />{labels.copy}
                </Button>
                <Button variant="outline" onClick={download} data-testid="button-download-build-starter">
                  <Download className="me-2 h-4 w-4" />{labels.download}
                </Button>
              </>
            )}
          </div>
          {(error || preparationError) && <p role="alert" className="text-sm text-destructive">{error || preparationError}</p>}
          {!output && <div className="flex flex-wrap items-start gap-x-2 gap-y-1 border-t pt-3 text-xs leading-5 text-muted-foreground">
            <span>{isPending ? labels.resume : labels.estimate}</span>
          </div>}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          dir={direction}
          className="!max-w-5xl w-[calc(100vw-1rem)] max-h-[90dvh] flex flex-col gap-0 overflow-hidden border-border/80 bg-background p-0 shadow-2xl"
          data-testid="build-starter-dialog"
        >
          <DialogHeader className="shrink-0 border-b border-border/70 px-5 py-5 pe-12 text-start sm:px-8 sm:py-6 sm:pe-14">
            <DialogTitle className="text-xl sm:text-2xl">{labels.title}</DialogTitle>
            <DialogDescription className="max-w-3xl leading-6">{labels.dialogDescription}</DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-8 sm:py-7">
            {statusError && (
              <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                <span>{labels.statusError} {apiErrorMessage(statusQueryError)}</span>
                {open && <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching} data-testid="button-retry-starter-status">
                  {labels.retry}
                </Button>}
              </div>
            )}
            {data && !data.guideAvailable && <p role="status" className="mb-5 rounded-lg border p-4 text-sm text-muted-foreground">{labels.unavailable}</p>}
            {blockedByOwner && <p role="alert" className="mb-5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">{labels.owner}</p>}
            {stale && (
              <div role="status" className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
                <p className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0" />{staleFromRequest ? labels.dirty : labels.stale}</p>
                {staleFromRequest && data?.stale && <p className="mt-1 ps-6">{labels.stale}</p>}
              </div>
            )}
            {isPending && (
              <div role="status" aria-live="polite" data-testid="starter-generation-status" className="mb-6 flex gap-3 rounded-xl border border-primary/20 bg-primary/[0.045] p-4 sm:p-5">
                <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-primary" />
                <div className="space-y-1">
                  <p className="font-medium">{labels.pending}</p>
                  <p className="text-sm leading-6 text-muted-foreground">{labels.resume}</p>
                </div>
              </div>
            )}
            {output && (error || preparationError) && (
              <p role="alert" className="mb-5 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                {error || preparationError}
              </p>
            )}
            {!isPending && !output && !statusError && data?.guideAvailable !== false && (
              <div className="rounded-xl border border-dashed border-border p-6 text-center sm:p-10">
                {error || preparationError
                  ? <p role="alert" className="text-sm text-destructive">{error || preparationError}</p>
                  : <p className="text-sm leading-6 text-muted-foreground">{labels.estimate}</p>}
                <Button
                  onClick={generateStarter}
                  disabled={isPending || blockedByOwner}
                  className="mt-4"
                  data-testid="button-generate-build-starter"
                >
                  {error || preparationError ? <RotateCw className="me-2 h-4 w-4" /> : <BookOpenCheck className="me-2 h-4 w-4" />}
                  {error || preparationError ? labels.retry : route === "do_not_automate" ? labels.stopBuild : labels.build}
                </Button>
              </div>
            )}
            {output && plan && (
              <div className="space-y-6">
                <p role="status" className="sr-only">{labels.ready}</p>
                <StarterDocument output={output} guideVersion={plan.guideVersion} labels={labels} />
                <p className="border-t pt-4 text-xs leading-5 text-muted-foreground">{labels.warning}</p>
              </div>
            )}
          </div>

          {output && (
            <div className="shrink-0 border-t border-border/70 bg-background/95 px-5 py-3 sm:px-8">
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={() => void copy()} data-testid="button-copy-build-starter">
                  <Copy className="me-2 h-4 w-4" />{labels.copy}
                </Button>
                <Button variant="outline" onClick={download} data-testid="button-download-build-starter">
                  <Download className="me-2 h-4 w-4" />{labels.download}
                </Button>
                <Button
                  onClick={generateStarter}
                  disabled={isPending || data?.guideAvailable === false || blockedByOwner}
                  data-testid="button-generate-build-starter"
                >
                  {isPending ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <RotateCw className="me-2 h-4 w-4" />}
                  {labels.updated}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
