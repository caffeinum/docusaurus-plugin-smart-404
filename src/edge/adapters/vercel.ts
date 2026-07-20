import type { MatcherOptions, RouteManifest } from '../../types.js';
import { handleMiss } from '../handler.js';

/**
 * Vercel middleware helper. Returns a Response to short-circuit the request,
 * or undefined to fall through to normal routing.
 * Scope it with a middleware `matcher` config so it only sees docs paths.
 * Unlike the Cloudflare/Netlify adapters this runs BEFORE the origin, so any
 * real URL inside the matcher scope that is absent from the manifest (routes
 * removed via the plugin's `exclude` option, static files) would be hijacked —
 * keep the middleware matcher scope disjoint from excluded paths.
 */
export function createSmart404Middleware(manifest: RouteManifest, options?: MatcherOptions) {
  return async function smart404Middleware(request: Request): Promise<Response | undefined> {
    return (await handleMiss(request, manifest, options)) ?? undefined;
  };
}
