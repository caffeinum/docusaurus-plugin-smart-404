import type { MatchDecision } from '../types.js';

export function respond(request: Request, decision: MatchDecision): Response | null {
  throw new Error('not implemented');
}
