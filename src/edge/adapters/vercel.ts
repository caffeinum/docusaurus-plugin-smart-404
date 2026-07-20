import type { MatcherOptions, RouteManifest } from '../../types.js';
import { handleMiss } from '../handler.js';

/**
 * Vercel middleware helper. Returns a Response to short-circuit the request,
 * or undefined to fall through to normal routing.
 * Scope it with a middleware `matcher` config so it only sees docs paths.
 */
export function createSmart404Middleware(manifest: RouteManifest, options?: MatcherOptions) {
  return async function smart404Middleware(request: Request): Promise<Response | undefined> {
    if (request.method !== 'GET' && request.method !== 'HEAD') return undefined;
    return (await handleMiss(request, manifest, options)) ?? undefined;
  };
}
