import type { Finding, ParsedDiff } from './types';
import { analyzeRules } from '../rules';

/** Runs every deterministic risk rule against an already parsed diff. */
export function analyzeParsedDiff(parsed: ParsedDiff): Finding[] {
  return analyzeRules(parsed);
}

/** Backwards-friendly alias for consumers that already hold a ParsedDiff. */
export const analyzeDiff = analyzeParsedDiff;
