import { expect, test } from 'bun:test';
import { handleMiss } from '../../src/edge/handler.js';
import type { RouteManifest } from '../../src/types.js';
import { browserAccept, get, manifest } from './fixtures.js';

test('alias-class miss (trailing slash) redirects 301 to the real route', async () => {
  const res = await handleMiss(get('/docs/installation/'), manifest);
  expect(res?.status).toBe(301);
  expect(res?.headers.get('location')).toBe('/docs/installation');
});

test('alias-class miss (.html suffix + case) redirects 301', async () => {
  const res = await handleMiss(get('/docs/Installation.html'), manifest);
  expect(res?.status).toBe(301);
  expect(res?.headers.get('location')).toBe('/docs/installation');
});

test('near-miss typo suggests with markdown body for Accept: text/markdown', async () => {
  const res = await handleMiss(get('/docs/instalation', { accept: 'text/markdown' }), manifest);
  expect(res?.status).toBe(404);
  expect(res?.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
  const body = await res!.text();
  expect(body).toContain('/docs/installation');
  expect(body).toContain('does not exist');
});

test('near-miss typo suggests html for browser Accept', async () => {
  const res = await handleMiss(
    get('/docs/instalation', { accept: browserAccept, 'user-agent': 'Mozilla/5.0' }),
    manifest,
  );
  expect(res?.status).toBe(404);
  expect(res?.headers.get('content-type')).toBe('text/html; charset=utf-8');
  expect(await res!.text()).toContain('<a href="/docs/installation">');
});

test('non-GET/HEAD methods pass (null) — never redirect a POST', async () => {
  const post = new Request('https://docs.example.com/docs/installation/', { method: 'POST' });
  expect(await handleMiss(post, manifest)).toBeNull();
});

test('unicode manifest route miss redirects with an encodable Location', async () => {
  const unicode: RouteManifest = { version: 1, baseUrl: '/', routes: [{ path: '/docs/русский' }] };
  const res = await handleMiss(get('/docs/%D1%80%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9/'), unicode);
  expect(res?.status).toBe(301);
  expect(res?.headers.get('location')).toBe('/docs/%D1%80%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9');
});

test('encoded request for an existing unicode route passes instead of self-redirecting', async () => {
  const unicode: RouteManifest = { version: 1, baseUrl: '/', routes: [{ path: '/docs/русский' }] };
  expect(await handleMiss(get('/docs/%D1%80%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9'), unicode)).toBeNull();
});

test('unrelated path passes (null)', async () => {
  const res = await handleMiss(get('/zzz/qqq-xyz'), manifest);
  expect(res).toBeNull();
});

test('exact existing path returns null instead of self-redirect', async () => {
  const res = await handleMiss(get('/docs/installation'), manifest);
  expect(res).toBeNull();
});

test('empty manifest passes on everything', async () => {
  const empty: RouteManifest = { version: 1, baseUrl: '/', routes: [] };
  const res = await handleMiss(get('/docs/installation'), empty);
  expect(res).toBeNull();
});

test('invalid manifest version throws descriptively', async () => {
  const bad = { version: 2, baseUrl: '/', routes: [] } as unknown as RouteManifest;
  expect(handleMiss(get('/x'), bad)).rejects.toThrow('unsupported manifest version');
});

test('non-array routes throws descriptively', async () => {
  const bad = { version: 1, baseUrl: '/', routes: 'nope' } as unknown as RouteManifest;
  expect(handleMiss(get('/x'), bad)).rejects.toThrow('routes must be an array');
});
