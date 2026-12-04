import type { Trend, TrendKind, TrendStatus } from '../../types/domain.js';
import { mapRow, mapRows } from '../mappers.js';
import { query, queryOne } from '../pool.js';

export type NewTrend = Omit<
  Trend,
  'id' | 'discoveredAt' | 'lastVerifiedAt' | 'status' | 'requirements' | 'audio' | 'exampleUrls' | 'pacing' | 'textPattern' | 'expiresAt' | 'createdBy' | 'reviewedBy' | 'reviewNote'
> & {
  discoveredAt?: string;
  lastVerifiedAt?: string | null;
  status?: TrendStatus;
  requirements?: Record<string, unknown>;
  audio?: Trend['audio'];
  exampleUrls?: string[];
  pacing?: string | null;
  textPattern?: string | null;
  expiresAt?: string | null;
  createdBy?: string | null;
};

/** Columns an admin may edit, keyed by API field name. */
const EDITABLE: Record<string, string> = {
  kind: 'kind',
  title: 'title',
  description: 'description',
  category: 'category',
  format: 'format',
  hookExamples: 'hook_examples',
  structure: 'structure',
  destinations: 'destinations',
  tags: 'tags',
  sourceUrl: 'source_url',
  evidence: 'evidence',
  status: 'status',
  requirements: 'requirements',
  audio: 'audio',
  exampleUrls: 'example_urls',
  pacing: 'pacing',
  textPattern: 'text_pattern',
  expiresAt: 'expires_at',
  reviewNote: 'review_note',
};
const JSON_COLUMNS = new Set(['evidence', 'requirements', 'audio']);

export interface TrendFilter {
  kind?: TrendKind;
  status?: TrendStatus;
  category?: string;
  format?: string;
  q?: string;
}

function where(f: TrendFilter, params: unknown[], base: string[]): string {
  const w = [...base];
  const add = (sql: string, v: unknown) => {
    params.push(v);
    w.push(sql.replaceAll('?', `$${params.length}`));
  };
  if (f.kind) add('kind = ?', f.kind);
  if (f.status) add('status = ?', f.status);
  if (f.category) add('category = ?', f.category);
  if (f.format) add('format = ?', f.format);
  if (f.q) add('(title ILIKE ? OR description ILIKE ?)', `%${f.q}%`);
  return w.length ? `WHERE ${w.join(' AND ')}` : '';
}

const ORDER = `ORDER BY CASE kind WHEN 'verified' THEN 0 WHEN 'evergreen' THEN 1 ELSE 2 END,
  last_verified_at DESC NULLS LAST, title`;

export const trendsRepo = {
  /** What users see: the live library plus their own pending suggestions. */
  async listForUser(userId: string, f: TrendFilter = {}): Promise<Trend[]> {
    const params: unknown[] = [userId];
    const w = where(f, params, ["((status = 'active' AND user_id IS NULL) OR (status = 'suggested' AND user_id = $1))"]);
    return mapRows<Trend>(await query(`SELECT * FROM trends ${w} ${ORDER}`, params));
  },

  /** The live library only (used by the strategist). */
  async listActive(): Promise<Trend[]> {
    return mapRows<Trend>(await query(`SELECT * FROM trends WHERE status = 'active' AND user_id IS NULL ${ORDER}`));
  },

  async listAdmin(f: TrendFilter = {}): Promise<Trend[]> {
    const params: unknown[] = [];
    const w = where(f, params, []);
    return mapRows<Trend>(await query(`SELECT * FROM trends ${w} ${ORDER}`, params));
  },

  async get(id: string): Promise<Trend | null> {
    const row = await queryOne('SELECT * FROM trends WHERE id = $1', [id]);
    return row ? mapRow<Trend>(row) : null;
  },

  async getMany(ids: string[]): Promise<Trend[]> {
    if (!ids.length) return [];
    return mapRows<Trend>(await query('SELECT * FROM trends WHERE id = ANY($1)', [ids]));
  },

  async create(t: NewTrend): Promise<Trend> {
    const row = await queryOne(
      `INSERT INTO trends (user_id, kind, slug, title, description, category, format, hook_examples, structure,
         destinations, tags, source_provider, source_url, evidence, last_verified_at, status, requirements, audio,
         example_urls, pacing, text_pattern, expires_at, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) RETURNING *`,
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
        JSON.stringify(t.evidence ?? {}),
        t.lastVerifiedAt ?? null,
        t.status ?? 'draft',
        JSON.stringify(t.requirements ?? {}),
        t.audio ? JSON.stringify(t.audio) : null,
        t.exampleUrls ?? [],
        t.pacing ?? null,
        t.textPattern ?? null,
        t.expiresAt ?? null,
        t.createdBy ?? null,
      ]
    );
    return mapRow<Trend>(row!);
  },

  /**
   * Seeds a library format. Existing rows keep any admin edits; only formats that were seeded before
   * requirements existed get their requirements/pacing filled in.
   */
  async seedFormat(t: NewTrend): Promise<void> {
    await query(
      `INSERT INTO trends (user_id, kind, slug, title, description, category, format, hook_examples, structure,
         destinations, tags, source_provider, source_url, evidence, status, requirements, audio, pacing, text_pattern)
       VALUES (NULL,$1,$2,$3,$4,$5,$6,$7,$8,'{}',$9,$10,NULL,$11,'active',$12,$13,$14,$15)
       ON CONFLICT (source_provider, slug) WHERE slug IS NOT NULL DO UPDATE SET
         requirements = EXCLUDED.requirements, pacing = EXCLUDED.pacing, text_pattern = EXCLUDED.text_pattern,
         audio = COALESCE(trends.audio, EXCLUDED.audio), updated_at = now()
       WHERE trends.requirements = '{}'::jsonb`,
      [
        t.kind,
        t.slug,
        t.title,
        t.description,
        t.category,
        t.format,
        t.hookExamples,
        t.structure,
        t.tags,
        t.sourceProvider,
        JSON.stringify(t.evidence ?? {}),
        JSON.stringify(t.requirements ?? {}),
        t.audio ? JSON.stringify(t.audio) : null,
        t.pacing ?? null,
        t.textPattern ?? null,
      ]
    );
  },

  async archiveRetiredSeeds(currentSlugs: string[]): Promise<number> {
    const rows = await query(
      `UPDATE trends SET status = 'archived', review_note = 'Retired from the seed library', updated_at = now()
       WHERE source_provider = 'evergreen_dataset' AND status = 'active' AND requirements = '{}'::jsonb
         AND NOT (slug = ANY($1)) RETURNING id`,
      [currentSlugs]
    );
    return rows.length;
  },

  /** Upsert used by automatic providers (e.g. Instagram hashtag observations). */
  async upsertBySlug(t: NewTrend): Promise<Trend> {
    const row = await queryOne(
      `INSERT INTO trends (user_id, kind, slug, title, description, category, format, hook_examples, structure,
         destinations, tags, source_provider, source_url, evidence, discovered_at, last_verified_at, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,COALESCE($15, now()),$16,$17)
       ON CONFLICT (source_provider, slug) WHERE slug IS NOT NULL DO UPDATE SET
         title = EXCLUDED.title, description = EXCLUDED.description, hook_examples = EXCLUDED.hook_examples,
         source_url = EXCLUDED.source_url, evidence = EXCLUDED.evidence, last_verified_at = EXCLUDED.last_verified_at,
         updated_at = now()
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
        JSON.stringify(t.evidence ?? {}),
        t.discoveredAt ?? null,
        t.lastVerifiedAt ?? null,
        t.status ?? 'draft',
      ]
    );
    return mapRow<Trend>(row!);
  },

  async update(id: string, patch: Record<string, unknown>): Promise<Trend | null> {
    const sets: string[] = [];
    const params: unknown[] = [id];
    for (const [key, col] of Object.entries(EDITABLE)) {
      if (!(key in patch)) continue;
      const v = patch[key];
      params.push(JSON_COLUMNS.has(col) && v !== null ? JSON.stringify(v) : v);
      sets.push(`${col} = $${params.length}`);
    }
    if (!sets.length) return this.get(id);
    const row = await queryOne(`UPDATE trends SET ${sets.join(', ')}, updated_at = now() WHERE id = $1 RETURNING *`, params);
    return row ? mapRow<Trend>(row) : null;
  },

  /** Admin confirms a trend is still current: it stays offered for `days` more. */
  async verify(id: string, adminId: string, days: number): Promise<Trend | null> {
    const row = await queryOne(
      `UPDATE trends SET last_verified_at = now(), expires_at = now() + make_interval(days => $3), reviewed_by = $2,
         updated_at = now() WHERE id = $1 RETURNING *`,
      [id, adminId, days]
    );
    return row ? mapRow<Trend>(row) : null;
  },

  /** Approve a user suggestion: it becomes a global draft the admin can finish and publish. */
  async adopt(id: string, adminId: string): Promise<Trend | null> {
    const row = await queryOne(
      `UPDATE trends SET user_id = NULL, status = 'draft', kind = 'verified', reviewed_by = $2, updated_at = now()
       WHERE id = $1 AND status = 'suggested' RETURNING *`,
      [id, adminId]
    );
    return row ? mapRow<Trend>(row) : null;
  },

  async deleteOwnSuggestion(id: string, userId: string): Promise<boolean> {
    const rows = await query("DELETE FROM trends WHERE id = $1 AND user_id = $2 AND status = 'suggested' RETURNING id", [id, userId]);
    return rows.length > 0;
  },

  async counts() {
    return (await queryOne<Record<string, number>>(
      `SELECT count(*) FILTER (WHERE status = 'active')::int AS active,
              count(*) FILTER (WHERE status = 'draft')::int AS draft,
              count(*) FILTER (WHERE status = 'suggested')::int AS suggested,
              count(*) FILTER (WHERE status = 'archived')::int AS archived,
              count(*) FILTER (WHERE status = 'active' AND kind = 'verified' AND (expires_at IS NULL OR expires_at > now()))::int AS live_verified
       FROM trends`
    ))!;
  },
};
