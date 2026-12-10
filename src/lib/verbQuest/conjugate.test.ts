import { describe, it, expect } from 'vitest';
import { conjugateForm } from './conjugate';
import { VERBS } from '../../data/verbQuest/verbs';
import type { PronounId, Verb } from './types';

function findVerb(infinitive: string): Verb {
  const v = (VERBS as unknown as Verb[]).find((x) => x.infinitive === infinitive);
  if (!v) throw new Error(`verb not found: ${infinitive}`);
  return v;
}

describe('conjugateForm', () => {
  it('kommen + ich → komme', () => {
    expect(conjugateForm(findVerb('kommen'), 'ich')).toBe('komme');
  });

  it('heißen + du → heißt (drop-s)', () => {
    expect(conjugateForm(findVerb('heißen'), 'du')).toBe('heißt');
  });

  it('arbeiten + er → arbeitet (add-e)', () => {
    expect(conjugateForm(findVerb('arbeiten'), 'er')).toBe('arbeitet');
  });

  it('fahren + du → fährst (umlaut-a)', () => {
    expect(conjugateForm(findVerb('fahren'), 'du')).toBe('fährst');
  });

  it('sein + ich → bin (reads from forms)', () => {
    const sein = findVerb('sein');
    expect(sein.forms).toBeDefined();
    expect(conjugateForm(sein, 'ich' as PronounId)).toBe('bin');
  });
});
