import type { MatcherOptions, RouteManifest } from '../types.js';
import { decide } from '../matcher/decide.js';
import { respond } from './respond.js';

function assertManifest(manifest: RouteManifest): void {
  if (manifest === null || typeof manifest !== 'object') {
    throw new Error(`smart-404: manifest must be an object, got ${typeof manifest}`);
  }
  if (manifest.version !== 1) {
    throw new Error(
      `smart-404: unsupported manifest version ${JSON.stringify((manifest as { version?: unknown }).version)}, expected 1`,
    );
  }
  if (!Array.isArray(manifest.routes)) {
    throw new Error('smart-404: manifest.routes must be an array of route entries');
  }
}

/**
 * Core edge handler. Given a request that would 404, match its path against
 * the route manifest and produce a redirect / suggestion / null.
 * Returns null when this is not a miss we handle (caller falls through).
 */
export async function handleMiss(
  request: Request,
  manifest: RouteManifest,
  options?: MatcherOptions,
): Promise<Response | null> {
  assertManifest(manifest);
  // redirecting or rewriting a non-safe method is never correct — clients may replay the body
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = new URL(request.url);
  const decision = decide(url.pathname, manifest, options);
  if (
    decision.kind === 'redirect' &&
    (decision.to === url.pathname || encodeURI(decision.to) === url.pathname)
  ) {
    return null;
  }
  return respond(request, decision);
}
