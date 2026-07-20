import type { RouteManifest } from '../../src/types.js';

export const manifest: RouteManifest = {
  version: 1,
  baseUrl: '/',
  routes: [
    { path: '/docs/installation', title: 'Installation' },
    { path: '/docs/configuration', title: 'Configuration' },
    { path: '/blog/hello-world' },
  ],
};

export function get(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://docs.example.com${path}`, { headers });
}

export const browserAccept =
  'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,*/*;q=0.8';
