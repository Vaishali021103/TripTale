import { env } from '../config/env.js';
import { usageRepo } from '../db/repos/usage.js';
import { childLogger } from '../lib/logger.js';
import { AppError } from '../utils/AppError.js';
import type { AIProvider, AIResult } from './AIProvider.js';
import { GeminiProvider } from './providers/GeminiProvider.js';
import { MockProvider } from './providers/MockProvider.js';

const log = childLogger('ai');
let provider: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (!provider) {
    provider = env.geminiConfigured
      ? new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL, env.GEMINI_EMBEDDING_MODEL, env.strategistModel)
      : new MockProvider();
    log.info({ provider: provider.name, model: provider.model }, 'AI provider initialized');
  }
  return provider;
}

/** Test hook */
export function setAIProvider(p: AIProvider | null) {
  provider = p;
}

export class BudgetExceededError extends AppError {
  constructor(used: number, budget: number) {
    super(
      `Daily AI budget reached (${used.toLocaleString()} / ${budget.toLocaleString()} tokens). Processing will resume once usage drops below the limit.`,
      429,
      'AI_BUDGET_EXCEEDED'
    );
  }
}

export interface MeterContext {
  userId: string;
  tripId: string | null;
  operation: string;
}

/** Enforces the per-user daily token budget, then records usage of the call. */
export async function metered<T>(ctx: MeterContext, call: (p: AIProvider) => Promise<AIResult<T>>): Promise<AIResult<T>> {
  const p = getAIProvider();
  if (!p.isMock) {
    const budget = (await usageRepo.budgetOverride(ctx.userId)) ?? env.AI_DAILY_TOKEN_BUDGET;
    const used = await usageRepo.tokensLast24h(ctx.userId);
    if (budget > 0 && used >= budget) throw new BudgetExceededError(used, budget);
  }
  const res = await call(p);
  await usageRepo.record({
    userId: ctx.userId,
    tripId: ctx.tripId,
    operation: ctx.operation,
    provider: p.name,
    model: res.model,
    ...res.usage,
  });
  return res;
}
