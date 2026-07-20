import { expect, test } from 'bun:test';
import { withSmart404 } from '../../src/edge/adapters/cloudflare.js';
import { createSmart404EdgeFunction } from '../../src/edge/adapters/netlify.js';
import { createSmart404Middleware } from '../../src/edge/adapters/vercel.js';
import { get, manifest } from './fixtures.js';

const ok = () => new Response('page', { status: 200 });
const notFound = () => new Response('origin 404', { status: 404 });

test('cloudflare: non-404 origin response passes through untouched', async () => {
  const handler = withSmart404(ok, manifest);
  const res = await handler(get('/docs/installation'));
  expect(res.status).toBe(200);
  expect(await res.text()).toBe('page');
});

test('cloudflare: 404 + alias-class miss becomes 301', async () => {
  const handler = withSmart404(notFound, manifest);
  const res = await handler(get('/docs/installation/'));
  expect(res.status).toBe(301);
  expect(res.headers.get('location')).toBe('/docs/installation');
});

test('cloudflare: 404 + unmatchable miss returns the original origin response', async () => {
  const handler = withSmart404(notFound, manifest);
  const res = await handler(get('/zzz/qqq-xyz'));
  expect(res.status).toBe(404);
  expect(await res.text()).toBe('origin 404');
});

test('cloudflare: 404 on a POST falls through to the origin response, never redirects', async () => {
  const handler = withSmart404(notFound, manifest);
  const post = new Request('https://docs.example.com/docs/installation/', { method: 'POST' });
  const res = await handler(post);
  expect(res.status).toBe(404);
});

test('netlify: 404 on a POST falls through to the next() response, never redirects', async () => {
  const edge = createSmart404EdgeFunction(manifest);
  const post = new Request('https://docs.example.com/docs/installation/', { method: 'POST' });
  const res = await edge(post, { next: async () => notFound() });
  expect(res.status).toBe(404);
});

test('netlify: non-404 next() response passes through', async () => {
  const edge = createSmart404EdgeFunction(manifest);
  const res = await edge(get('/docs/installation'), { next: async () => ok() });
  expect(res.status).toBe(200);
});

test('netlify: 404 + alias-class miss becomes 301', async () => {
  const edge = createSmart404EdgeFunction(manifest);
  const res = await edge(get('/docs/installation/'), { next: async () => notFound() });
  expect(res.status).toBe(301);
  expect(res.headers.get('location')).toBe('/docs/installation');
});

test('vercel: alias-class miss returns a 301 Response', async () => {
  const middleware = createSmart404Middleware(manifest);
  const res = await middleware(get('/docs/installation/'));
  expect(res?.status).toBe(301);
});

test('vercel: existing exact route falls through (undefined)', async () => {
  const middleware = createSmart404Middleware(manifest);
  expect(await middleware(get('/docs/installation'))).toBeUndefined();
});

test('vercel: unmatchable path falls through (undefined)', async () => {
  const middleware = createSmart404Middleware(manifest);
  expect(await middleware(get('/zzz/qqq-xyz'))).toBeUndefined();
});

test('vercel: non-GET requests fall through', async () => {
  const middleware = createSmart404Middleware(manifest);
  const post = new Request('https://docs.example.com/docs/installation/', { method: 'POST' });
  expect(await middleware(post)).toBeUndefined();
});
