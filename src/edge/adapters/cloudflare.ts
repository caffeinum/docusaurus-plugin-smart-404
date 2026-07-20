import type { MatcherOptions, RouteManifest } from '../../types.js';
import { handleMiss } from '../handler.js';

export type OriginFetch = (request: Request) => Response | Promise<Response>;

/**
 * Cloudflare Workers wrapper: fetch the origin (e.g. env.ASSETS.fetch),
 * and on a 404 try smart-404; otherwise pass the origin response through.
 */
export function withSmart404(
  origin: OriginFetch,
  manifest: RouteManifest,
  options?: MatcherOptions,
): (request: Request) => Promise<Response> {
  return async (request) => {
    const response = await origin(request);
    if (response.status !== 404) return response;
    return (await handleMiss(request, manifest, options)) ?? response;
  };
}
