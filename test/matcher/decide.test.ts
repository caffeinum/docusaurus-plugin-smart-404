import { expect, test } from 'bun:test';
import type { RouteManifest } from '../../src/matcher/index.js';
import { decide, matchPath, resolveMatcherOptions } from '../../src/matcher/index.js';

function manifest(paths: string[]): RouteManifest {
  return { version: 1, baseUrl: '/', routes: paths.map((path) => ({ path })) };
}

test('alias-class: trailing slash difference redirects 301 with score 1', () => {
  expect(decide('/docs/intro/', manifest(['/docs/intro']))).toEqual({
    kind: 'redirect',
    to: '/docs/intro',
    status: 301,
    score: 1,
  });
});

test('alias-class: casing, duplicate slashes, /index', () => {
  const m = manifest(['/docs/intro']);
  for (const miss of ['/Docs/Intro', '//docs///intro', '/docs/intro/index.html']) {
    expect(decide(miss, m)).toEqual({ kind: 'redirect', to: '/docs/intro', status: 301, score: 1 });
  }
});

test('.md/.mdx miss redirects 302, not 301 — the site may later serve real markdown there', () => {
  const m = manifest(['/docs/intro']);
  for (const miss of ['/docs/intro.md', '/docs/intro.mdx', '/docs/intro%2Emd']) {
    expect(decide(miss, m)).toEqual({ kind: 'redirect', to: '/docs/intro', status: 302, score: 1 });
  }
});

test('alias-class: encoded unicode matches unicode route', () => {
  expect(decide('/docs/Caf%C3%A9', manifest(['/docs/café', '/docs/intro']))).toEqual({
    kind: 'redirect',
    to: '/docs/café',
    status: 301,
    score: 1,
  });
});

test('alias-class: root variants redirect to root route', () => {
  expect(decide('/index.html', manifest(['/', '/docs/intro']))).toEqual({
    kind: 'redirect',
    to: '/',
    status: 301,
    score: 1,
  });
});

test('exact same path in manifest passes instead of self-redirecting', () => {
  expect(decide('/docs/intro', manifest(['/docs/intro']))).toEqual({ kind: 'pass' });
});

test('fuzzy near-miss redirects 302 (never 301) with its score', () => {
  const decision = decide('/docs/api_reference', manifest(['/docs/api-reference', '/pricing']));
  if (decision.kind !== 'redirect') throw new Error(`expected redirect, got ${decision.kind}`);
  expect(decision.status).toBe(302);
  expect(decision.to).toBe('/docs/api-reference');
  expect(decision.score).toBeGreaterThan(0.9);
  expect(decision.score).toBeLessThan(1);
});

test('deeply nested near-miss still resolves', () => {
  const decision = decide(
    '/docs/guides/advanced/deployment_guide',
    manifest(['/docs/guides/advanced/deployment-guide', '/docs/guides/basic/setup']),
  );
  expect(decision).toMatchObject({ kind: 'redirect', status: 302, to: '/docs/guides/advanced/deployment-guide' });
});

test('minGap gating: clear winner redirects, raised minGap demotes to suggest', () => {
  const m = manifest(['/docs/api-reference', '/docs/api-reference-v2']);
  expect(decide('/docs/api_reference', m)).toMatchObject({ kind: 'redirect', status: 302 });
  const demoted = decide('/docs/api_reference', m, { minGap: 0.3 });
  if (demoted.kind !== 'suggest') throw new Error(`expected suggest, got ${demoted.kind}`);
  expect(demoted.candidates[0]!.path).toBe('/docs/api-reference');
});

test('tie at the top suggests instead of redirecting', () => {
  const decision = decide('/foo-bar', manifest(['/docs/foo-bar', '/blog/foo-bar']));
  if (decision.kind !== 'suggest') throw new Error(`expected suggest, got ${decision.kind}`);
  expect(decision.candidates.map((c) => c.path)).toEqual(['/blog/foo-bar', '/docs/foo-bar']);
  expect(decision.candidates[0]!.score).toBeCloseTo(decision.candidates[1]!.score, 10);
});

test('duplicate manifest route does not self-tie the gap check or duplicate suggestions', () => {
  const dup = manifest(['/docs/installation', '/docs/installation']);
  expect(decide('/docs-installation', dup)).toMatchObject({
    kind: 'redirect',
    status: 302,
    to: '/docs/installation',
  });

  const suggested = decide('/docs-installation', dup, { redirectThreshold: 0.99 });
  if (suggested.kind !== 'suggest') throw new Error(`expected suggest, got ${suggested.kind}`);
  expect(suggested.candidates.map((c) => c.path)).toEqual(['/docs/installation']);
});

test('single decent candidate: no runner-up means gap never blocks', () => {
  const decision = decide('/foo-bar', manifest(['/docs/foo-bar']));
  expect(decision).toMatchObject({ kind: 'redirect', status: 302, to: '/docs/foo-bar' });
});

test('mid scores suggest, filtered by suggestThreshold and capped by maxSuggestions', () => {
  const m = manifest([
    '/docs/setup-guide-mac',
    '/docs/setup-guide-linux',
    '/docs/setup-guide-windows',
    '/pricing',
  ]);
  const decision = decide('/docs/setup-guide', m);
  if (decision.kind !== 'suggest') throw new Error(`expected suggest, got ${decision.kind}`);
  expect(decision.candidates.map((c) => c.path)).toEqual([
    '/docs/setup-guide-mac',
    '/docs/setup-guide-linux',
    '/docs/setup-guide-windows',
  ]);

  const capped = decide('/docs/setup-guide', m, { maxSuggestions: 2 });
  if (capped.kind !== 'suggest') throw new Error(`expected suggest, got ${capped.kind}`);
  expect(capped.candidates.map((c) => c.path)).toEqual([
    '/docs/setup-guide-mac',
    '/docs/setup-guide-linux',
  ]);
});

test('raised redirectThreshold demotes a would-be redirect to suggest', () => {
  const decision = decide('/docs/api_reference', manifest(['/docs/api-reference']), {
    redirectThreshold: 0.99,
  });
  expect(decision.kind).toBe('suggest');
});

test('raised suggestThreshold demotes a would-be suggest to pass', () => {
  const decision = decide('/docs/setup-guide', manifest(['/docs/setup-guide-mac']), {
    redirectThreshold: 0.9,
    suggestThreshold: 0.99,
  });
  expect(decision).toEqual({ kind: 'pass' });
});

test('unrelated miss passes', () => {
  expect(decide('/zzz/qqq', manifest(['/docs/intro', '/pricing']))).toEqual({ kind: 'pass' });
});

test('empty manifest passes', () => {
  expect(decide('/docs/intro', manifest([]))).toEqual({ kind: 'pass' });
});

test('spec example: hallucinated deep path suggests parent section at a lowered threshold', () => {
  const m = manifest(['/models', '/docs/getting-started']);
  // best fuzzy score here is 0.36, under the default 0.4 suggestThreshold
  expect(decide('/docs/getting-started/model-providers', m)).toEqual({ kind: 'pass' });
  const decision = decide('/docs/getting-started/model-providers', m, { suggestThreshold: 0.3 });
  if (decision.kind !== 'suggest') throw new Error(`expected suggest, got ${decision.kind}`);
  expect(decision.candidates[0]!.path).toBe('/docs/getting-started');
});

test('invalid options throw descriptive errors', () => {
  const m = manifest(['/docs/intro']);
  expect(() => decide('/x', m, { redirectThreshold: 1.5 })).toThrow(
    /redirectThreshold must be a number in \[0, 1\]/,
  );
  expect(() => decide('/x', m, { suggestThreshold: -0.1 })).toThrow(/suggestThreshold/);
  expect(() => decide('/x', m, { minGap: Number.NaN })).toThrow(/minGap/);
  expect(() => decide('/x', m, { maxSuggestions: 0 })).toThrow(/positive integer/);
});

test('resolveMatcherOptions applies documented defaults', () => {
  expect(resolveMatcherOptions()).toEqual({
    redirectThreshold: 0.75,
    suggestThreshold: 0.4,
    minGap: 0.1,
    maxSuggestions: 5,
  });
});

test('matchPath is a convenience wrapper over decide', () => {
  const m = manifest(['/docs/intro']);
  expect(matchPath('/docs/intro/', m)).toEqual(decide('/docs/intro/', m));
});

test('suggest candidates carry titles from the manifest', () => {
  const m: RouteManifest = {
    version: 1,
    baseUrl: '/',
    routes: [{ path: '/docs/foo-bar', title: 'Foo Bar' }, { path: '/blog/foo-bar' }],
  };
  const decision = decide('/foo-bar', m);
  if (decision.kind !== 'suggest') throw new Error(`expected suggest, got ${decision.kind}`);
  expect(decision.candidates.find((c) => c.path === '/docs/foo-bar')!.title).toBe('Foo Bar');
});
