import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BookOpenCheck, Copy, Download, Hammer, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useRouterTranslation } from "@/lib/interactives/use-router-translation";
import { apiErrorMessage } from "@/lib/interactives/errors";
import type { Route } from "@shared/interactives/automation-router/content";
import type { StarterOutput } from "@shared/interactives/automation-router/starter";

type Envelope = { plan: { id: string; content: StarterOutput; guideVersion: string; createdAt: string; locale: string } | null; stale: boolean; guideAvailable: boolean };
const localeText: Record<string, {
  cta: string; title: string; build: string; stopCta: string; stopBuild: string; stale: string; dirty: string;
  unavailable: string; statusError: string; retry: string; warning: string; copy: string; copied: string; download: string;
  saved: string; signIn: string; owner: string; before: string; experiment: string; success: string; watch: string;
  climb: string; stepDown: string; governance: string; flags: string; gut: string; sources: string; guide: string;
}> = {
  en: { cta: "Would you like to know how to start building it?", title: "Build starter", build: "Get started building", stopCta: "Would you like a safer alternative?", stopBuild: "Explore the safer alternative", stale: "This starter uses an older guide version or request revision. Review it or generate an updated one.", dirty: "Your request has unsaved changes. This saved starter reflects the earlier version.", unavailable: "Grounding is not available right now. Your public route result remains valid; try again later.", statusError: "We couldn't check guide availability.", retry: "Retry", warning: "Safety note: this is a practical starting point, not approval to automate a consequential decision. Keep a named human owner and test with limited scope.", copy: "Copy starter", copied: "Starter copied", download: "Download text", saved: "Starter saved", signIn: "Save your request and create a free account or sign in to generate a private starter.", owner: "Agent routes require a named accountable owner before a build starter can be generated. Add an owner in Governance checks, then try again.", before: "Before you start", experiment: "First experiment", success: "Success looks like", watch: "Watch for", climb: "Climb if", stepDown: "Step down if", governance: "Governance notes", flags: "Flags to resolve", gut: "Gut check", sources: "Sources", guide: "Guide" },
  es: { cta: "¿Te gustaría saber cómo empezar a construirlo?", title: "Guía para empezar", build: "Empezar a construir", stopCta: "¿Quieres una alternativa más segura?", stopBuild: "Ver una alternativa más segura", stale: "Esta guía o solicitud usa una versión anterior. Revísala o genera una actualizada.", dirty: "La solicitud tiene cambios sin guardar. Esta guía refleja la versión anterior.", unavailable: "La guía no está disponible ahora. El resultado público sigue siendo válido; inténtalo más tarde.", statusError: "No pudimos comprobar la disponibilidad de la guía.", retry: "Reintentar", warning: "Seguridad: este es un punto de partida, no una aprobación para automatizar decisiones importantes. Mantén una persona responsable y prueba con alcance limitado.", copy: "Copiar guía", copied: "Guía copiada", download: "Descargar texto", saved: "Guía guardada", signIn: "Guarda la solicitud y crea una cuenta gratuita o inicia sesión para generar una guía privada.", owner: "Las rutas de agente requieren una persona responsable identificada. Añádela en las comprobaciones de gobernanza antes de generar la guía.", before: "Antes de empezar", experiment: "Primer experimento", success: "Señal de éxito", watch: "Qué observar", climb: "Subir de nivel si", stepDown: "Bajar de nivel si", governance: "Notas de gobernanza", flags: "Puntos por resolver", gut: "Comprobación intuitiva", sources: "Fuentes", guide: "Guía" },
  fr: { cta: "Souhaitez-vous savoir comment commencer à le construire ?", title: "Démarrer la construction", build: "Commencer à construire", stopCta: "Souhaitez-vous une alternative plus sûre ?", stopBuild: "Voir l’alternative plus sûre", stale: "Cette proposition utilise une ancienne version du guide ou de la demande. Vérifiez-la ou actualisez-la.", dirty: "Votre demande comporte des modifications non enregistrées. Cette proposition reflète la version précédente.", unavailable: "Le guide est indisponible. Votre résultat public reste valable ; réessayez plus tard.", statusError: "Impossible de vérifier la disponibilité du guide.", retry: "Réessayer", warning: "Sécurité : ceci est un point de départ, pas une autorisation d’automatiser une décision importante. Gardez un responsable humain et testez à petite échelle.", copy: "Copier", copied: "Proposition copiée", download: "Télécharger le texte", saved: "Proposition enregistrée", signIn: "Enregistrez la demande puis créez un compte gratuit ou connectez-vous pour générer une proposition privée.", owner: "Les parcours Agent nécessitent un responsable identifié. Ajoutez-le dans les contrôles de gouvernance avant de générer la proposition.", before: "Avant de commencer", experiment: "Premier test", success: "Critère de réussite", watch: "À surveiller", climb: "Monter d’un niveau si", stepDown: "Redescendre si", governance: "Notes de gouvernance", flags: "Points à résoudre", gut: "Vérification intuitive", sources: "Sources", guide: "Guide" },
  de: { cta: "Möchten Sie wissen, wie Sie mit dem Aufbau beginnen können?", title: "Build-Starter", build: "Mit dem Aufbau beginnen", stopCta: "Möchten Sie eine sicherere Alternative?", stopBuild: "Sicherere Alternative ansehen", stale: "Dieser Starter basiert auf einer älteren Guide- oder Anfrageversion. Bitte prüfen oder aktualisieren.", dirty: "Ihre Anfrage enthält ungespeicherte Änderungen. Dieser Starter basiert auf der vorherigen Version.", unavailable: "Die Grundlage ist derzeit nicht verfügbar. Das öffentliche Routing-Ergebnis bleibt gültig; versuchen Sie es später erneut.", statusError: "Die Verfügbarkeit des Guides konnte nicht geprüft werden.", retry: "Erneut versuchen", warning: "Sicherheit: Dies ist ein praktischer Startpunkt, keine Freigabe zur Automatisierung folgenreicher Entscheidungen. Eine verantwortliche Person muss beteiligt bleiben; testen Sie begrenzt.", copy: "Starter kopieren", copied: "Starter kopiert", download: "Text herunterladen", saved: "Starter gespeichert", signIn: "Speichern Sie die Anfrage und erstellen Sie ein kostenloses Konto oder melden Sie sich an, um einen privaten Starter zu erstellen.", owner: "Agent-Routen benötigen eine benannte verantwortliche Person. Ergänzen Sie diese in den Governance-Prüfungen, bevor Sie einen Starter erzeugen.", before: "Vor dem Start", experiment: "Erstes Experiment", success: "Erfolg bedeutet", watch: "Achten Sie auf", climb: "Höherstufen, wenn", stepDown: "Zurückstufen, wenn", governance: "Governance-Hinweise", flags: "Offene Punkte", gut: "Plausibilitätsprüfung", sources: "Quellen", guide: "Guide" },
  ar: { cta: "هل ترغب في معرفة كيفية البدء ببنائه؟", title: "دليل البدء", build: "ابدأ البناء", stopCta: "هل ترغب في بديل أكثر أمانًا؟", stopBuild: "استكشف البديل الأكثر أمانًا", stale: "يستخدم هذا الدليل إصدارًا أقدم من الدليل أو الطلب. راجعه أو أنشئ إصدارًا محدّثًا.", dirty: "لديك تغييرات غير محفوظة في الطلب. يعكس هذا الدليل الإصدار السابق.", unavailable: "الدليل غير متاح الآن. تظل نتيجة التوجيه العامة صالحة؛ حاول لاحقًا.", statusError: "تعذر التحقق من توفر الدليل.", retry: "إعادة المحاولة", warning: "تنبيه السلامة: هذه نقطة بداية عملية وليست موافقة على أتمتة قرار مؤثر. أبقِ مسؤولًا بشريًا واختبر ضمن نطاق محدود.", copy: "نسخ الدليل", copied: "تم نسخ الدليل", download: "تنزيل النص", saved: "تم حفظ الدليل", signIn: "احفظ الطلب وأنشئ حسابًا مجانيًا أو سجّل الدخول لإنشاء دليل خاص.", owner: "تتطلب مسارات الوكيل مسؤولًا محددًا. أضف المسؤول في فحوصات الحوكمة قبل إنشاء الدليل.", before: "قبل البدء", experiment: "التجربة الأولى", success: "علامة النجاح", watch: "راقب", climb: "صعّد إذا", stepDown: "خفّض إذا", governance: "ملاحظات الحوكمة", flags: "نقاط يجب حلها", gut: "مراجعة الحدس", sources: "المصادر", guide: "الدليل" },
};
const arr = (v: string[] | undefined) => (v ?? []).map((x) => `• ${x}`).join("\n");
function asText(output: StarterOutput, guideVersion: string, labels: typeof localeText.en) {
  return [`# ${output.headline}`, `${labels.guide}: ${guideVersion}`, "", output.why, "", `## ${output.where_to_build}`, `## ${labels.before}\n${arr(output.before_you_start)}`, `## ${output.starter.title}\n${output.starter.text}`, `## ${labels.experiment}\n${output.first_experiment.do}\n${labels.success}: ${output.first_experiment.success_looks_like}`, `## ${labels.watch}\n${labels.climb}: ${output.watch_for.climb_if}\n${labels.stepDown}: ${output.watch_for.step_down_if}`, `## ${labels.governance}\n${arr(output.governance_notes)}`, `## ${labels.flags}\n${arr(output.flags)}`, `## ${labels.gut}\n${output.gut_check}`, `## ${labels.sources}\n${arr(output.sources)}`].join("\n");
}
export function BuildStarter({ itemId, route, dirty, ownerConfirmed, signedIn, onPrepare }: { itemId: string | null; route: Route; dirty: boolean; ownerConfirmed: boolean; signedIn: boolean; onPrepare: () => Promise<string | null> }) {
  const { i18n } = useRouterTranslation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const lang = i18n.resolvedLanguage?.split("-")[0] ?? "en";
  const words = localeText[lang] ?? localeText.en;
  const [error, setError] = useState("");
  const locale = ["en", "es", "fr", "de", "ar"].includes(lang) ? lang : "en";
  const { data, isError: statusError, error: statusQueryError, refetch, isFetching } = useQuery<Envelope>({
    queryKey: ["/api/interactives/automation-router/items", itemId, "starter", locale],
    queryFn: async () => {
      const response = await fetch(`/api/interactives/automation-router/items/${encodeURIComponent(itemId!)}/starter?locale=${locale}`, { credentials: "include" });
      if (!response.ok) throw new Error("Starter status unavailable.");
      return response.json();
    },
      enabled: !!itemId && signedIn,
  });
  const generate = useMutation({
    mutationFn: async () => {
      const id = await onPrepare();
      if (!id) throw new Error("Save this request before generating a starter.");
      const result: Envelope = await apiRequest(`/api/interactives/automation-router/items/${encodeURIComponent(id)}/starter`, "POST", { locale });
      return { result, itemId: id };
    },
    onSuccess: ({ result, itemId }) => {
      setError("");
      queryClient.setQueryData(["/api/interactives/automation-router/items", itemId, "starter", locale], result);
      if (result.plan) toast({ title: words.saved });
    },
    onError: (err) => setError(apiErrorMessage(err, "Could not create a starter. Try again.")),
  });
  const plan = data?.plan;
  const output = plan?.content;
  const localStale = !!plan && dirty;
  const staleNow = !!plan && (data.stale || localStale);
  const text = output ? asText(output, plan.guideVersion, words) : "";
  const copy = async () => { await navigator.clipboard.writeText(text); toast({ title: words.copied }); };
  const download = () => { const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = `orion-build-starter-${locale}.md`; a.click(); URL.revokeObjectURL(url); };
  return <Card className="border-primary/25 bg-primary/[0.035]">
    <CardContent className="space-y-4 p-5" dir={lang === "ar" ? "rtl" : undefined}>
      <div className="flex items-start gap-3"><Hammer className="mt-1 h-5 w-5 shrink-0 text-primary" /><div><p className="text-xs font-semibold uppercase tracking-wide text-primary">{route === "do_not_automate" ? words.stopCta : words.cta}</p><h3 className="mt-1 text-lg font-semibold">{words.title}</h3></div></div>
      {!signedIn && <p className="text-sm text-muted-foreground">{words.signIn}</p>}
      {statusError && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive"><span>{words.statusError} {apiErrorMessage(statusQueryError)}</span><Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching} data-testid="button-retry-starter-status">{words.retry}</Button></div>}
      {data && !data.guideAvailable && <p role="status" className="text-sm text-muted-foreground">{words.unavailable}</p>}
      {staleNow && <div role="status" className="space-y-1 text-sm text-amber-800 dark:text-amber-200"><p className="flex gap-2"><AlertTriangle className="h-4 w-4 shrink-0" />{localStale ? words.dirty : words.stale}</p>{localStale && data?.stale && <p className="ps-6">{words.stale}</p>}</div>}
      {route === "agent" && !ownerConfirmed && <p role="alert" className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">{words.owner}</p>}
      <div className="flex flex-wrap gap-2"><Button onClick={() => generate.mutate()} disabled={generate.isPending || (data?.guideAvailable === false) || (route === "agent" && !ownerConfirmed)} data-testid="button-generate-build-starter"><BookOpenCheck className="me-2 h-4 w-4" />{generate.isPending ? <><Loader2 className="me-2 h-4 w-4 animate-spin" />{words.build}</> : route === "do_not_automate" ? words.stopBuild : words.build}</Button>
      {output && <><Button variant="outline" onClick={() => void copy()} data-testid="button-copy-build-starter"><Copy className="me-2 h-4 w-4" />{words.copy}</Button><Button variant="outline" onClick={download} data-testid="button-download-build-starter"><Download className="me-2 h-4 w-4" />{words.download}</Button></>}</div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {output && plan && <div className="space-y-4 border-t pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="text-xl font-semibold">{output.headline}</h4><span className="text-xs text-muted-foreground">{words.guide} {plan.guideVersion}</span></div>
        <p className="text-sm leading-6">{output.why}</p>
        <section><h5 className="font-semibold">{output.where_to_build}</h5><p className="text-sm leading-6">{output.starter.title} · {output.starter.type}</p><pre className="mt-2 whitespace-pre-wrap rounded-md bg-muted/70 p-4 font-sans text-sm leading-6">{output.starter.text}</pre></section>
        <section><h5 className="font-semibold">{words.before}</h5><ul className="list-inside list-disc text-sm">{output.before_you_start.map((x, i) => <li key={i}>{x}</li>)}</ul></section>
        <section className="rounded-md border p-4"><h5 className="font-semibold">{words.experiment}</h5><p className="text-sm">{output.first_experiment.do}</p><p className="text-sm text-muted-foreground">{words.success}: {output.first_experiment.success_looks_like}</p></section>
        <section><h5 className="font-semibold">{words.watch}</h5><p className="text-sm"><strong>{words.climb}:</strong> {output.watch_for.climb_if}</p><p className="text-sm"><strong>{words.stepDown}:</strong> {output.watch_for.step_down_if}</p></section>
        {!!output.governance_notes.length && <section><h5 className="font-semibold">{words.governance}</h5><ul className="list-inside list-disc text-sm">{output.governance_notes.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
        {!!output.flags.length && <section><h5 className="font-semibold">{words.flags}</h5><ul className="list-inside list-disc text-sm">{output.flags.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
        <section><h5 className="font-semibold">{words.gut}</h5><p className="text-sm">{output.gut_check}</p></section>
        {!!output.sources.length && <section><h5 className="font-semibold">{words.sources}</h5><ul className="list-inside list-disc break-words text-sm">{output.sources.map((x, i) => <li key={i}>{x}</li>)}</ul></section>}
      </div>}
      <p className="border-t pt-3 text-xs leading-5 text-muted-foreground">{words.warning}</p>
      <span className="sr-only">{route}</span>
    </CardContent>
  </Card>;
}
