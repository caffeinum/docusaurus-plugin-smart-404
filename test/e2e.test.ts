import { expect, test } from 'bun:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import smart404Plugin from '../src/plugin/index.js';
import { handleMiss } from '../src/edge/handler.js';
import type { RouteManifest } from '../src/types.js';

test('e2e: plugin emits manifest, edge handler resolves a hallucinated path', async () => {
  const outDir = await mkdtemp(join(tmpdir(), 'smart404-e2e-'));
  try {
    const plugin = smart404Plugin(
      {},
      { emitRedirectsFile: true, aliases: { '/docs/old-install': '/docs/getting-started/installation' } },
    );
    await plugin.postBuild({
      routesPaths: [
        '/',
        '/docs/getting-started/installation',
        '/docs/getting-started/configuration',
        '/docs/api/plugin-options',
        '/blog',
        '*',
      ],
      routes: [
        {
          path: '/docs/getting-started/installation',
          props: { title: 'Installation' },
        },
      ],
      outDir,
      baseUrl: '/',
    });

    const manifest = JSON.parse(
      await readFile(join(outDir, 'route-manifest.json'), 'utf8'),
    ) as RouteManifest;
    expect(manifest.version).toBe(1);
    expect(manifest.routes.map((r) => r.path)).not.toContain('*');
    expect(
      manifest.routes.find((r) => r.path === '/docs/getting-started/installation')?.title,
    ).toBe('Installation');

    const redirects = await readFile(join(outDir, '_redirects'), 'utf8');
    expect(redirects).toBe('/docs/old-install /docs/getting-started/installation 301\n');

    // alias-class miss (same page, .html suffix) => 301
    const aliasResponse = await handleMiss(
      new Request('https://docs.example.com/docs/getting-started/installation.html'),
      manifest,
    );
    expect(aliasResponse?.status).toBe(301);
    expect(aliasResponse?.headers.get('location')).toBe('/docs/getting-started/installation');

    // hallucinated prefix drop => fuzzy 302 redirect (score 0.85, clear gap)
    const fuzzyResponse = await handleMiss(
      new Request('https://docs.example.com/getting-started/installation'),
      manifest,
    );
    expect(fuzzyResponse?.status).toBe(302);
    expect(fuzzyResponse?.headers.get('location')).toBe('/docs/getting-started/installation');

    // typo'd segment scores below redirect threshold => markdown suggestions for AI callers
    const suggestResponse = await handleMiss(
      new Request('https://docs.example.com/docs/getting-started/instalation', {
        headers: { accept: 'text/markdown' },
      }),
      manifest,
    );
    expect(suggestResponse?.status).toBe(404);
    expect(suggestResponse?.headers.get('content-type')).toContain('text/markdown');
    const body = await suggestResponse!.text();
    expect(body).toContain('/docs/getting-started/instalation');
    expect(body).toContain('(/docs/getting-started/installation)');

    // unrelated garbage => pass (null)
    expect(await handleMiss(new Request('https://docs.example.com/zzz/qqq'), manifest)).toBeNull();
  } finally {
    await rm(outDir, { recursive: true, force: true });
  }
});
