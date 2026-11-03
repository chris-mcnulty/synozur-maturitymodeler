// Pure routing engine for the Automation Router interactive.
//
// Rule order (see the module spec):
//   1. Consequential-decision STOP  -> "Do not automate the decision"
//   2. Base route = the HIGHEST signal score (never the average)
//   3. Reuse-only exception          -> Skill
//   4. Decisive-unsure step-down     -> one rung lower + revisit date
//   5. Missing-owner warning on Agent (flag only; route stays Agent)
//
// No I/O, no clock reads: callers pass `today` so results are deterministic.

import {
  SIGNAL_KEYS,
  SIGNALS,
  RUNGS,
  RUNG_DEFS,
  HUMAN_IN_THE_LOOP_ALTERNATIVE,
  OWNER_WARNING,
  REVISIT_DAYS,
  routeLabel,
  rungForScore,
  type Rung,
  type Route,
  type Score,
  type SignalKey,
} from "./content";
import { ROUTER_MESSAGES, type RouterTranslate } from "./messages";

// No i18next dependency in shared/server code. Clients supply their active translator.
const english: RouterTranslate = (key, values = {}) => {
  const path = key.replace("interactives.", "");
  let template: string;
  if (path.startsWith("rationale.")) {
    const name = path.slice(10);
    template = ROUTER_MESSAGES[(name === "unsure" ? `unsure_${values.count === 1 ? "one" : "other"}` : name) as keyof typeof ROUTER_MESSAGES];
  } else if (path.startsWith("content.signals.")) {
    const [, , signal, field, score] = path.split(".");
    const def = SIGNALS[signal as SignalKey];
    template = field === "anchors" ? def.anchors[Number(score) as Score] : def[field as "label" | "question"];
  } else if (path.startsWith("content.rungs.")) {
    const [, , rung, field] = path.split(".");
    template = RUNG_DEFS[rung as Rung][field as "label" | "description"];
  } else {
    template = path === "content.alternative" ? HUMAN_IN_THE_LOOP_ALTERNATIVE : OWNER_WARNING;
  }
  return template.replace(/\{\{(\w+)\}\}/g, (_, name) => String(values[name] ?? ""));
};

function joinList(parts: string[], t: RouterTranslate): string {
  if (parts.length < 2) return parts[0] ?? "";
  const first = parts.slice(0, -1).reduce((a, b) => t("interactives.rationale.list", { first: a, last: b }));
  return t("interactives.rationale.pair", { first, last: parts[parts.length - 1] });
}

export interface RouterInput {
  scores: Record<SignalKey, Score | null>;
  unsure: Record<SignalKey, boolean>;
  consequentialDecision: boolean | null;
  namedOwner: boolean | null;
}

export type AppliedRule = "governance_stop" | "reuse_only" | "unsure_step_down" | "owner_missing";

export interface WhatWouldChange {
  /** Smallest score change that moves the route up one rung, or null at the top. */
  up: string | null;
  /** Smallest score change that moves the route down one rung, or null at the bottom. */
  down: string | null;
}

export interface RouterResult {
  status: "complete" | "incomplete";
  route: Route | null;
  /** Rung the scores alone point to (after reuse-only and unsure rules), ignoring the governance STOP. */
  scoreRoute: Rung | null;
  decidingSignals: SignalKey[];
  signalRationales: Record<SignalKey, string>;
  summary: string;
  appliedRules: AppliedRule[];
  stop: boolean;
  ownerMissing: boolean;
  ownerWarning: string | null;
  humanInTheLoopAlternative: string | null;
  whatWouldChange: WhatWouldChange;
  /** ISO date (YYYY-MM-DD) when an unsure step-down was applied, otherwise null. */
  revisitDate: string | null;
  missingSignals: SignalKey[];
}

type FullScores = Record<SignalKey, Score>;

interface ScoreRouting {
  rung: Rung;
  baseRung: Rung;
  deciding: SignalKey[];
  reuseOnly: boolean;
  unsureApplied: boolean;
  unsureDeciding: SignalKey[];
}

function maxScore(scores: FullScores): Score {
  return Math.max(...SIGNAL_KEYS.map((k) => scores[k])) as Score;
}

function isReuseOnly(scores: FullScores): boolean {
  return (
    scores.reuse === 4 &&
    SIGNAL_KEYS.filter((k) => k !== "reuse").every((k) => scores[k] <= 2)
  );
}

/** Steps 2 and 3: highest-signal base route plus the reuse-only exception. */
function confidentRung(scores: FullScores): { rung: Rung; baseRung: Rung; deciding: SignalKey[]; reuseOnly: boolean } {
  const top = maxScore(scores);
  const baseRung = rungForScore(top);
  if (isReuseOnly(scores)) {
    return { rung: "skill", baseRung, deciding: ["reuse"], reuseOnly: true };
  }
  return {
    rung: baseRung,
    baseRung,
    deciding: SIGNAL_KEYS.filter((k) => scores[k] === top),
    reuseOnly: false,
  };
}

/** Steps 2-4 for a complete set of scores. */
function routeScores(scores: FullScores, unsure: Record<SignalKey, boolean>): ScoreRouting {
  const confident = confidentRung(scores);
  const unsureKeys = SIGNAL_KEYS.filter((k) => unsure[k] && scores[k] > 1);
  if (unsureKeys.length === 0) {
    return { ...confident, unsureApplied: false, unsureDeciding: [] };
  }
  const lowered = { ...scores };
  for (const k of unsureKeys) lowered[k] = (scores[k] - 1) as Score;
  const conservative = confidentRung(lowered);
  const confidentIdx = RUNGS.indexOf(confident.rung);
  const conservativeIdx = RUNGS.indexOf(conservative.rung);
  if (conservativeIdx >= confidentIdx) {
    // The unsure signal(s) do not decide the route; keep the confident answer.
    return { ...confident, unsureApplied: false, unsureDeciding: [] };
  }
  // Decisive: step down exactly one rung.
  const stepped = RUNGS[confidentIdx - 1];
  // Which unsure signals actually decide it? Those whose individual lowering moves the route.
  const unsureDeciding = unsureKeys.filter((k) => {
    const single = { ...scores, [k]: (scores[k] - 1) as Score };
    return RUNGS.indexOf(confidentRung(single).rung) < confidentIdx;
  });
  return {
    rung: stepped,
    baseRung: confident.baseRung,
    // The confident top signal(s) still explain where the route started; the
    // unsure signal(s) explain why it stepped down.
    deciding: confident.deciding,
    reuseOnly: confident.reuseOnly,
    unsureApplied: true,
    unsureDeciding: unsureDeciding.length > 0 ? unsureDeciding : unsureKeys,
  };
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function listSignals(keys: SignalKey[], t: RouterTranslate): string {
  return joinList(keys.map((k) => t(`interactives.content.signals.${k}.label`)), t);
}

function combinations<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  if (items.length < size) return [];
  const [first, ...rest] = items;
  return [
    ...combinations(rest, size - 1).map((c) => [first, ...c]),
    ...combinations(rest, size),
  ];
}

function describeChange(keys: SignalKey[], scores: FullScores, delta: 1 | -1, target: Rung, t: RouterTranslate): string {
  const parts = keys.map((k) => t("interactives.rationale.changePart", {
    signal: t(`interactives.content.signals.${k}.label`), from: scores[k], to: scores[k] + delta,
  }));
  return t(`interactives.rationale.${delta === 1 ? "raise" : "lower"}`, {
    changes: joinList(parts, t), rung: routeLabel(target, t),
  });
}

/** Search for the smallest set of one-point changes that moves the route one way. */
function findChange(
  scores: FullScores,
  unsure: Record<SignalKey, boolean>,
  current: Rung,
  delta: 1 | -1,
  t: RouterTranslate,
): string | null {
  const currentIdx = RUNGS.indexOf(current);
  if (delta === 1 && currentIdx === RUNGS.length - 1) return null;
  if (delta === -1 && currentIdx === 0) return null;
  const movable = SIGNAL_KEYS.filter((k) => (delta === 1 ? scores[k] < 4 : scores[k] > 1));
  for (let size = 1; size <= movable.length; size++) {
    for (const combo of combinations(movable, size)) {
      const changed = { ...scores };
      for (const k of combo) changed[k] = (scores[k] + delta) as Score;
      const next = routeScores(changed, unsure).rung;
      const nextIdx = RUNGS.indexOf(next);
      if (delta === 1 ? nextIdx > currentIdx : nextIdx < currentIdx) {
        return describeChange(combo, scores, delta, next, t);
      }
    }
  }
  return null;
}

function signalRationale(key: SignalKey, score: Score | null, deciding: boolean, unsure: boolean, unsureDecisive: boolean, t: RouterTranslate): string {
  const signal = t(`interactives.content.signals.${key}.label`);
  if (score === null) return t("interactives.rationale.unscored", { signal });
  return t("interactives.rationale.signal", {
    signal, score, anchor: t(`interactives.content.signals.${key}.anchors.${score}`),
    rung: routeLabel(rungForScore(score), t),
    deciding: deciding ? t("interactives.rationale.deciding") : "",
    unsure: unsure ? t(`interactives.rationale.${unsureDecisive ? "unsureDecisive" : "unsureOther"}`) : "",
  });
}

export function routeRequest(input: RouterInput, today: string, t: RouterTranslate = english): RouterResult {
  const missingSignals = SIGNAL_KEYS.filter((k) => input.scores[k] === null);
  const stop = input.consequentialDecision === true;

  const emptyRationales = Object.fromEntries(
    SIGNAL_KEYS.map((k) => [k, signalRationale(k, input.scores[k], false, !!input.unsure[k], false, t)]),
  ) as Record<SignalKey, string>;

  if (missingSignals.length > 0) {
    return {
      status: stop ? "complete" : "incomplete",
      route: stop ? "do_not_automate" : null,
      scoreRoute: null,
      decidingSignals: [],
      signalRationales: emptyRationales,
      summary: stop
        ? t("interactives.rationale.stop")
        : t("interactives.rationale.missing", { signals: listSignals(missingSignals, t) }),
      appliedRules: stop ? ["governance_stop"] : [],
      stop,
      ownerMissing: false,
      ownerWarning: null,
      humanInTheLoopAlternative: stop ? t("interactives.content.alternative") : null,
      whatWouldChange: {
        up: null,
        down: stop
          ? t("interactives.rationale.stopChange")
          : null,
      },
      revisitDate: null,
      missingSignals,
    };
  }

  const scores = input.scores as FullScores;
  const routing = routeScores(scores, input.unsure);
  const appliedRules: AppliedRule[] = [];
  if (routing.reuseOnly) appliedRules.push("reuse_only");
  if (routing.unsureApplied) appliedRules.push("unsure_step_down");

  const signalRationales = Object.fromEntries(
    SIGNAL_KEYS.map((k) => [
      k,
      signalRationale(
        k,
        scores[k],
        !stop && routing.deciding.includes(k),
        !!input.unsure[k],
        routing.unsureDeciding.includes(k),
        t,
      ),
    ]),
  ) as Record<SignalKey, string>;

  if (stop) {
    return {
      status: "complete",
      route: "do_not_automate",
      scoreRoute: routing.rung,
      decidingSignals: [],
      signalRationales,
      summary:
        t("interactives.rationale.stop"),
      appliedRules: ["governance_stop", ...appliedRules],
      stop: true,
      ownerMissing: false,
      ownerWarning: null,
      humanInTheLoopAlternative: t("interactives.content.alternative"),
      whatWouldChange: {
        up: null,
        down: t("interactives.rationale.stopScoredChange", { rung: routeLabel(routing.rung, t) }),
      },
      revisitDate: null,
      missingSignals: [],
    };
  }

  const ownerMissing = routing.rung === "agent" && input.namedOwner !== true;
  if (ownerMissing) appliedRules.push("owner_missing");

  let summary: string;
  if (routing.reuseOnly) {
    summary =
      t("interactives.rationale.reuseOnly");
  } else {
    const top = scores[routing.deciding[0]];
    summary = t("interactives.rationale.highest", { signals: listSignals(routing.deciding, t), score: top, rung: routeLabel(rungForScore(top), t) });
  }
  if (routing.unsureApplied) {
    summary += ` ${t("interactives.rationale.unsure", { signals: listSignals(routing.unsureDeciding, t), count: routing.unsureDeciding.length, rung: routeLabel(routing.rung, t) })}`;
  }

  return {
    status: "complete",
    route: routing.rung,
    scoreRoute: routing.rung,
    decidingSignals: routing.deciding,
    signalRationales,
    summary,
    appliedRules,
    stop: false,
    ownerMissing,
    ownerWarning: ownerMissing ? t("interactives.content.ownerWarning") : null,
    humanInTheLoopAlternative: null,
    whatWouldChange: {
      up: findChange(scores, input.unsure, routing.rung, 1, t),
      down: findChange(scores, input.unsure, routing.rung, -1, t),
    },
    revisitDate: routing.unsureApplied ? addDays(today, REVISIT_DAYS) : null,
    missingSignals: [],
  };
}

export { routeLabel };
