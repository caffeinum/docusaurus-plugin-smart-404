import type { RouteEntry } from '../types.js';
import { normalizePath } from './normalize.js';

export interface ScoredCandidate {
  path: string;
  title?: string;
  score: number;
}

function tokenize(normalizedPath: string): Set<string> {
  return new Set(normalizedPath.split(/[/\-_.]+/).filter(Boolean));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let intersection = 0;
  for (const token of a) if (b.has(token)) intersection++;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function lastSegment(normalizedPath: string): string {
  return normalizedPath.slice(normalizedPath.lastIndexOf('/') + 1);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr: number[] = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1]! + 1, prev[j]! + 1, prev[j - 1]! + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length]!;
}

function normalizedLevenshtein(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 0 : levenshtein(a, b) / max;
}

export function score(missPath: string, candidatePath: string): number {
  const miss = normalizePath(missPath);
  const candidate = normalizePath(candidatePath);
  const tokenSimilarity = jaccard(tokenize(miss), tokenize(candidate));
  const segmentDistance = normalizedLevenshtein(lastSegment(miss), lastSegment(candidate));
  return 0.6 * tokenSimilarity + 0.4 * (1 - segmentDistance);
}

export function scoreCandidates(missPath: string, routes: RouteEntry[]): ScoredCandidate[] {
  return routes
    .map((route) => {
      const scored: ScoredCandidate = { path: route.path, score: score(missPath, route.path) };
      if (route.title !== undefined) scored.title = route.title;
      return scored;
    })
    .sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
}
