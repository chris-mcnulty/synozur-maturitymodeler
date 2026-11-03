import { useState } from "react";
import { Link } from "wouter";
import { useTranslation } from "react-i18next";
import { HardDrive, Loader2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiErrorMessage } from "@/lib/interactives/errors";
import type { InteractiveItemsStore } from "@/hooks/use-interactive-items";

/**
 * Signed out: explains that work stays in this browser and offers sign-in.
 * Signed in with leftover browser items: offers to move them into the account.
 */
export function LocalWorkBanner({
  store,
  returnPath,
  noun,
}: {
  store: InteractiveItemsStore<unknown>;
  returnPath: string;
  noun: string;
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  if (store.isLoading) return null;

  if (store.mode === "local") {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/50 px-4 py-3 text-sm" role="note" data-testid="banner-local-work">
        <HardDrive className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <span>{t("interactives.savedLocally")}</span>
        <Link
          href={`/auth?redirect=${encodeURIComponent(returnPath)}`}
          className="font-medium text-primary underline-offset-4 hover:underline"
          data-testid="link-sign-in-to-save"
        >
          {t("interactives.signInToSave")}
        </Link>
      </div>
    );
  }

  const pending = store.pendingLocalItems.length;
  if (pending === 0) return null;

  const move = async () => {
    setBusy(true);
    try {
      const moved = await store.migrateLocal();
      toast({ title: `Saved ${moved} ${moved === 1 ? noun : `${noun}s`} to your account` });
    } catch (err) {
      toast({ title: "Could not save to your account", description: apiErrorMessage(err), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-primary/40 bg-primary/5 px-4 py-3 text-sm" role="status" data-testid="banner-pending-local">
      <UploadCloud className="h-4 w-4 text-primary" aria-hidden="true" />
      <span className="flex-1">{t("interactives.pendingLocal", { count: pending })}</span>
      <Button size="sm" onClick={move} disabled={busy} data-testid="button-move-local">
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
        {t("interactives.moveToAccount")}
      </Button>
      <Button size="sm" variant="ghost" onClick={store.discardLocal} disabled={busy} data-testid="button-discard-local">
        {t("interactives.discardLocal")}
      </Button>
    </div>
  );
}
