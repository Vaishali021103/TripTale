import { query, queryOne } from '../pool.js';

export interface UsageRecord {
  userId: string | null;
  tripId: string | null;
  operation: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export const usageRepo = {
  async record(u: UsageRecord) {
    await query(
      `INSERT INTO ai_usage (user_id, trip_id, operation, provider, model, input_tokens, output_tokens, total_tokens)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [u.userId, u.tripId, u.operation, u.provider, u.model, u.inputTokens, u.outputTokens, u.totalTokens]
    );
  },

  /** Average tokens of the user's recent strategist runs (refunded runs excluded), or null before the first. */
  async recentStrategistAverage(userId: string): Promise<number | null> {
    const row = await queryOne<{ n: number | null }>(
      `SELECT round(avg(total_tokens))::int AS n FROM (
         SELECT total_tokens FROM ai_usage WHERE user_id = $1 AND operation = 'strategist' AND total_tokens > 0
         ORDER BY created_at DESC LIMIT 5) x`,
      [userId]
    );
    return row?.n ?? null;
  },

  async tokensLast24h(userId: string): Promise<number> {
    const row = await queryOne<{ n: number }>(
      "SELECT COALESCE(sum(total_tokens), 0)::int AS n FROM ai_usage WHERE user_id = $1 AND created_at > now() - interval '24 hours'",
      [userId]
    );
    return row?.n ?? 0;
  },

  async budgetOverride(userId: string): Promise<number | null> {
    const row = await queryOne<{ b: number | null }>('SELECT ai_budget_tokens_daily AS b FROM users WHERE id = $1', [
      userId,
    ]);
    return row?.b ?? null;
  },

  async summary(userId: string) {
    return query<{ operation: string; calls: number; tokens: number }>(
      `SELECT operation, count(*)::int AS calls, COALESCE(sum(total_tokens),0)::int AS tokens FROM ai_usage
       WHERE user_id = $1 AND created_at > now() - interval '30 days' GROUP BY operation ORDER BY tokens DESC`,
      [userId]
    );
  },
};
