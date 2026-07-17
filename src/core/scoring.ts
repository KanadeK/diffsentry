import type { Finding, RiskBand, ScoreContribution, ScoreResult, Severity } from './types';

export const SEVERITY_WEIGHTS: Readonly<Record<Severity, number>> = {
  Critical: 35,
  High: 20,
  Medium: 10,
  Low: 4,
  Info: 0,
};

/** Maximum aggregate contribution from one rule in one file. */
export const RULE_FILE_CONTRIBUTION_CAP = 40;

const severityOrder: Readonly<Record<Severity, number>> = {
  Critical: 4,
  High: 3,
  Medium: 2,
  Low: 1,
  Info: 0,
};

interface ContributionGroup {
  ruleId: string;
  file: string;
  severity: Severity;
  raw: number;
}

function riskBand(score: number): RiskBand {
  if (score >= 70) return 'Critical attention';
  if (score >= 40) return 'High';
  if (score >= 20) return 'Moderate';
  return 'Low';
}

/**
 * Calculate a deterministic review-aid score.
 *
 * Contributions are grouped by rule and file so the returned raw/applied values
 * explain exactly where the per-group cap affected the final score.
 */
export function calculateScore(findings: readonly Finding[]): ScoreResult {
  const groups = new Map<string, ContributionGroup>();

  for (const finding of findings) {
    const key = `${finding.ruleId}\u0000${finding.file}`;
    const weight = SEVERITY_WEIGHTS[finding.severity];
    const existing = groups.get(key);
    if (existing === undefined) {
      groups.set(key, {
        ruleId: finding.ruleId,
        file: finding.file,
        severity: finding.severity,
        raw: weight,
      });
      continue;
    }

    existing.raw += weight;
    if (severityOrder[finding.severity] > severityOrder[existing.severity]) {
      existing.severity = finding.severity;
    }
  }

  const contributions: ScoreContribution[] = [...groups.values()].map((group) => ({
    ruleId: group.ruleId,
    file: group.file,
    severity: group.severity,
    raw: group.raw,
    applied: Math.min(group.raw, RULE_FILE_CONTRIBUTION_CAP),
    cap: RULE_FILE_CONTRIBUTION_CAP,
  }));
  const uncappedScore = contributions.reduce((sum, contribution) => sum + contribution.applied, 0);
  const score = Math.min(100, uncappedScore);

  return { score, band: riskBand(score), contributions };
}
