import { useRef, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { apiErrorMessage } from "@/lib/interactives/errors";
import type { StarterOutput } from "@shared/interactives/automation-router/starter";

export type Envelope = {
  plan: { id: string; content: StarterOutput; guideVersion: string; createdAt: string; locale: string } | null;
  stale: boolean;
  guideAvailable: boolean;
};

export const starterStatusKey = (itemId: string | null, locale: string) =>
  ["/api/interactives/automation-router/items", itemId, "starter", locale] as const;
export const starterGenerationKey = (itemId: string | null, locale: string) =>
  ["router-starter-generation", itemId, locale] as const;
export const starterDialogKey = (itemId: string | null, locale: string) =>
  ["router-starter-dialog", itemId, locale] as const;

export function transferStarterDialog(queryClient: QueryClient, fromId: string | null, toId: string, locale: string) {
  if (fromId === toId) return;
  const wasOpen = queryClient.getQueryData<boolean>(starterDialogKey(fromId, locale)) ?? false;
  queryClient.setQueryData(starterDialogKey(toId, locale), wasOpen);
  queryClient.setQueryData(starterDialogKey(fromId, locale), false);
}

export function requestRouterStarter(queryClient: QueryClient, itemId: string, locale: string, onSaved?: () => void) {
  return queryClient.fetchQuery({
    queryKey: starterGenerationKey(itemId, locale),
    // Do not consume an AbortSignal: closing the dialog/editor must not cancel
    // generation. fetchQuery shares the same in-flight request across observers.
    queryFn: async () => {
      const result: Envelope = await apiRequest(
        `/api/interactives/automation-router/items/${encodeURIComponent(itemId)}/starter`,
        "POST", { locale },
      );
      await queryClient.cancelQueries({ queryKey: starterStatusKey(itemId, locale), exact: true });
      queryClient.setQueryData(starterStatusKey(itemId, locale), result);
      if (result.plan) onSaved?.();
      return result;
    },
    staleTime: 0,
    retry: false,
    gcTime: 15 * 60 * 1000,
  });
}

export function useRouterStarter({ itemId, locale, signedIn, onPrepare, savedMessage }: {
  itemId: string | null;
  locale: string;
  signedIn: boolean;
  onPrepare: () => Promise<string | null>;
  savedMessage: string;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const preparing = useRef(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const [prepareError, setPrepareError] = useState("");
  const status = useQuery<Envelope>({
    queryKey: starterStatusKey(itemId, locale),
    queryFn: async () => {
      const response = await fetch(`/api/interactives/automation-router/items/${encodeURIComponent(itemId!)}/starter?locale=${locale}`, { credentials: "include" });
      if (!response.ok) throw new Error("Starter status unavailable.");
      return response.json();
    },
    enabled: !!itemId && signedIn,
  });
  // This observer never starts a POST. It tracks a shared in-flight operation,
  // even after the editor remounts when a new request receives its saved ID.
  const generation = useQuery<Envelope>({
    queryKey: starterGenerationKey(itemId, locale),
    enabled: false,
    retry: false,
    gcTime: 15 * 60 * 1000,
  });
  const dialog = useQuery<boolean>({
    queryKey: starterDialogKey(itemId, locale),
    enabled: false,
    initialData: false,
    gcTime: 15 * 60 * 1000,
  });

  const generate = async () => {
    if (preparing.current || generation.fetchStatus === "fetching") return;
    preparing.current = true;
    setIsPreparing(true);
    setPrepareError("");
    try {
      const id = await onPrepare();
      // Anonymous preparation redirects to sign-in. A failed save already
      // explains its validation error; never start generation without an ID.
      if (!id || !signedIn) return;
      // Saving a new request remounts its editor. Transfer the user's current
      // open/closed choice to that saved ID rather than unexpectedly closing it.
      transferStarterDialog(queryClient, itemId, id, locale);
      await requestRouterStarter(queryClient, id, locale, () => toast({ title: savedMessage }));
    } catch (error) {
      setPrepareError(apiErrorMessage(error, "Could not create a starter. Try again."));
    } finally {
      preparing.current = false;
      setIsPreparing(false);
    }
  };

  return {
    data: status.data,
    statusError: status.isError,
    statusQueryError: status.error,
    refetch: status.refetch,
    isFetching: status.isFetching,
    generate,
    dialogOpen: dialog.data,
    setDialogOpen: (open: boolean) => { queryClient.setQueryData(starterDialogKey(itemId, locale), open); },
    isPending: isPreparing || generation.fetchStatus === "fetching",
    error: prepareError || (generation.isError ? apiErrorMessage(generation.error, "Could not create a starter. Try again.") : ""),
  };
}
