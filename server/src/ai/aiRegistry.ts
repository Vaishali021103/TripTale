import { env } from '../config/env.js';
import type { IAIProvider } from './AIProvider.js';
import { GeminiAIProvider } from './providers/GeminiAIProvider.js';
import { MockAIProvider } from './providers/MockAIProvider.js';

let cachedProvider: IAIProvider | null = null;

export function getAIProvider(): IAIProvider {
  if (cachedProvider) return cachedProvider;

  if (env.geminiApiKey) {
    console.log(`[AI] Initializing GeminiAIProvider (model: ${env.geminiModel})`);
    cachedProvider = new GeminiAIProvider(env.geminiApiKey, env.geminiModel);
  } else {
    console.warn('[AI] GEMINI_API_KEY not configured. Initializing isolated MockAIProvider.');
    cachedProvider = new MockAIProvider();
  }

  return cachedProvider;
}
