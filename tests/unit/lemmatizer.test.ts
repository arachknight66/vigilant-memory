import { describe, expect, it } from 'vitest';
import { lemmatize } from '../../src/dictionary/lemmatizer';

describe('Morphological Lemmatizer (ADR-010)', () => {
  it('resolves irregular verbs to base form', () => {
    expect(lemmatize('ran')).toBe('run');
    expect(lemmatize('running')).toBe('run');
    expect(lemmatize('went')).toBe('go');
    expect(lemmatize('thought')).toBe('think');
    expect(lemmatize('wrote')).toBe('write');
    expect(lemmatize('spoke')).toBe('speak');
    expect(lemmatize('fell')).toBe('fall');
  });

  it('resolves irregular nouns and plurals to singular form', () => {
    expect(lemmatize('mice')).toBe('mouse');
    expect(lemmatize('children')).toBe('child');
    expect(lemmatize('feet')).toBe('foot');
    expect(lemmatize('teeth')).toBe('tooth');
    expect(lemmatize('criteria')).toBe('criterion');
    expect(lemmatize('better')).toBe('good');
  });

  it('resolves regular morphological inflections', () => {
    expect(lemmatize('philosophies')).toBe('philosophy');
    expect(lemmatize('cities')).toBe('city');
    expect(lemmatize('boxes')).toBe('box');
    expect(lemmatize('watches')).toBe('watch');
    expect(lemmatize('stopped')).toBe('stop');
    expect(lemmatize('walked')).toBe('walk');
    expect(lemmatize('happier')).toBe('happy');
    expect(lemmatize('cats')).toBe('cat');
  });
});
