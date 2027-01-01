import { describe, expect, it } from 'vitest';
import { applyPreferences } from '../../src/strategist/strategistService.js';

const idea = (format: string, category: string, title = 'x') => ({ raw: { format, category, title, concept: '', caption: '' } as never });

describe('applyPreferences', () => {
  it('drops avoided topics and learned categories as hard rules', () => {
    const r = applyPreferences([idea('reel', 'food', 'Street food crawl'), idea('reel', 'funny'), idea('reel', 'cinematic')], { formats: [], avoidTopics: ['street food'] }, ['funny']);
    expect(r.kept).toHaveLength(1);
    expect(r.removed).toBe(2);
  });

  it('keeps only preferred formats, relaxing that rule when it would leave nothing', () => {
    const ideas = [idea('reel', 'a'), idea('story', 'b')];
    expect(applyPreferences(ideas, { formats: ['reel'], avoidTopics: [] }, []).kept).toHaveLength(1);
    expect(applyPreferences(ideas, { formats: ['carousel'], avoidTopics: [] }, []).kept).toHaveLength(2);
  });
});
