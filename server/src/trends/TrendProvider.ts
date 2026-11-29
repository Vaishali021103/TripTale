import type { NewTrend } from '../db/repos/trends.js';

export interface TrendQuery {
  destination: string;
  /** Media categories/tags present in the trip, used to choose what to research */
  themes: string[];
}

/**
 * A source of trend observations. Providers return evidence-backed rows; the trend service stores
 * them with discovery/verification dates. New sources (licensed datasets, other official APIs) plug in here.
 */
export interface TrendProvider {
  readonly id: string;
  readonly label: string;
  /** True when credentials/config allow live requests */
  isAvailable(): boolean;
  fetch(q: TrendQuery): Promise<NewTrend[]>;
}
