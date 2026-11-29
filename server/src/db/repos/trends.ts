import type { Trend, TrendKind } from '../../types/domain.js';
import { mapRow, mapRows } from '../mappers.js';
import { query, queryOne } from '../pool.js';

export type NewTrend = Omit<Trend, 'id' | 'discoveredAt' | 'lastVerifiedAt'> & {
  discoveredAt?: string;
  lastVerifiedAt?: string | null;
};

export const trendsRepo = {
  /** Trends visible to a user: global rows + the user's own. */
  async listVisible(userId: string, f: { kind?: TrendKind; category?: string; q?: string } = {}): Promise<Trend[]> {
    const where = ['(user_id IS NULL OR user_id = $1)'];
    const params: unknown[] = [userId];
    if (f.kind) {
      params.push(f.kind);
      where.push(`kind = $${params.length}`);
    }
    if (f.category) {
      params.push(f.category);
      where.push(`category = $${params.length}`);
    }
    if (f.q) {
      params.push(`%${f.q}%`);
      where.push(`(title ILIKE $${params.length} OR description ILIKE $${params.length})`);
    }
    const rows = await query(
      `SELECT * FROM trends WHERE ${where.join(' AND ')}
       ORDER BY CASE kind WHEN 'verified' THEN 0 WHEN 'evergreen' THEN 1 ELSE 2 END,
         last_verified_at DESC NULLS LAST, title`,
      params
    );
    return mapRows<Trend>(rows);
  },

  async getMany(ids: string[]): Promise<Trend[]> {
    if (!ids.length) return [];
    return mapRows<Trend>(await query('SELECT * FROM trends WHERE id = ANY($1)', [ids]));
  },

  async upsertBySlug(t: NewTrend): Promise<Trend> {
    const row = await queryOne(
      `INSERT INTO trends (user_id, kind, slug, title, description, category, format, hook_examples, structure,
         destinations, tags, source_provider, source_url, evidence, discovered_at, last_verified_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,COALESCE($15, now()),$16)
       ON CONFLICT (source_provider, slug) WHERE slug IS NOT NULL DO UPDATE SET
         title = EXCLUDED.title, description = EXCLUDED.description, category = EXCLUDED.category,
         format = EXCLUDED.format, hook_examples = EXCLUDED.hook_examples, structure = EXCLUDED.structure,
         destinations = EXCLUDED.destinations, tags = EXCLUDED.tags, source_url = EXCLUDED.source_url,
         evidence = EXCLUDED.evidence, last_verified_at = EXCLUDED.last_verified_at, updated_at = now()
       RETURNING *`,
      [
        t.userId,
        t.kind,
        t.slug,
        t.title,
        t.description,
        t.category,
        t.format,
        t.hookExamples,
        t.structure,
        t.destinations,
        t.tags,
        t.sourceProvider,
        t.sourceUrl,
        t.evidence,
        t.discoveredAt ?? null,
        t.lastVerifiedAt ?? null,
      ]
    );
    return mapRow<Trend>(row!);
  },

  async createForUser(t: NewTrend): Promise<Trend> {
    const row = await queryOne(
      `INSERT INTO trends (user_id, kind, title, description, category, format, hook_examples, structure,
         destinations, tags, source_provider, source_url, evidence, last_verified_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [
        t.userId,
        t.kind,
        t.title,
        t.description,
        t.category,
        t.format,
        t.hookExamples,
        t.structure,
        t.destinations,
        t.tags,
        t.sourceProvider,
        t.sourceUrl,
        t.evidence,
        t.lastVerifiedAt ?? null,
      ]
    );
    return mapRow<Trend>(row!);
  },

  async markVerified(id: string, userId: string): Promise<boolean> {
    const rows = await query(
      "UPDATE trends SET last_verified_at = now(), updated_at = now() WHERE id = $1 AND user_id = $2 AND kind = 'verified' RETURNING id",
      [id, userId]
    );
    return rows.length > 0;
  },

  async deleteOwned(id: string, userId: string): Promise<boolean> {
    const rows = await query('DELETE FROM trends WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
    return rows.length > 0;
  },
};
