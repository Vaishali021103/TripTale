/**
 * In-memory stand-in for the Apify REST API (start run → poll → dataset items → abort). Tests hand its
 * `fetch` to createApifyClient; anything outside BASE throws, so no test can reach the real API.
 */
export const FAKE_APIFY_BASE = 'https://apify.invalid';

export interface FakeRunPlan {
  items?: unknown[];
  /** Final status after `polls` polls. */
  finalStatus?: 'SUCCEEDED' | 'FAILED' | 'ABORTED' | 'TIMED-OUT';
  polls?: number;
  usageTotalUsd?: number | null;
  /** Status codes returned by the start request before it succeeds (e.g. [429, 503]). */
  startErrors?: number[];
  /** Never finishes (for timeout tests). */
  hang?: boolean;
}

export interface FakeCall {
  method: string;
  url: string;
  auth: string | null;
  body: unknown;
}

export function createFakeApify(planFor: (actorPath: string, input: Record<string, unknown>) => FakeRunPlan) {
  const calls: FakeCall[] = [];
  const runs = new Map<string, { plan: FakeRunPlan; polls: number; aborted: boolean }>();
  const startErrorsLeft = new Map<string, number[]>();
  let seq = 0;

  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  async function fakeFetch(url: string, init?: RequestInit): Promise<Response> {
    if (!url.startsWith(`${FAKE_APIFY_BASE}/`)) throw new Error(`Test tried to reach a real host: ${url}`);
    const method = init?.method ?? 'GET';
    const headers = new Headers(init?.headers);
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, url, auth: headers.get('authorization'), body });
    if (headers.get('authorization') !== 'Bearer test-token') return json(401, { error: { type: 'user-or-token-not-found', message: 'Authentication token is not valid' } });

    const u = new URL(url);
    let m = u.pathname.match(/^\/v2\/acts\/([^/]+)\/runs$/);
    if (m && method === 'POST') {
      const key = `${m[1]}|${JSON.stringify(body)}`;
      const plan = planFor(m[1], body ?? {});
      if (!startErrorsLeft.has(key)) startErrorsLeft.set(key, [...(plan.startErrors ?? [])]);
      const pending = startErrorsLeft.get(key)!;
      if (pending.length) return json(pending.shift()!, { error: { message: 'temporary' } });
      const id = `run${++seq}`;
      runs.set(id, { plan, polls: 0, aborted: false });
      return json(201, { data: { id, status: 'READY', defaultDatasetId: `ds-${id}`, usageTotalUsd: 0 } });
    }
    m = u.pathname.match(/^\/v2\/actor-runs\/([^/]+)$/);
    if (m && method === 'GET') {
      const r = runs.get(m[1]);
      if (!r) return json(404, { error: { message: 'Run not found' } });
      r.polls++;
      const done = !r.plan.hang && r.polls >= (r.plan.polls ?? 1);
      const status = r.aborted ? 'ABORTED' : done ? (r.plan.finalStatus ?? 'SUCCEEDED') : 'RUNNING';
      return json(200, { data: { id: m[1], status, defaultDatasetId: `ds-${m[1]}`, usageTotalUsd: done ? (r.plan.usageTotalUsd ?? null) : 0.01 } });
    }
    m = u.pathname.match(/^\/v2\/actor-runs\/([^/]+)\/abort$/);
    if (m && method === 'POST') {
      const r = runs.get(m[1]);
      if (r) r.aborted = true;
      return json(200, { data: { id: m[1], status: 'ABORTING' } });
    }
    m = u.pathname.match(/^\/v2\/datasets\/ds-([^/]+)\/items$/);
    if (m && method === 'GET') {
      const r = runs.get(m[1]);
      const limit = Number(u.searchParams.get('limit') ?? 1000);
      return json(200, (r?.plan.items ?? []).slice(0, limit));
    }
    return json(404, { error: { message: `No fake route for ${method} ${u.pathname}` } });
  }

  return { fetch: fakeFetch, calls, runs };
}
