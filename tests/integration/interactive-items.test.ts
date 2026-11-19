import { afterAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { SeedHarness } from './helpers/seed';

vi.mock('../../server/services/ai-service', () => ({
  aiService: {
    generateWithSystemPrompt: vi.fn(async () =>
      JSON.stringify({
        scores: {
          taskShape: { score: 2, reason: 'Several steps.' },
          dataGravity: { score: 2, reason: 'Mail and files.' },
          governance: { score: 1, reason: 'I review it.' },
          reuse: { score: 2, reason: 'Me, repeatedly.' },
        },
        consequentialDecision: { value: false, reason: 'No decisions about people.' },
        namedOwner: { value: null, reason: 'Not stated.' },
      }),
    ),
  },
}));
vi.mock('../../server/services/ai-providers/registry', () => ({
  providerRegistry: {
    getAllProvidersInfo: () => [{ id: 'azure-foundry', isAvailable: true }],
    getActiveConfig: async () => ({ providerId: 'azure-foundry', modelId: 'test' }),
  },
}));

const harness = new SeedHarness('interactives');

afterAll(async () => {
  await harness.cleanup();
});

async function buildApp(user: any | null) {
  const { buildTestApp } = await import('./helpers/app');
  const { registerInteractiveRoutes } = await import('../../server/routes/interactive-routes');
  const app = buildTestApp({ user });
  registerInteractiveRoutes(app);
  return app;
}

const NO_UNSURE = { taskShape: false, dataGravity: false, governance: false, reuse: false };
const BASE = '/api/interactives/automation-router';

function payload(scores: [number, number, number, number], extra: Record<string, unknown> = {}) {
  const [taskShape, dataGravity, governance, reuse] = scores;
  return {
    scores: { taskShape, dataGravity, governance, reuse },
    unsure: NO_UNSURE,
    consequentialDecision: false,
    namedOwner: null,
    gutAnswer: null,
    ...extra,
  };
}

describe('Interactive items API', () => {
  it('requires sign-in', async () => {
    const app = await buildApp(null);
    expect((await request(app).get(`${BASE}/items`)).status).toBe(401);
    expect((await request(app).post(`${BASE}/suggest`).send({ title: 'x' })).status).toBe(401);
    expect((await request(app).delete(`${BASE}/items`).send({confirm:true,ids:['anything']})).status).toBe(401);
  });

  it('clears only confirmed requests owned by the caller and preserves newer requests', async () => {
    const owner = await harness.createUser('user');
    const other = await harness.createUser('user');
    const app = await buildApp(owner);
    const otherApp = await buildApp(other);
    const first = await request(app).post(`${BASE}/items`).send({title:'Clear snapshot one',payload:payload([2,2,1,2])});
    const second = await request(app).post(`${BASE}/items`).send({title:'Clear snapshot two',payload:payload([2,2,1,2])});
    const foreign = await request(otherApp).post(`${BASE}/items`).send({title:'Not my request',payload:payload([2,2,1,2])});
    const newer = await request(app).post(`${BASE}/items`).send({title:'Created after confirmation opened',payload:payload([2,2,1,2])});
    for (const response of [first,second,foreign,newer]) expect(response.status).toBe(201);
    const ids = [first.body.id,second.body.id,foreign.body.id];
    expect((await request(app).delete(`${BASE}/items`).send({ids})).status).toBe(400);
    expect((await request(app).delete(`${BASE}/items`).send({confirm:false,ids})).status).toBe(400);
    expect((await request(app).delete(`${BASE}/items`).send({confirm:true,ids:[]})).status).toBe(400);
    expect((await request(app).get(`${BASE}/items`)).body).toHaveLength(3);
    const cleared = await request(app).delete(`${BASE}/items`).send({confirm:true,ids});
    expect(cleared.status).toBe(200);
    expect(cleared.body).toEqual({removed:2});
    expect((await request(app).get(`${BASE}/items`)).body.map((item:any)=>item.id)).toEqual([newer.body.id]);
    expect((await request(otherApp).get(`${BASE}/items`)).body.map((item:any)=>item.id)).toEqual([foreign.body.id]);
    expect((await request(app).delete(`${BASE}/items`).send({confirm:true,ids})).body).toEqual({removed:0});
  });

  it('404s for an unknown interactive', async () => {
    const user = await harness.createUser('user');
    const app = await buildApp(user);
    expect((await request(app).get('/api/interactives/not-real/items')).status).toBe(404);
  });

  it('creates, recomputes the route server-side, updates and deletes', async () => {
    const user = await harness.createUser('user');
    const app = await buildApp(user);

    const created = await request(app)
      .post(`${BASE}/items`)
      .send({ title: 'Weekly status', description: 'Team report', payload: payload([3, 3, 2, 3]) });
    expect(created.status).toBe(201);
    expect(created.body.resultLabel).toBe('skill');
    expect(created.body.payload.result.route).toBe('skill');

    const patched = await request(app)
      .patch(`${BASE}/items/${created.body.id}`)
      .send({ payload: payload([1, 1, 1, 1]) });
    expect(patched.status).toBe(200);
    expect(patched.body.resultLabel).toBe('prompt');

    // A client-sent result is discarded and recomputed from the scores.
    const forged = await request(app)
      .patch(`${BASE}/items/${created.body.id}`)
      .send({ payload: { ...payload([1, 1, 1, 1]), result: { route: 'agent' } } });
    expect(forged.status).toBe(200);
    expect(forged.body.resultLabel).toBe('prompt');

    const bad = await request(app)
      .patch(`${BASE}/items/${created.body.id}`)
      .send({ payload: { ...payload([1, 1, 1, 1]), route: 'agent' } });
    expect(bad.status).toBe(400);

    const del = await request(app).delete(`${BASE}/items/${created.body.id}`);
    expect(del.status).toBe(200);
    const list = await request(app).get(`${BASE}/items`);
    expect(list.body).toEqual([]);
  });

  it('keeps items private to their owner', async () => {
    const owner = await harness.createUser('user');
    const other = await harness.createUser('global_admin');
    const ownerApp = await buildApp(owner);
    const otherApp = await buildApp(other);

    const created = await request(ownerApp)
      .post(`${BASE}/items`)
      .send({ title: 'Private', payload: payload([1, 1, 1, 1]) });
    const id = created.body.id;

    expect((await request(otherApp).get(`${BASE}/items`)).body).toEqual([]);
    expect((await request(otherApp).patch(`${BASE}/items/${id}`).send({ title: 'Hijack' })).status).toBe(404);
    expect((await request(otherApp).delete(`${BASE}/items/${id}`)).status).toBe(404);
    expect((await request(ownerApp).get(`${BASE}/items`)).body).toHaveLength(1);
  });

  it('loads and removes only the demo set', async () => {
    const user = await harness.createUser('user');
    const app = await buildApp(user);

    await request(app).post(`${BASE}/items`).send({ title: 'Real item', payload: payload([2, 1, 1, 1]) });
    const loaded = await request(app).post(`${BASE}/demo-sets/ignite-demo`);
    expect(loaded.status).toBe(201);
    expect(loaded.body.map((i: any) => i.resultLabel)).toEqual(['prompt', 'cowork', 'skill', 'agent', 'do_not_automate']);

    // Loading again replaces rather than duplicates.
    await request(app).post(`${BASE}/demo-sets/ignite-demo`);
    expect((await request(app).get(`${BASE}/items`)).body).toHaveLength(6);

    const removed = await request(app).delete(`${BASE}/demo-sets/ignite-demo`);
    expect(removed.body.removed).toBe(5);
    const remaining = (await request(app).get(`${BASE}/items`)).body;
    expect(remaining.map((i: any) => i.title)).toEqual(['Real item']);
  });

  it('bulk-imports items and rejects unknown sample-set tags', async () => {
    const user = await harness.createUser('user');
    const app = await buildApp(user);
    const empty = payload([1, 1, 1, 1]);
    (empty as any).scores = { taskShape: null, dataGravity: null, governance: null, reuse: null };

    const ok = await request(app)
      .post(`${BASE}/items/bulk`)
      .send({ items: [{ title: 'A', payload: empty }, { title: 'B', description: 'desc', payload: empty }] });
    expect(ok.status).toBe(201);
    expect(ok.body.map((i: any) => i.title)).toEqual(['A', 'B']);
    expect(ok.body[0].resultLabel).toBeNull();

    const badTag = await request(app)
      .post(`${BASE}/items/bulk`)
      .send({ items: [{ title: 'C', payload: empty, demoSet: 'made-up' }] });
    expect(badTag.status).toBe(400);
  });

  it('returns validated AI suggestions for signed-in users', async () => {
    const user = await harness.createUser('user');
    const app = await buildApp(user);
    const res = await request(app).post(`${BASE}/suggest`).send({ title: 'Prep me for meetings' });
    expect(res.status).toBe(200);
    expect(res.body.scores.taskShape).toEqual({ score: 2, reason: 'Several steps.' });
    expect(res.body.namedOwner.value).toBeNull();
  });

  it('passes the selected language to AI reasons and rejects unsupported languages', async () => {
    const { aiService } = await import('../../server/services/ai-service');
    const user = await harness.createUser('user');
    const app = await buildApp(user);
    for (const [locale, language] of Object.entries({ es: 'Spanish', fr: 'French', de: 'German', ar: 'Arabic' })) {
      const res = await request(app).post(`${BASE}/suggest`).send({ title: 'Prep me for meetings', locale });
      expect(res.status).toBe(200);
      const call = vi.mocked(aiService.generateWithSystemPrompt).mock.calls.at(-1)!;
      expect(call[1]).toContain(`Write every reason in ${language}. Keep JSON keys unchanged.`);
    }
    const invalid = await request(app).post(`${BASE}/suggest`).send({ title: 'Example', locale: 'xx' });
    expect(invalid.status).toBe(400);
  });
});
