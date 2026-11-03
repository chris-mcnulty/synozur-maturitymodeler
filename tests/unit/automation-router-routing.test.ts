import { describe, expect, it } from 'vitest';
import { routeRequest, addDays, type RouterInput } from '@shared/interactives/automation-router/routing';
import {
  IGNITE_DEMO_SEEDS,
  HUMAN_IN_THE_LOOP_ALTERNATIVE,
  OWNER_WARNING,
  type Score,
} from '@shared/interactives/automation-router/content';
import { routerPayloadSchema, computeRouterPayload } from '@shared/interactives/automation-router/payload';

const TODAY = '2026-11-02';
const NO_UNSURE = { taskShape: false, dataGravity: false, governance: false, reuse: false };

function input(
  [taskShape, dataGravity, governance, reuse]: [Score | null, Score | null, Score | null, Score | null],
  opts: Partial<Omit<RouterInput, 'scores'>> = {},
): RouterInput {
  return {
    scores: { taskShape, dataGravity, governance, reuse },
    unsure: { ...NO_UNSURE, ...(opts.unsure ?? {}) },
    consequentialDecision: opts.consequentialDecision ?? false,
    namedOwner: opts.namedOwner ?? null,
  };
}

describe('Automation Router — seed cases', () => {
  for (const seed of IGNITE_DEMO_SEEDS) {
    it(`routes "${seed.title}" to ${seed.expectedRoute}`, () => {
      const result = routeRequest(
        {
          scores: seed.scores,
          unsure: NO_UNSURE,
          consequentialDecision: seed.consequentialDecision,
          namedOwner: seed.namedOwner,
        },
        TODAY,
      );
      expect(result.status).toBe('complete');
      expect(result.route).toBe(seed.expectedRoute);
    });
  }

  it('seed 4 (owner = yes) is an Agent with no owner warning', () => {
    const r = routeRequest(input([4, 4, 4, 4], { namedOwner: true }), TODAY);
    expect(r.route).toBe('agent');
    expect(r.ownerMissing).toBe(false);
    expect(r.ownerWarning).toBeNull();
  });

  it('seed 5 stops and offers a human-in-the-loop alternative', () => {
    const r = routeRequest(input([3, 4, 4, 3], { consequentialDecision: true }), TODAY);
    expect(r.route).toBe('do_not_automate');
    expect(r.stop).toBe(true);
    expect(r.appliedRules[0]).toBe('governance_stop');
    expect(r.humanInTheLoopAlternative).toBe(HUMAN_IN_THE_LOOP_ALTERNATIVE);
    expect(r.scoreRoute).toBe('agent');
  });
});

describe('Automation Router — base route uses the HIGHEST signal', () => {
  it('uses the max, not the average', () => {
    // Average is 1.75 (Cowork), max is 4 (Agent).
    const r = routeRequest(input([4, 1, 1, 1], { namedOwner: true }), TODAY);
    expect(r.route).toBe('agent');
    expect(r.decidingSignals).toEqual(['taskShape']);
  });

  it('maps each score to its rung', () => {
    expect(routeRequest(input([1, 1, 1, 1]), TODAY).route).toBe('prompt');
    expect(routeRequest(input([2, 1, 1, 1]), TODAY).route).toBe('cowork');
    expect(routeRequest(input([1, 3, 1, 1]), TODAY).route).toBe('skill');
    expect(routeRequest(input([1, 1, 4, 1], { namedOwner: true }), TODAY).route).toBe('agent');
  });

  it('reports every signal tied at the top as deciding', () => {
    const r = routeRequest(input([3, 3, 2, 3]), TODAY);
    expect(r.decidingSignals).toEqual(['taskShape', 'dataGravity', 'reuse']);
    expect(r.signalRationales.taskShape).toContain('drives the route');
    expect(r.signalRationales.governance).not.toContain('drives the route');
  });
});

describe('Automation Router — reuse-only rule', () => {
  it('routes to Skill when Reuse is the only 4 and the rest are 2 or lower', () => {
    const r = routeRequest(input([2, 2, 1, 4]), TODAY);
    expect(r.route).toBe('skill');
    expect(r.appliedRules).toContain('reuse_only');
    expect(r.decidingSignals).toEqual(['reuse']);
    expect(r.summary).toMatch(/shared skill, not an agent/);
  });

  it('does not apply when another signal is 3', () => {
    const r = routeRequest(input([3, 2, 1, 4], { namedOwner: true }), TODAY);
    expect(r.route).toBe('agent');
    expect(r.appliedRules).not.toContain('reuse_only');
  });

  it('does not apply when another signal is also 4', () => {
    const r = routeRequest(input([1, 1, 4, 4], { namedOwner: true }), TODAY);
    expect(r.route).toBe('agent');
  });
});

describe('Automation Router — governance', () => {
  it('consequential decision overrides any scores, even incomplete ones', () => {
    const r = routeRequest(input([null, null, null, null], { consequentialDecision: true }), TODAY);
    expect(r.status).toBe('complete');
    expect(r.route).toBe('do_not_automate');
    expect(r.humanInTheLoopAlternative).toBe(HUMAN_IN_THE_LOOP_ALTERNATIVE);
  });

  it('flags an Agent with no named owner but keeps the route', () => {
    const r = routeRequest(input([4, 2, 2, 2], { namedOwner: false }), TODAY);
    expect(r.route).toBe('agent');
    expect(r.ownerMissing).toBe(true);
    expect(r.ownerWarning).toBe(OWNER_WARNING);
    expect(r.appliedRules).toContain('owner_missing');
  });

  it('treats an unanswered owner question on an Agent as missing', () => {
    expect(routeRequest(input([4, 2, 2, 2], { namedOwner: null }), TODAY).ownerMissing).toBe(true);
  });

  it('does not flag the owner for non-Agent routes', () => {
    expect(routeRequest(input([3, 2, 2, 2], { namedOwner: false }), TODAY).ownerMissing).toBe(false);
  });
});

describe('Automation Router — unsure rule (lower only if decisive)', () => {
  it('steps down one rung and sets a revisit date when the unsure signal decides the route', () => {
    const r = routeRequest(input([3, 2, 1, 1], { unsure: { ...NO_UNSURE, taskShape: true } }), TODAY);
    expect(r.route).toBe('cowork');
    expect(r.appliedRules).toContain('unsure_step_down');
    expect(r.revisitDate).toBe('2027-01-31');
    expect(r.summary).toMatch(/Task shape is marked unsure and decides the route/);
    expect(r.signalRationales.taskShape).toContain('decisive');
  });

  it('keeps the route when the unsure signal is not decisive', () => {
    const r = routeRequest(input([3, 2, 1, 1], { unsure: { ...NO_UNSURE, dataGravity: true } }), TODAY);
    expect(r.route).toBe('skill');
    expect(r.appliedRules).not.toContain('unsure_step_down');
    expect(r.revisitDate).toBeNull();
    expect(r.signalRationales.dataGravity).toContain('does not change the route');
  });

  it('is not decisive when another confident signal ties at the top', () => {
    const r = routeRequest(input([3, 3, 1, 1], { unsure: { ...NO_UNSURE, taskShape: true } }), TODAY);
    expect(r.route).toBe('skill');
    expect(r.revisitDate).toBeNull();
  });

  it('steps down when every tied top signal is unsure', () => {
    const r = routeRequest(
      input([3, 3, 1, 1], { unsure: { ...NO_UNSURE, taskShape: true, dataGravity: true } }),
      TODAY,
    );
    expect(r.route).toBe('cowork');
    expect(r.revisitDate).toBe(addDays(TODAY, 90));
  });

  it('never steps down more than one rung', () => {
    const r = routeRequest(
      input([4, 4, 4, 4], { namedOwner: true, unsure: { taskShape: true, dataGravity: true, governance: true, reuse: true } }),
      TODAY,
    );
    expect(r.route).toBe('skill');
  });

  it('can be decisive through the reuse-only rule', () => {
    // Agent because Task shape is 3 alongside Reuse 4; lowering Task shape triggers reuse-only.
    const r = routeRequest(input([3, 1, 1, 4], { unsure: { ...NO_UNSURE, taskShape: true }, namedOwner: true }), TODAY);
    expect(r.route).toBe('skill');
    expect(r.appliedRules).toContain('unsure_step_down');
  });

  it('ignores unsure on a score of 1', () => {
    const r = routeRequest(input([1, 1, 1, 1], { unsure: { ...NO_UNSURE, taskShape: true } }), TODAY);
    expect(r.route).toBe('prompt');
    expect(r.revisitDate).toBeNull();
  });
});

describe('Automation Router — what would change this answer', () => {
  it('names the single smallest change up and down', () => {
    const r = routeRequest(input([2, 2, 1, 2]), TODAY);
    expect(r.whatWouldChange.up).toBe('Raising Task shape from 2 to 3 would move this to Skill.');
    expect(r.whatWouldChange.down).toBe(
      'Lowering Task shape from 2 to 1, Data gravity from 2 to 1 and Reuse potential from 2 to 1 would move this to Prompt.',
    );
  });

  it('has no move up from Agent and no move down from Prompt', () => {
    expect(routeRequest(input([4, 4, 4, 4], { namedOwner: true }), TODAY).whatWouldChange.up).toBeNull();
    expect(routeRequest(input([1, 1, 1, 1]), TODAY).whatWouldChange.down).toBeNull();
  });

  it('finds the reuse-only shortcut down from Agent', () => {
    const r = routeRequest(input([3, 1, 1, 4], { namedOwner: true }), TODAY);
    expect(r.whatWouldChange.down).toBe('Lowering Task shape from 3 to 2 would move this to Skill.');
  });

  it('from the reuse-only Skill, raising any other signal moves up to Agent', () => {
    const r = routeRequest(input([2, 2, 1, 4]), TODAY);
    expect(r.whatWouldChange.up).toBe('Raising Task shape from 2 to 3 would move this to Agent.');
  });

  it('explains that only removing the decision changes a STOP', () => {
    const r = routeRequest(input([3, 4, 4, 3], { consequentialDecision: true }), TODAY);
    expect(r.whatWouldChange.up).toBeNull();
    expect(r.whatWouldChange.down).toMatch(/a person decides/);
  });
});

describe('Automation Router — incomplete input', () => {
  it('returns no route until every signal is scored', () => {
    const r = routeRequest(input([2, null, 1, null]), TODAY);
    expect(r.status).toBe('incomplete');
    expect(r.route).toBeNull();
    expect(r.missingSignals).toEqual(['dataGravity', 'reuse']);
  });
});

describe('Automation Router — payload schema', () => {
  it('accepts a valid payload and computes the result', () => {
    const payload = routerPayloadSchema.parse({
      scores: { taskShape: 2, dataGravity: 2, governance: 1, reuse: 2 },
      unsure: NO_UNSURE,
      consequentialDecision: false,
      namedOwner: null,
      gutAnswer: 'agent',
    });
    expect(computeRouterPayload(payload, TODAY).result.route).toBe('cowork');
  });

  it('rejects out-of-range scores and unknown fields', () => {
    expect(() =>
      routerPayloadSchema.parse({
        scores: { taskShape: 5, dataGravity: 2, governance: 1, reuse: 2 },
        unsure: NO_UNSURE,
        consequentialDecision: false,
        namedOwner: null,
        gutAnswer: null,
      }),
    ).toThrow();
    expect(() =>
      routerPayloadSchema.parse({
        scores: { taskShape: 1, dataGravity: 2, governance: 1, reuse: 2 },
        unsure: NO_UNSURE,
        consequentialDecision: false,
        namedOwner: null,
        gutAnswer: null,
        route: 'agent',
      }),
    ).toThrow();
  });
});
