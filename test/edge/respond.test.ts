import { expect, test } from 'bun:test';
import { respond } from '../../src/edge/respond.js';
import { browserAccept, get } from './fixtures.js';

const candidates = [
  { path: '/docs/installation', title: 'Installation', score: 0.8 },
  { path: '/docs/configuration', score: 0.5 },
];

test('pass decision returns null', () => {
  expect(respond(get('/nope'), { kind: 'pass' })).toBeNull();
});

test('redirect decision returns 301 with Location', () => {
  const res = respond(get('/docs/installation/'), {
    kind: 'redirect',
    to: '/docs/installation',
    status: 301,
    score: 1,
  });
  expect(res?.status).toBe(301);
  expect(res?.headers.get('location')).toBe('/docs/installation');
});

test('redirect decision returns 302 with Location', () => {
  const res = respond(get('/docs/instal'), {
    kind: 'redirect',
    to: '/docs/installation',
    status: 302,
    score: 0.9,
  });
  expect(res?.status).toBe(302);
  expect(res?.headers.get('location')).toBe('/docs/installation');
});

test('suggest with Accept: text/markdown returns markdown 404 listing candidates', async () => {
  const res = respond(get('/docs/instalation', { accept: 'text/markdown' }), {
    kind: 'suggest',
    candidates,
  });
  expect(res?.status).toBe(404);
  expect(res?.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
  const body = await res!.text();
  expect(body).toContain('`/docs/instalation` does not exist');
  expect(body).toContain('- [Installation](/docs/installation)');
  expect(body).toContain('- [/docs/configuration](/docs/configuration)');
});

test('suggest with AI user-agent returns markdown even with browser Accept', async () => {
  const res = respond(
    get('/docs/instalation', { accept: browserAccept, 'user-agent': 'GPTBot/1.0' }),
    { kind: 'suggest', candidates },
  );
  expect(res?.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
});

test('suggest with claude user-agent returns markdown', () => {
  const res = respond(
    get('/docs/instalation', { 'user-agent': 'Claude-User/1.0', accept: '*/*' }),
    { kind: 'suggest', candidates },
  );
  expect(res?.headers.get('content-type')).toBe('text/markdown; charset=utf-8');
});

test('suggest with browser Accept returns semantic html listing links', async () => {
  const res = respond(
    get('/docs/instalation', { accept: browserAccept, 'user-agent': 'Mozilla/5.0 Safari/605.1' }),
    { kind: 'suggest', candidates },
  );
  expect(res?.status).toBe(404);
  expect(res?.headers.get('content-type')).toBe('text/html; charset=utf-8');
  const body = await res!.text();
  expect(body).toContain('<a href="/docs/installation">Installation</a>');
  expect(body).toContain('<code>/docs/instalation</code>');
  expect(body).toContain('<h1>Page not found</h1>');
});

test('html body escapes the requested path', async () => {
  const res = respond(
    get('/docs/%3Cscript%3Ealert(1)%3C/script%3E', { accept: 'text/html' }),
    { kind: 'suggest', candidates },
  );
  const body = await res!.text();
  expect(body).not.toContain('<script>');
  expect(body).toContain('&lt;script&gt;');
});

test('suggest with zero candidates throws loudly', () => {
  expect(() => respond(get('/x'), { kind: 'suggest', candidates: [] })).toThrow(
    'matcher contract violated',
  );
});
