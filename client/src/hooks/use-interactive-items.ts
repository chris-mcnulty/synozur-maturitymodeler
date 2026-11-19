// One store for an interactive's saved items. Signed-in users read and write
// their private items through the API; signed-out users keep items in this
// browser (localStorage) with the same derivation the server applies, and can
// move them into their account after signing in.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { getClientInteractive } from "@/lib/interactives/registry";
import { toIsoDate } from "@shared/interactives/automation-router/routing";

export interface InteractiveItemRecord<P = unknown> {
  id: string;
  title: string;
  description: string;
  payload: P;
  resultLabel: string | null;
  revisitDate: string | null;
  demoSet: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ItemInput {
  title: string;
  description?: string;
  payload: unknown;
  demoSet?: string | null;
}

export interface ItemPatch {
  title?: string;
  description?: string;
  payload?: unknown;
}

const BULK_CHUNK = 200;
const LOCAL_EVENT = "orion:interactive-local-items";

function localKey(slug: string) {
  return `orion:interactive:${slug}:items`;
}

function readLocal<P>(slug: string): InteractiveItemRecord<P>[] {
  try {
    const raw = localStorage.getItem(localKey(slug));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal<P>(slug: string, items: InteractiveItemRecord<P>[]) {
  if (items.length === 0) localStorage.removeItem(localKey(slug));
  else localStorage.setItem(localKey(slug), JSON.stringify(items));
  window.dispatchEvent(new CustomEvent(LOCAL_EVENT, { detail: slug }));
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function useLocalItems<P>(slug: string) {
  const [items, setItems] = useState<InteractiveItemRecord<P>[]>(() => readLocal<P>(slug));
  useEffect(() => {
    const refresh = () => setItems(readLocal<P>(slug));
    const onStorage = (e: StorageEvent) => {
      if (e.key === localKey(slug)) refresh();
    };
    const onLocal = (e: Event) => {
      if ((e as CustomEvent).detail === slug) refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(LOCAL_EVENT, onLocal);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(LOCAL_EVENT, onLocal);
    };
  }, [slug]);
  return items;
}

export function useInteractiveItems<P = unknown>(slug: string) {
  const interactive = getClientInteractive(slug);
  const { user, isLoading: authLoading } = useAuth();
  const signedIn = !!user;
  const queryKey = useMemo(() => ["/api/interactives", slug, "items"], [slug]);

  const serverQuery = useQuery<InteractiveItemRecord<P>[]>({
    queryKey,
    enabled: signedIn,
  });
  const localItems = useLocalItems<P>(slug);

  const today = () => toIsoDate(new Date());

  const deriveLocal = useCallback(
    (input: ItemInput, previous?: InteractiveItemRecord<P>): InteractiveItemRecord<P> => {
      const derived = interactive.derive(input.payload, { today: today(), previous: previous?.payload });
      const now = new Date().toISOString();
      return {
        id: previous?.id ?? newId(),
        title: input.title.trim(),
        description: (input.description ?? "").trim(),
        payload: derived.payload as P,
        resultLabel: derived.resultLabel,
        revisitDate: derived.revisitDate,
        demoSet: previous?.demoSet ?? input.demoSet ?? null,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
      };
    },
    [interactive],
  );

  const setServerItems = useCallback(
    (fn: (items: InteractiveItemRecord<P>[]) => InteractiveItemRecord<P>[]) => {
      queryClient.setQueryData<InteractiveItemRecord<P>[]>(queryKey, (prev) => fn(prev ?? []));
    },
    [queryKey],
  );

  const base = `/api/interactives/${slug}`;

  const create = useCallback(
    async (input: ItemInput): Promise<InteractiveItemRecord<P>> => {
      if (!signedIn) {
        const item = deriveLocal(input);
        writeLocal(slug, [...readLocal<P>(slug), item]);
        return item;
      }
      const item: InteractiveItemRecord<P> = await apiRequest(`${base}/items`, "POST", input);
      setServerItems((items) => [...items, item]);
      return item;
    },
    [signedIn, deriveLocal, slug, base, setServerItems],
  );

  const bulkCreate = useCallback(
    async (inputs: ItemInput[]): Promise<InteractiveItemRecord<P>[]> => {
      if (inputs.length === 0) return [];
      if (!signedIn) {
        const created = inputs.map((i) => deriveLocal(i));
        writeLocal(slug, [...readLocal<P>(slug), ...created]);
        return created;
      }
      const created: InteractiveItemRecord<P>[] = [];
      for (let i = 0; i < inputs.length; i += BULK_CHUNK) {
        const chunk: InteractiveItemRecord<P>[] = await apiRequest(`${base}/items/bulk`, "POST", {
          items: inputs.slice(i, i + BULK_CHUNK),
        });
        created.push(...chunk);
      }
      setServerItems((items) => [...items, ...created]);
      return created;
    },
    [signedIn, deriveLocal, slug, base, setServerItems],
  );

  const update = useCallback(
    async (id: string, patch: ItemPatch): Promise<InteractiveItemRecord<P>> => {
      if (!signedIn) {
        const items = readLocal<P>(slug);
        const current = items.find((i) => i.id === id);
        if (!current) throw new Error("This request no longer exists.");
        const next = deriveLocal(
          {
            title: patch.title ?? current.title,
            description: patch.description ?? current.description,
            payload: patch.payload ?? current.payload,
          },
          current,
        );
        writeLocal(slug, items.map((i) => (i.id === id ? next : i)));
        return next;
      }
      const snapshot = queryClient.getQueryData<InteractiveItemRecord<P>[]>(queryKey) ?? [];
      const current = snapshot.find((i) => i.id === id);
      if (current) {
        // Optimistic: apply the same derivation locally so inline edits feel instant.
        try {
          const optimistic = deriveLocal(
            {
              title: patch.title ?? current.title,
              description: patch.description ?? current.description,
              payload: patch.payload ?? current.payload,
            },
            current,
          );
          setServerItems((items) => items.map((i) => (i.id === id ? optimistic : i)));
        } catch {
          // Invalid locally; let the server respond with the error.
        }
      }
      try {
        const saved: InteractiveItemRecord<P> = await apiRequest(`${base}/items/${id}`, "PATCH", patch);
        setServerItems((items) => items.map((i) => (i.id === id ? saved : i)));
        // A saved edit changes the starter's input identity even after the
        // editor clears its local dirty flag.
        await queryClient.invalidateQueries({ queryKey: [`${base}/items`, id, "starter"] });
        return saved;
      } catch (err) {
        queryClient.setQueryData(queryKey, snapshot);
        throw err;
      }
    },
    [signedIn, deriveLocal, slug, base, queryKey, setServerItems],
  );

  const remove = useCallback(
    async (id: string) => {
      if (!signedIn) {
        writeLocal(slug, readLocal<P>(slug).filter((i) => i.id !== id));
        return;
      }
      await apiRequest(`${base}/items/${id}`, "DELETE");
      setServerItems((items) => items.filter((i) => i.id !== id));
    },
    [signedIn, slug, base, setServerItems],
  );

  const clear = useCallback(async (ids: string[]) => {
    const confirmed = new Set(ids);
    if (!signedIn) {
      const current = readLocal<P>(slug);
      const kept = current.filter(item => !confirmed.has(item.id));
      writeLocal(slug, kept);
      return current.length - kept.length;
    }
    const result: { removed: number } = await apiRequest(`${base}/items`, "DELETE", { confirm: true, ids });
    setServerItems(items => items.filter(item => !confirmed.has(item.id)));
    await queryClient.invalidateQueries({ queryKey });
    return result.removed;
  }, [signedIn, slug, base, setServerItems, queryKey]);

  const loadDemoSet = useCallback(
    async (demoSet: string) => {
      const def = interactive.demoSets[demoSet];
      if (!def) throw new Error("Unknown sample set");
      if (!signedIn) {
        const kept = readLocal<P>(slug).filter((i) => i.demoSet !== demoSet);
        const seeded = def.items().map((s, idx) => {
          const item = deriveLocal({ ...s, demoSet });
          // Keep seed order stable.
          return { ...item, createdAt: new Date(Date.now() + idx).toISOString() };
        });
        writeLocal(slug, [...kept, ...seeded]);
        return seeded;
      }
      const seeded: InteractiveItemRecord<P>[] = await apiRequest(`${base}/demo-sets/${demoSet}`, "POST");
      setServerItems((items) => [...items.filter((i) => i.demoSet !== demoSet), ...seeded]);
      return seeded;
    },
    [interactive, signedIn, slug, deriveLocal, base, setServerItems],
  );

  const removeDemoSet = useCallback(
    async (demoSet: string) => {
      if (!signedIn) {
        writeLocal(slug, readLocal<P>(slug).filter((i) => i.demoSet !== demoSet));
        return;
      }
      await apiRequest(`${base}/demo-sets/${demoSet}`, "DELETE");
      setServerItems((items) => items.filter((i) => i.demoSet !== demoSet));
    },
    [signedIn, slug, base, setServerItems],
  );

  /** Signed in with items still in this browser: move them into the account. */
  const migrateLocal = useCallback(async () => {
    const allLocal = readLocal<P>(slug);
    let protectedLocalId: string | undefined;
    try {
      const intent = JSON.parse(sessionStorage.getItem("orion:automation-router:pending-starter") ?? "null");
      protectedLocalId = typeof intent?.localId === "string" ? intent.localId : undefined;
    } catch {
      protectedLocalId = undefined;
    }
    const pending = allLocal.filter((item) => item.id !== protectedLocalId);
    if (!signedIn || pending.length === 0) return 0;
    await bulkCreate(
      pending.map((i) => ({ title: i.title, description: i.description, payload: i.payload, demoSet: i.demoSet })),
    );
    const migratedIds = new Set(pending.map((item) => item.id));
    writeLocal(slug, readLocal<P>(slug).filter((item) => !migratedIds.has(item.id)));
    return pending.length;
  }, [signedIn, slug, bulkCreate]);

  const discardLocal = useCallback(() => writeLocal(slug, []), [slug]);
  const removeLocalItem = useCallback((id: string) => {
    writeLocal(slug, readLocal<P>(slug).filter((item) => item.id !== id));
  }, [slug]);

  const items = signedIn ? serverQuery.data ?? [] : localItems;

  return {
    interactive,
    mode: signedIn ? ("account" as const) : ("local" as const),
    items,
    isLoading: authLoading || (signedIn && serverQuery.isLoading),
    error: signedIn ? (serverQuery.error as Error | null) : null,
    /** Items still kept in this browser while signed in (pending a move to the account). */
    pendingLocalItems: signedIn ? localItems : [],
    create,
    bulkCreate,
    update,
    remove,
    clear,
    loadDemoSet,
    removeDemoSet,
    migrateLocal,
    discardLocal,
    removeLocalItem,
  };
}

export type InteractiveItemsStore<P> = ReturnType<typeof useInteractiveItems<P>>;
