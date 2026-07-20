/** Manifest of all final routes, emitted by the plugin's postBuild into outDir. */
export interface RouteManifest {
  /** Schema version — currently always 1; enforced at runtime by the edge handler. Typed as number so a plain JSON import of the emitted manifest typechecks. */
  version: number;
  baseUrl: string;
  routes: RouteEntry[];
}

/** A single built route. */
export interface RouteEntry {
  path: string;
  title?: string;
}

/** Outcome of matching a missed path against the manifest. */
export type MatchDecision =
  | { kind: 'redirect'; to: string; status: 301 | 302; score: number }
  | { kind: 'suggest'; candidates: Array<{ path: string; title?: string; score: number }> }
  | { kind: 'pass' };

/** Thresholds gating redirect vs suggest vs pass. */
export interface MatcherOptions {
  /** Minimum score to redirect (default 0.75). */
  redirectThreshold?: number;
  /** Minimum score to include in suggestions (default 0.4). */
  suggestThreshold?: number;
  /** Minimum lead over runner-up required to redirect (default 0.1). */
  minGap?: number;
  /** Maximum suggestion candidates (default 5). */
  maxSuggestions?: number;
}
