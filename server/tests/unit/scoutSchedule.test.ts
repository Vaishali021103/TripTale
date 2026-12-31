import { describe, expect, it, vi } from 'vitest';

// Capture scheduler definitions without Redis
const schedulers: Array<{ id: string; repeat: Record<string, unknown> }> = [];
vi.mock('bullmq', () => ({
  Queue: class {
    async upsertJobScheduler(id: string, repeat: Record<string, unknown>) {
      schedulers.push({ id, repeat });
    }
  },
}));
vi.mock('ioredis', () => ({ Redis: class {} }));

const { scheduleMaintenance, SCOUT_WEEKLY_CRON } = await import('../../src/jobs/queues.js');

describe('scout schedule', () => {
  it('runs weekly at a fixed time, so enabling the scout and restarting never triggers an immediate paid scan', async () => {
    await scheduleMaintenance();
    const scout = schedulers.find((s) => s.id === 'scout-weekly');
    expect(scout?.repeat).toEqual({ pattern: SCOUT_WEEKLY_CRON, tz: 'UTC' });
    expect(scout?.repeat).not.toHaveProperty('every');
    expect(SCOUT_WEEKLY_CRON).toBe('0 6 * * 1');
  });
});
