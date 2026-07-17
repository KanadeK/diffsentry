import { describe, expect, it } from 'vitest';

import type { Finding, Severity } from './types';
import { calculateScore, RULE_FILE_CONTRIBUTION_CAP, SEVERITY_WEIGHTS } from './scoring';

function finding(
  severity: Severity,
  ruleId = `rule-${severity}`,
  file = `${severity}.ts`,
): Finding {
  return {
    ruleId,
    category: 'maintainability',
    severity,
    title: 'Finding',
    file,
    line: 1,
    evidence: 'evidence',
    explanation: 'explanation',
    recommendation: 'recommendation',
    scoreContribution: 999,
  };
}

describe('calculateScore', () => {
  it('uses the documented severity weights instead of trusting finding metadata', () => {
    const findings = (['Critical', 'High', 'Medium', 'Low', 'Info'] as const).map((severity) =>
      finding(severity),
    );
    const result = calculateScore(findings);

    expect(SEVERITY_WEIGHTS).toEqual({
      Critical: 35,
      High: 20,
      Medium: 10,
      Low: 4,
      Info: 0,
    });
    expect(result.score).toBe(69);
    expect(result.band).toBe('High');
    expect(result.contributions.map((contribution) => contribution.raw)).toEqual([
      35, 20, 10, 4, 0,
    ]);
  });

  it('caps repeated occurrences of the same rule in the same file', () => {
    const result = calculateScore([
      finding('High', 'command.eval', 'script.ts'),
      finding('High', 'command.eval', 'script.ts'),
      finding('High', 'command.eval', 'script.ts'),
      finding('High', 'command.eval', 'other.ts'),
    ]);

    expect(RULE_FILE_CONTRIBUTION_CAP).toBe(40);
    expect(result.score).toBe(60);
    expect(result.contributions).toEqual([
      {
        ruleId: 'command.eval',
        file: 'script.ts',
        severity: 'High',
        raw: 60,
        applied: 40,
        cap: 40,
      },
      {
        ruleId: 'command.eval',
        file: 'other.ts',
        severity: 'High',
        raw: 20,
        applied: 20,
        cap: 40,
      },
    ]);
  });

  it('retains the highest severity label for a mixed-severity group', () => {
    const result = calculateScore([
      finding('Low', 'credential.generic', '.env'),
      finding('Critical', 'credential.generic', '.env'),
      finding('High', 'credential.generic', '.env'),
    ]);

    expect(result.contributions[0]).toEqual({
      ruleId: 'credential.generic',
      file: '.env',
      severity: 'Critical',
      raw: 59,
      applied: 40,
      cap: 40,
    });
  });

  it('caps the final score at 100 while keeping every group explanation', () => {
    const result = calculateScore([
      finding('Critical', 'one', 'one.ts'),
      finding('Critical', 'two', 'two.ts'),
      finding('Critical', 'three', 'three.ts'),
      finding('Critical', 'four', 'four.ts'),
    ]);

    expect(result.score).toBe(100);
    expect(result.band).toBe('Critical attention');
    expect(result.contributions).toHaveLength(4);
    expect(result.contributions.reduce((sum, item) => sum + item.applied, 0)).toBe(140);
  });

  it('maps score boundaries to the documented bands', () => {
    expect(calculateScore([])).toMatchObject({ score: 0, band: 'Low', contributions: [] });
    expect(calculateScore([finding('High')]).band).toBe('Moderate');
    expect(calculateScore([finding('High', 'a', 'a.ts'), finding('High', 'b', 'b.ts')]).band).toBe(
      'High',
    );
    expect(
      calculateScore([finding('Critical', 'a', 'a.ts'), finding('Critical', 'b', 'b.ts')]).band,
    ).toBe('Critical attention');
  });
});
