import type { MatchDecision, MatcherOptions, RouteManifest } from '../types.js';
import { decide } from './decide.js';

export { normalize, normalizePath } from './normalize.js';
export { levenshtein, score, scoreCandidates } from './score.js';
export type { ScoredCandidate } from './score.js';
export { decide, resolveMatcherOptions } from './decide.js';
export type { MatchDecision, MatcherOptions, RouteEntry, RouteManifest } from '../types.js';

export function matchPath(
  missPath: string,
  manifest: RouteManifest,
  options?: MatcherOptions,
): MatchDecision {
  return decide(missPath, manifest, options);
}
