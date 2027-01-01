import { query } from '../db/pool.js';
import { mapRows } from '../db/mappers.js';

export interface ActiveTripJob {
  tripId: string;
  tripName: string;
  importing: boolean;
  total: number;
  processing: number;
  analyzing: number;
  analyzed: number;
}

export interface RecentRun {
  id: string;
  tripId: string;
  tripName: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  completedAt: string | null;
  ideas: number;
}

/**
 * What is running for this user right now, for the app-wide jobs indicator: trips still importing,
 * processing or analyzing, and strategist runs that are active or finished in the last 15 minutes
 * (so the client can announce "your ideas are ready" even after navigating away).
 */
export async function jobsFor(userId: string): Promise<{ trips: ActiveTripJob[]; runs: RecentRun[] }> {
  const [trips, runs] = await Promise.all([
    query(
      `SELECT * FROM (
         SELECT t.id AS trip_id, t.name AS trip_name,
                EXISTS (SELECT 1 FROM media_sources s WHERE s.trip_id = t.id AND s.status = 'importing') AS importing,
                count(m.id) FILTER (WHERE m.status <> 'duplicate')::int AS total,
                count(m.id) FILTER (WHERE m.status IN ('pending', 'processing'))::int AS processing,
                count(m.id) FILTER (WHERE m.status = 'ready' AND m.analysis_status IN ('queued', 'analyzing'))::int AS analyzing,
                count(m.id) FILTER (WHERE m.analysis_status = 'analyzed')::int AS analyzed
         FROM trips t LEFT JOIN media_items m ON m.trip_id = t.id
         WHERE t.user_id = $1
         GROUP BY t.id
       ) x WHERE importing OR processing > 0 OR analyzing > 0
       ORDER BY trip_name`,
      [userId]
    ),
    query(
      `SELECT r.id, r.trip_id, t.name AS trip_name, r.status, r.completed_at,
              (SELECT count(*)::int FROM content_ideas i WHERE i.run_id = r.id) AS ideas
       FROM strategist_runs r JOIN trips t ON t.id = r.trip_id
       WHERE r.user_id = $1 AND (r.status IN ('queued', 'running') OR r.completed_at > now() - interval '15 minutes')
       ORDER BY r.created_at DESC LIMIT 10`,
      [userId]
    ),
  ]);
  return { trips: mapRows<ActiveTripJob>(trips), runs: mapRows<RecentRun>(runs) };
}
