import type { MatchDecision, MatcherOptions, RouteManifest } from '../types.js';

export function decide(
  missPath: string,
  manifest: RouteManifest,
  options?: MatcherOptions,
): MatchDecision {
  throw new Error('not implemented');
}
