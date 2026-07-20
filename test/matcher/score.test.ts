import { expect, test } from 'bun:test';
import { levenshtein, score, scoreCandidates } from '../../src/matcher/index.js';

test('levenshtein basics', () => {
  expect(levenshtein('', '')).toBe(0);
  expect(levenshtein('abc', '')).toBe(3);
  expect(levenshtein('', 'abc')).toBe(3);
  expect(levenshtein('kitten', 'sitting')).toBe(3);
  expect(levenshtein('flaw', 'lawn')).toBe(2);
  expect(levenshtein('same', 'same')).toBe(0);
});

test('identical paths score 1', () => {
  expect(score('/docs/intro', '/docs/intro')).toBe(1);
});

test('normalization-equivalent paths score 1', () => {
  expect(score('/Docs/Intro/', '/docs/intro')).toBe(1);
});

test('token overlap plus close last segment scores high', () => {
  expect(score('/docs/api_reference', '/docs/api-reference')).toBeGreaterThan(0.9);
});

test('unrelated paths score low', () => {
  expect(score('/pricing', '/docs/getting-started')).toBeLessThan(0.2);
});

test('score is weighted 0.6 jaccard + 0.4 last-segment similarity', () => {
  // tokens {docs,foo,bar} vs {foo,bar}: jaccard 2/3; last segments equal: similarity 1
  expect(score('/foo-bar', '/docs/foo-bar')).toBeCloseTo(0.6 * (2 / 3) + 0.4 * 1, 10);
});

test('scoreCandidates sorts by score desc with path tiebreak, keeps titles', () => {
  const ranked = scoreCandidates('/foo-bar', [
    { path: '/docs/foo-bar', title: 'Foo Bar' },
    { path: '/unrelated' },
    { path: '/blog/foo-bar' },
  ]);
  expect(ranked.map((c) => c.path)).toEqual(['/blog/foo-bar', '/docs/foo-bar', '/unrelated']);
  expect(ranked[0]!.score).toBeCloseTo(ranked[1]!.score, 10);
  expect(ranked[1]!.title).toBe('Foo Bar');
  expect(ranked[0]!.title).toBeUndefined();
});

test('scoreCandidates on empty routes returns empty array', () => {
  expect(scoreCandidates('/anything', [])).toEqual([]);
});
