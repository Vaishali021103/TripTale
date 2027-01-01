import { describe, expect, it } from 'vitest';
import { PhotoAnalysisSchema, StrategistOutputSchema, VideoAnalysisSchema, fitToSchema, toModelSchema } from '../../src/ai/schemas.js';
import { safeReturnPath } from '../../src/http/util.js';
import { redactUrl } from '../../src/app.js';
import { classifyGooglePhotosUrl, parseDurationMs } from '../../src/integrations/google/photosPicker.js';
import { InstagramGraphProvider } from '../../src/trends/InstagramGraphProvider.js';
import { decryptSecret, encryptSecret, pkceChallenge } from '../../src/lib/crypto.js';
import { freshnessOf } from '../../src/trends/trendService.js';

describe('Google Photos URL classification', () => {
  it.each([
    ['https://photos.app.goo.gl/AbC123xyz', 'short_share_link'],
    ['https://photos.google.com/share/AF1QipXYZ?key=abc', 'shared_album'],
    ['https://photos.google.com/u/1/album/AF1Qip123', 'album'],
    ['https://photos.google.com/photo/AF1Qip123', 'photo'],
  ])('recognizes %s', (url, kind) => {
    const r = classifyGooglePhotosUrl(url);
    expect(r.valid).toBe(true);
    expect(r.kind).toBe(kind);
    expect(r.normalized).not.toContain('?key='); // share keys are not stored
  });

  it.each(['http://photos.app.goo.gl/abc', 'https://evil.com/photos.google.com/share/x', 'not a url', 'https://photos.google.com/'])(
    'rejects %s',
    (url) => expect(classifyGooglePhotosUrl(url).valid).toBe(false)
  );
});

describe('token encryption', () => {
  it('round-trips and is non-deterministic', () => {
    const a = encryptSecret('ya29.secret');
    expect(a).not.toContain('ya29');
    expect(encryptSecret('ya29.secret')).not.toBe(a);
    expect(decryptSecret(a)).toBe('ya29.secret');
  });

  it('detects tampering', () => {
    const parts = encryptSecret('refresh-token').split('.');
    parts[3] = Buffer.from('tampered').toString('base64url');
    expect(() => decryptSecret(parts.join('.'))).toThrow();
  });

  it('computes RFC 7636 S256 challenges', () => {
    // Test vector from RFC 7636 Appendix B
    expect(pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
});

describe('misc helpers', () => {
  it('only allows relative return paths (no open redirects)', () => {
    expect(safeReturnPath('/trips/1')).toBe('/trips/1');
    expect(safeReturnPath('//evil.com')).toBe('/dashboard');
    expect(safeReturnPath('https://evil.com')).toBe('/dashboard');
    expect(safeReturnPath('/\\evil.com')).toBe('/dashboard');
  });

  it('redacts OAuth codes and state from logged URLs', () => {
    const url = redactUrl('/api/auth/google/callback?state=abc123&iss=https://accounts.google.com&code=4/0AUn6Hd&scope=email');
    expect(url).toBe('/api/auth/google/callback?state=[redacted]&iss=https://accounts.google.com&code=[redacted]&scope=email');
    expect(redactUrl('/api/trips?tripId=1')).toBe('/api/trips?tripId=1');
  });

  it('parses picker durations', () => {
    expect(parseDurationMs('3.5s')).toBe(3500);
    expect(parseDurationMs(undefined)).toBeNull();
  });

  it('classifies trend freshness', () => {
    const now = Date.parse('2026-11-29T00:00:00Z');
    const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();
    expect(freshnessOf({ kind: 'verified', lastVerifiedAt: daysAgo(3) }, now)).toBe('fresh');
    expect(freshnessOf({ kind: 'verified', lastVerifiedAt: daysAgo(30) }, now)).toBe('aging');
    expect(freshnessOf({ kind: 'verified', lastVerifiedAt: daysAgo(90) }, now)).toBe('stale');
    expect(freshnessOf({ kind: 'verified', lastVerifiedAt: null }, now)).toBe('stale');
    expect(freshnessOf({ kind: 'evergreen', lastVerifiedAt: null }, now)).toBe('evergreen');
  });

  it('picks a small, destination-based hashtag set (Meta allows 30 per week)', () => {
    const tags = InstagramGraphProvider.hashtagsFor({ destination: 'Switzerland, Europe', themes: ['mountain'] });
    expect(tags).toEqual(['switzerland', 'switzerlandtravel', 'travelreels', 'switzerlandmountain']);
  });
});

describe('model output schemas', () => {
  it('produce JSON Schema for structured output', () => {
    const s = toModelSchema(VideoAnalysisSchema) as { type: string; properties: Record<string, unknown> };
    expect(s.type).toBe('object');
    expect(s.properties).toHaveProperty('segments');
    expect(s).not.toHaveProperty('$schema');
  });

  it('send no size/range constraints to the model (Gemini rejects schemas with too many states)', () => {
    const json = JSON.stringify([VideoAnalysisSchema, StrategistOutputSchema].map(toModelSchema));
    for (const k of ['maxItems', 'maxLength', 'minimum', 'maximum', 'additionalProperties']) expect(json).not.toContain(`"${k}"`);
    expect(json).toContain('"enum"'); // categories are still constrained
  });

  it('fit near-miss model output to the limits instead of rejecting it', () => {
    const raw = {
      description: 'x'.repeat(5000),
      category: 'mountain',
      tags: Array.from({ length: 40 }, (_, i) => `t${i}`),
      environment: 'alpine', activities: [], objects: [], people: { present: false, count: 'none' },
      location: { name: null, confidence: 1.7, basis: 'none', evidence: null },
      lighting: 'soft', composition: 'rule of thirds', visual_quality: 'high',
      aesthetic_score: 140, opening_shot_score: -5, interesting_details: [], content_potential: [],
      storytelling_opportunities: [], caption_ideas: [], pov_ideas: [], themes: [],
      instagram: { hook_strength: 50, subject_box: null, text_space: 'top', emotion: 'calm', format_fit: [] },
    };
    const parsed = PhotoAnalysisSchema.parse(fitToSchema(PhotoAnalysisSchema, raw));
    expect(parsed.description).toHaveLength(600);
    expect(parsed.tags).toHaveLength(12);
    expect([parsed.aesthetic_score, parsed.opening_shot_score, parsed.location.confidence]).toEqual([100, 0, 1]);
  });

  it('reject strategist output with unknown categories', () => {
    const bad = StrategistOutputSchema.safeParse({ summary: 's', ideas: [{ category: 'viral_hack' }], content_gaps: [], hidden_gems: [] });
    expect(bad.success).toBe(false);
  });
});

describe('row mapper', async () => {
  const { camel } = await import('../../src/db/mappers.js');
  it('camel-cases digit segments so crop scores reach the client', () => {
    expect(camel('crop_9x16')).toBe('crop9x16');
    expect(camel('crop_4x5')).toBe('crop4x5');
    expect(camel('hook_strength')).toBe('hookStrength');
  });
});
