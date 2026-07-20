import type { MatchDecision, MatcherOptions, RouteManifest } from '../types.js';
import { normalizePath } from './normalize.js';
import { scoreCandidates } from './score.js';

const MARKDOWN_EXTENSION = /\.(md|mdx)\/?$/i;

function asksForMarkdownFile(missPath: string): boolean {
  let decoded = missPath;
  try {
    decoded = decodeURIComponent(missPath);
  } catch (error) {
    // malformed percent-encoding from the wild: treat literally (mirrors normalizePath)
    if (!(error instanceof URIError)) throw error;
  }
  return MARKDOWN_EXTENSION.test(decoded);
}

const DEFAULTS = {
  redirectThreshold: 0.75,
  suggestThreshold: 0.4,
  minGap: 0.1,
  maxSuggestions: 5,
} as const;

function assertUnitInterval(name: string, value: number): void {
  if (typeof value !== 'number' || Number.isNaN(value) || value < 0 || value > 1) {
    throw new Error(`MatcherOptions.${name} must be a number in [0, 1], got ${String(value)}`);
  }
}

export function resolveMatcherOptions(options: MatcherOptions = {}): Required<MatcherOptions> {
  const redirectThreshold = options.redirectThreshold ?? DEFAULTS.redirectThreshold;
  const suggestThreshold = options.suggestThreshold ?? DEFAULTS.suggestThreshold;
  const minGap = options.minGap ?? DEFAULTS.minGap;
  const maxSuggestions = options.maxSuggestions ?? DEFAULTS.maxSuggestions;
  assertUnitInterval('redirectThreshold', redirectThreshold);
  assertUnitInterval('suggestThreshold', suggestThreshold);
  assertUnitInterval('minGap', minGap);
  if (!Number.isInteger(maxSuggestions) || maxSuggestions < 1) {
    throw new Error(
      `MatcherOptions.maxSuggestions must be a positive integer, got ${String(maxSuggestions)}`,
    );
  }
  return { redirectThreshold, suggestThreshold, minGap, maxSuggestions };
}

export function decide(
  missPath: string,
  manifest: RouteManifest,
  options?: MatcherOptions,
): MatchDecision {
  const opts = resolveMatcherOptions(options);
  if (!Array.isArray(manifest.routes)) {
    throw new Error(`manifest.routes must be an array, got ${typeof manifest.routes}`);
  }

  const normalizedMiss = normalizePath(missPath);
  for (const route of manifest.routes) {
    if (normalizePath(route.path) !== normalizedMiss) continue;
    // manifest claims this exact path exists: a redirect to itself would loop
    if (route.path === missPath) return { kind: 'pass' };
    // .md/.mdx asks for a markdown representation the site may serve later — a 302
    // keeps caches re-checking; only pure spelling normalization earns a permanent 301
    const status = asksForMarkdownFile(missPath) ? 302 : 301;
    return { kind: 'redirect', to: route.path, status, score: 1 };
  }

  const seenPaths = new Set<string>();
  const ranked = scoreCandidates(missPath, manifest.routes).filter((candidate) => {
    if (seenPaths.has(candidate.path)) return false;
    seenPaths.add(candidate.path);
    return true;
  });
  const best = ranked[0];
  if (!best) return { kind: 'pass' };

  const runnerUp = ranked[1];
  const gap = runnerUp === undefined ? Number.POSITIVE_INFINITY : best.score - runnerUp.score;
  if (best.score >= opts.redirectThreshold && gap >= opts.minGap) {
    return { kind: 'redirect', to: best.path, status: 302, score: best.score };
  }

  if (best.score >= opts.suggestThreshold) {
    const candidates = ranked
      .filter((candidate) => candidate.score >= opts.suggestThreshold)
      .slice(0, opts.maxSuggestions);
    return { kind: 'suggest', candidates };
  }

  return { kind: 'pass' };
}
