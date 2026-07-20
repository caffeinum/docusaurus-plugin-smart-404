import type { MatcherOptions, RouteManifest } from '../types.js';

export async function handleMiss(
  request: Request,
  manifest: RouteManifest,
  options?: MatcherOptions,
): Promise<Response | null> {
  throw new Error('not implemented');
}
