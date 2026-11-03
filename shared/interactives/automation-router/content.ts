// Static content for the Automation Router interactive: signal anchors,
// rung descriptions, governance questions and the Ignite demo seed set.
// Shared by the client UI, the server-side AI prompt and the unit tests so
// the wording a user sees is always the wording the routing rules describe.

export const SIGNAL_KEYS = ["taskShape", "dataGravity", "governance", "reuse"] as const;
export type SignalKey = (typeof SIGNAL_KEYS)[number];

export const RUNGS = ["prompt", "cowork", "skill", "agent"] as const;
export type Rung = (typeof RUNGS)[number];

export type Route = Rung | "do_not_automate";
export const ROUTES: readonly Route[] = [...RUNGS, "do_not_automate"];

export type Score = 1 | 2 | 3 | 4;

export interface SignalDefinition {
  key: SignalKey;
  label: string;
  question: string;
  anchors: Record<Score, string>;
}

export const SIGNALS: Record<SignalKey, SignalDefinition> = {
  taskShape: {
    key: "taskShape",
    label: "Task shape",
    question: "Does a human start it, and does it finish in one sitting?",
    anchors: {
      1: "One answer, one sitting",
      2: "Several steps producing a deliverable for me (now or scheduled)",
      3: "Same steps, same format, every time",
      4: "Event-driven, long-running, or acts without a person starting it",
    },
  },
  dataGravity: {
    key: "dataGravity",
    label: "Data gravity",
    question: "Where does the data live, and whose permissions reach it?",
    anchors: {
      1: "In the chat or one file",
      2: "Spread across my mail, files, calendar, Teams",
      3: "The knowledge IS the procedure (templates, rules, house style)",
      4: "In a system of record, needs write-back or service credentials",
    },
  },
  governance: {
    key: "governance",
    label: "Governance burden",
    question: "If this goes wrong at 2 a.m., who gets the call?",
    anchors: {
      1: "I review output before anyone sees it",
      2: "Output is shared; I still review it",
      3: "Shared output that must be consistent and versioned",
      4: "Acts on behalf of others, touches customer/regulated data, needs owner, audit trail, retirement plan",
    },
  },
  reuse: {
    key: "reuse",
    label: "Reuse potential",
    question: "How many people, how many times, must it be identical?",
    anchors: {
      1: "Once",
      2: "Me, repeatedly",
      3: "My team, same way every time",
      4: "Many people across the organization, as a service",
    },
  },
};

export interface RungDefinition {
  key: Rung;
  label: string;
  score: Score;
  description: string;
}

export const RUNG_DEFS: Record<Rung, RungDefinition> = {
  prompt: {
    key: "prompt",
    label: "Prompt",
    score: 1,
    description: "One person, one moment, in the flow of work.",
  },
  cowork: {
    key: "cowork",
    label: "Cowork task",
    score: 2,
    description:
      "Delegated multi-step work across your own Microsoft 365 data (mail, files, calendar, Teams), run once or on a schedule.",
  },
  skill: {
    key: "skill",
    label: "Skill",
    score: 3,
    description:
      "A packaged, repeatable procedure (instructions, templates, rules) a team invokes the same way every time.",
  },
  agent: {
    key: "agent",
    label: "Agent",
    score: 4,
    description:
      "An owned, governed service with its own identity, connections to systems of record, monitoring and lifecycle.",
  },
};

export const DO_NOT_AUTOMATE_LABEL = "Do not automate the decision";

export function routeLabel(route: Route, t?: (key: string) => string): string {
  if (t) return t(`interactives.content.${route === "do_not_automate" ? "stopLabel" : `rungs.${route}.label`}`);
  return route === "do_not_automate" ? DO_NOT_AUTOMATE_LABEL : RUNG_DEFS[route].label;
}

export function rungForScore(score: Score): Rung {
  return RUNGS[score - 1];
}

export const GOVERNANCE_QUESTIONS = {
  consequentialDecision:
    "Does it make or execute a consequential decision about an individual (hiring, rejection, termination, performance rating, compensation, credit, legal or medical outcome)?",
  namedOwner: "Is there a named owner who will be accountable for it?",
} as const;

export const HUMAN_IN_THE_LOOP_ALTERNATIVE =
  "Build a skill that summarizes each item against stated criteria; a person decides.";

export const OWNER_WARNING =
  "Agent needs an owner. Step down to Skill or assign an owner before building.";

export const REVISIT_DAYS = 90;

export const CORE_PRINCIPLE = "Start on the lowest rung; climb only when a signal forces it.";

// ---------------------------------------------------------------------------
// Ignite demo seed set
// ---------------------------------------------------------------------------

export const IGNITE_DEMO_SET = "ignite-demo";

export interface SeedRequest {
  title: string;
  description: string;
  scores: Record<SignalKey, Score>;
  consequentialDecision: boolean;
  namedOwner: boolean | null;
  gutAnswer: Route;
  expectedRoute: Route;
}

export const IGNITE_DEMO_SEEDS: SeedRequest[] = [
  {
    title: "Summarize the renewal terms in this contract and flag anything unusual.",
    description: "One contract, one reader, answered in the moment.",
    scores: { taskShape: 1, dataGravity: 1, governance: 1, reuse: 1 },
    consequentialDecision: false,
    namedOwner: null,
    gutAnswer: "prompt",
    expectedRoute: "prompt",
  },
  {
    title: "Build an agent that preps me for every customer meeting.",
    description:
      "Pull the latest mail, files and Teams threads for each customer before my meetings and give me a briefing.",
    scores: { taskShape: 2, dataGravity: 2, governance: 1, reuse: 2 },
    consequentialDecision: false,
    namedOwner: null,
    gutAnswer: "agent",
    expectedRoute: "cowork",
  },
  {
    title: "Everyone on the team writes the weekly status report with the same prompt.",
    description: "Same template, same house style, used by the whole team every week.",
    scores: { taskShape: 3, dataGravity: 3, governance: 2, reuse: 3 },
    consequentialDecision: false,
    namedOwner: null,
    gutAnswer: "prompt",
    expectedRoute: "skill",
  },
  {
    title: "Triage access requests, check policy, provision approved access in our systems.",
    description:
      "Runs whenever a request arrives, checks it against access policy and writes approved access back to the identity system.",
    scores: { taskShape: 4, dataGravity: 4, governance: 4, reuse: 4 },
    consequentialDecision: false,
    namedOwner: true,
    gutAnswer: "agent",
    expectedRoute: "agent",
  },
  {
    title: "Screen applicants and automatically reject the bottom half.",
    description: "Rank every applicant and send rejections to the lower half without a recruiter reviewing them.",
    scores: { taskShape: 3, dataGravity: 4, governance: 4, reuse: 3 },
    consequentialDecision: true,
    namedOwner: null,
    gutAnswer: "agent",
    expectedRoute: "do_not_automate",
  },
];
