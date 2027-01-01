const OMIT = new Set(['search_tsv', 'embedding', 'search_document', 'access_token_enc', 'refresh_token_enc']);

/** snake_case → camelCase, including digit segments: crop_9x16 → crop9x16 (what the client types expect). */
export function camel(key: string): string {
  return key.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

/** Converts a pg row to a camelCase domain object (Dates → ISO strings, internal columns dropped). */
export function mapRow<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (OMIT.has(k)) continue;
    out[camel(k)] = v instanceof Date ? v.toISOString() : v;
  }
  return out as T;
}

export function mapRows<T>(rows: Record<string, unknown>[]): T[] {
  return rows.map((r) => mapRow<T>(r));
}
