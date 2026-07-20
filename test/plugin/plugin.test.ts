/// <reference types="bun" />
import { test, expect } from 'bun:test';
import { mkdtemp, readFile, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import smart404Plugin, { type Smart404PluginOptions } from '../../src/plugin/index.js';
import type { RouteManifest } from '../../src/types.js';

async function runPostBuild(
  options: Smart404PluginOptions | undefined,
  props: Partial<{ routesPaths: unknown; routes: unknown; outDir: string; baseUrl: string }> = {},
): Promise<string> {
  const outDir = await mkdtemp(join(tmpdir(), 'smart404-'));
  const plugin = smart404Plugin({}, options);
  await plugin.postBuild({
    routesPaths: ['/', '/docs/intro', '*'],
    baseUrl: '/',
    ...props,
    outDir,
  });
  return outDir;
}

async function readManifest(outDir: string, filename = 'route-manifest.json'): Promise<RouteManifest> {
  return JSON.parse(await readFile(join(outDir, filename), 'utf8'));
}

test('plugin has the contracted name', () => {
  expect(smart404Plugin({}, {}).name).toBe('docusaurus-plugin-smart-404');
});

test('writes manifest with version, baseUrl, and routes', async () => {
  const outDir = await runPostBuild(undefined, {
    routesPaths: ['/', '/docs/intro', '/blog'],
    baseUrl: '/base/',
  });
  const manifest = await readManifest(outDir);
  expect(manifest.version).toBe(1);
  expect(manifest.baseUrl).toBe('/base/');
  expect(manifest.routes).toEqual([{ path: '/' }, { path: '/docs/intro' }, { path: '/blog' }]);
});

test('excludes the 404 wildcard route', async () => {
  const outDir = await runPostBuild(undefined, { routesPaths: ['/', '*', '/docs/intro'] });
  const manifest = await readManifest(outDir);
  expect(manifest.routes.map((r) => r.path)).toEqual(['/', '/docs/intro']);
});

test('excludes the 404 page path (baseUrl-prefixed) so it never becomes a redirect target', async () => {
  const outDir = await runPostBuild(undefined, {
    routesPaths: ['/', '/404.html', '/base/404.html', '/404', '/docs/intro'],
  });
  const manifest = await readManifest(outDir);
  expect(manifest.routes.map((r) => r.path)).toEqual(['/', '/docs/intro']);
});

test('exclude globs filter routes (* is segment-local, ** crosses segments)', async () => {
  const outDir = await runPostBuild(
    { exclude: ['/internal/**', '/docs/*/draft'] },
    {
      routesPaths: [
        '/',
        '/internal/a',
        '/internal/a/b',
        '/docs/v1/draft',
        '/docs/v1/nested/draft',
        '/docs/intro',
      ],
    },
  );
  const manifest = await readManifest(outDir);
  expect(manifest.routes.map((r) => r.path)).toEqual(['/', '/docs/v1/nested/draft', '/docs/intro']);
});

test('harvests titles from the routes tree with optional chaining', async () => {
  const outDir = await runPostBuild(undefined, {
    routesPaths: ['/', '/docs/intro', '/docs/advanced', '/plain'],
    routes: [
      { path: '/', props: { title: 'Home' } },
      {
        path: '/docs',
        routes: [
          { path: '/docs/intro', metadata: { title: 'Introduction' } },
          { path: '/docs/advanced', context: { data: { title: 'Advanced Guide' } } },
        ],
      },
      { path: '/plain' },
      { path: '/broken', props: { title: 42 } },
      null,
    ],
  });
  const manifest = await readManifest(outDir);
  expect(manifest.routes).toEqual([
    { path: '/', title: 'Home' },
    { path: '/docs/intro', title: 'Introduction' },
    { path: '/docs/advanced', title: 'Advanced Guide' },
    { path: '/plain' },
  ]);
});

test('title lookup tolerates trailing-slash mismatch between routesPaths and routes tree', async () => {
  const outDir = await runPostBuild(undefined, {
    routesPaths: ['/docs/intro/'],
    routes: [{ path: '/docs/intro', props: { title: 'Introduction' } }],
  });
  const manifest = await readManifest(outDir);
  expect(manifest.routes).toEqual([{ path: '/docs/intro/', title: 'Introduction' }]);
});

test('respects custom filename', async () => {
  const outDir = await runPostBuild({ filename: 'routes.json' });
  const manifest = await readManifest(outDir, 'routes.json');
  expect(manifest.version).toBe(1);
});

test('emitRedirectsFile writes _redirects from aliases', async () => {
  const outDir = await runPostBuild({
    emitRedirectsFile: true,
    aliases: { '/old-docs': '/docs/intro', '/legacy': '/blog' },
  });
  const redirects = await readFile(join(outDir, '_redirects'), 'utf8');
  expect(redirects).toBe('/old-docs /docs/intro 301\n/legacy /blog 301\n');
});

test('emitRedirectsFile appends to a pre-existing _redirects instead of clobbering it', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'smart404-'));
  const userRules = '/api/* https://backend.example.com/:splat 200\n';
  await writeFile(join(outDir, '_redirects'), userRules);

  const plugin = smart404Plugin({}, { emitRedirectsFile: true, aliases: { '/old': '/new' } });
  await plugin.postBuild({ routesPaths: ['/'], baseUrl: '/', outDir });

  const redirects = await readFile(join(outDir, '_redirects'), 'utf8');
  expect(redirects.startsWith(userRules)).toBe(true);
  expect(redirects).toContain('# docusaurus-plugin-smart-404 aliases');
  expect(redirects.endsWith('/old /new 301\n')).toBe(true);
});

test('no _redirects file when emitRedirectsFile is not set', async () => {
  const outDir = await runPostBuild({ aliases: { '/old': '/new' } });
  await expect(access(join(outDir, '_redirects'))).rejects.toThrow();
});

test('throws on unknown option key', () => {
  expect(() => smart404Plugin({}, { filenme: 'x.json' } as Smart404PluginOptions)).toThrow(/unknown option "filenme"/);
});

test('throws on empty or path-y filename', () => {
  expect(() => smart404Plugin({}, { filename: '' })).toThrow(/filename must be a non-empty string/);
  expect(() => smart404Plugin({}, { filename: 'sub/dir.json' })).toThrow(/without path separators/);
});

test('throws on non-boolean emitRedirectsFile', () => {
  expect(() => smart404Plugin({}, { emitRedirectsFile: 'yes' as unknown as boolean })).toThrow(
    /emitRedirectsFile must be a boolean/,
  );
});

test('throws when emitRedirectsFile is true without aliases', () => {
  expect(() => smart404Plugin({}, { emitRedirectsFile: true })).toThrow(/aliases is empty/);
  expect(() => smart404Plugin({}, { emitRedirectsFile: true, aliases: {} })).toThrow(/aliases is empty/);
});

test('throws on non-string alias values and non-object aliases', () => {
  expect(() => smart404Plugin({}, { aliases: { '/old': 7 } as unknown as Record<string, string> })).toThrow(
    /must be a string/,
  );
  expect(() => smart404Plugin({}, { aliases: ['/old'] as unknown as Record<string, string> })).toThrow(
    /aliases must be a Record/,
  );
});

test('throws on bad exclude', () => {
  expect(() => smart404Plugin({}, { exclude: ['/ok', ''] })).toThrow(/non-empty glob strings/);
  expect(() => smart404Plugin({}, { exclude: '/nope' as unknown as string[] })).toThrow(/non-empty glob strings/);
});

test('postBuild throws loudly on malformed props', async () => {
  const plugin = smart404Plugin({}, {});
  await expect(plugin.postBuild(null)).rejects.toThrow(/props must be an object/);
  await expect(plugin.postBuild({ outDir: '/tmp/x', baseUrl: '/' })).rejects.toThrow(/routesPaths/);
  await expect(plugin.postBuild({ routesPaths: ['/'], baseUrl: '/' })).rejects.toThrow(/outDir/);
  await expect(plugin.postBuild({ routesPaths: ['/'], outDir: '/tmp/x' })).rejects.toThrow(/baseUrl/);
  await expect(plugin.postBuild({ routesPaths: ['/'], outDir: '/tmp/x', baseUrl: '/', routes: 'nope' })).rejects.toThrow(
    /routes must be an array/,
  );
});
