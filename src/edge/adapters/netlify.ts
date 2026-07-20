import type { MatcherOptions, RouteManifest } from '../../types.js';
import { handleMiss } from '../handler.js';

export interface NetlifyEdgeContext {
  next(): Promise<Response>;
}

/**
 * Netlify Edge Function handler: let the request hit the site via
 * context.next(), and on a 404 try smart-404; otherwise pass through.
 */
export function createSmart404EdgeFunction(manifest: RouteManifest, options?: MatcherOptions) {
  return async function smart404(request: Request, context: NetlifyEdgeContext): Promise<Response> {
    const response = await context.next();
    if (response.status !== 404) return response;
    return (await handleMiss(request, manifest, options)) ?? response;
  };
}
