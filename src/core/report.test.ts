import { describe, expect, it } from 'vitest';

import { parseUnifiedDiff } from './diff-parser';
import { generateMarkdownReport, generatePrChecklist, generatePrChecklistMarkdown } from './report';
import { calculateScore } from './scoring';
import type { AnalysisResult, Finding, RiskCategory, Severity } from './types';

function finding(
  ruleId: string,
  category: RiskCategory,
  severity: Severity,
  title: string,
): Finding {
  return {
    ruleId,
    category,
    severity,
    title,
    file: 'src/auth.ts',
    line: 12,
    evidence: 'changed value',
    explanation: 'This change needs focused review.',
    recommendation: 'Confirm the behavior before merging.',
    scoreContribution:
      severity === 'Critical'
        ? 35
        : severity === 'High'
          ? 20
          : severity === 'Medium'
            ? 10
            : severity === 'Low'
              ? 4
              : 0,
  };
}

function analysis(findings: Finding[]): AnalysisResult {
  const parsed = parseUnifiedDiff(`diff --git a/src/auth.ts b/src/auth.ts
--- a/src/auth.ts
+++ b/src/auth.ts
@@ -12 +12,2 @@
-export const mode = 'old';
+export const mode = 'new';
+export const audit = true;
`);
  return { parsed, findings, score: calculateScore(findings) };
}

describe('generatePrChecklist', () => {
  it('generates only categories present in the findings and deduplicates them', () => {
    const result = analysis([
      finding('credentials.token', 'credentials', 'Critical', 'Token exposed'),
      finding('credentials.password', 'credentials', 'High', 'Password exposed'),
      finding('tests.missing', 'tests', 'Medium', 'Tests missing'),
    ]);

    const checklist = generatePrChecklist(result, 'en');
    expect(checklist).toHaveLength(2);
    expect(checklist[0]).toMatch(/^- \[ \].*revoke and rotate/i);
    expect(checklist[1]).toMatch(/^- \[ \].*Add or update tests/);
    expect(checklist.join('\n')).not.toMatch(/database|GitHub Actions|infrastructure/i);
  });

  it('accepts a findings array and produces localized Markdown', () => {
    const findings = [finding('database.drop', 'database', 'High', 'DROP detected')];

    expect(generatePrChecklist(findings, 'zh-CN')).toEqual([
      '- [ ] 验证数据库迁移安全性、备份和回滚流程',
    ]);
    expect(generatePrChecklistMarkdown(findings, 'zh-CN')).toBe(
      '- [ ] 验证数据库迁移安全性、备份和回滚流程',
    );
  });

  it('returns no unrelated checklist items when there are no findings', () => {
    expect(generatePrChecklist([], 'en')).toEqual([]);
    expect(generatePrChecklistMarkdown([], 'en')).toBe('');
  });
});

describe('generateMarkdownReport', () => {
  const findings = [
    finding('credentials.github-token', 'credentials', 'Critical', 'Token exposed'),
    finding('ci.write-all-permissions', 'ci', 'High', 'Workflow permissions expanded'),
  ];
  const generatedAt = new Date('2026-07-15T06:30:00.000Z');

  it('includes the English summary, score explanation, findings, files, and checklist', () => {
    const report = generateMarkdownReport(analysis(findings), { locale: 'en', generatedAt });

    expect(report).toContain('# DiffSentry Review Report');
    expect(report).toContain('Generated: 2026-07-15T06:30:00.000Z');
    expect(report).toContain('Risk score is a review aid, not a security verdict.');
    expect(report).toContain('| Risk score | **55/100 - High** |');
    expect(report).toContain('| Changed files | 1 |');
    expect(report).toContain('| Additions | +2 |');
    expect(report).toContain('| Deletions | -1 |');
    expect(report).toContain('## Score contributions');
    expect(report).toContain('`credentials.github-token`');
    expect(report).toContain('## File statistics');
    expect(report).toContain('`src/auth.ts`');
    expect(report).toContain('## Findings');
    expect(report).toContain('[Critical] Token exposed');
    expect(report).toContain('## PR review checklist');
    expect(report).toMatch(/- \[ \].*GitHub Actions permissions/);
    expect(report).not.toMatch(/database migration/i);
    expect(report.endsWith('\n')).toBe(true);
  });

  it('localizes every report section and checklist in Simplified Chinese', () => {
    const report = generateMarkdownReport(analysis(findings), {
      locale: 'zh-CN',
      generatedAt,
    });

    expect(report).toContain('# DiffSentry 审查报告');
    expect(report).toContain('风险分数仅用于辅助审查，不代表安全结论。');
    expect(report).toContain('| 风险分数 | **55/100 - 高** |');
    expect(report).toContain('## 分数贡献');
    expect(report).toContain('## 文件统计');
    expect(report).toContain('## 风险发现');
    expect(report).toContain('[严重] 新增内容符合 GitHub Token 格式');
    expect(report).toContain('规则不会验证 Token 是否真实可用');
    expect(report).toContain('若为真实 Token，请通过 GitHub 吊销或轮换');
    expect(report).toContain('## PR 审查清单');
    expect(report).toContain('- [ ] 复核 GitHub Actions 权限、密钥处理和第三方 Action');
  });

  it('explains a synthetic Low GitHub token without recommending revocation in Chinese', () => {
    const report = generateMarkdownReport(
      analysis([
        finding(
          'credentials.github-token',
          'credentials',
          'Low',
          'Obviously synthetic GitHub-token-shaped value added',
        ),
      ]),
      { locale: 'zh-CN', generatedAt },
    );

    expect(report).toContain('[低] 明显的测试用 GitHub Token 格式占位值');
    expect(report).toContain('单一字符重复');
    expect(report).toContain('已降级为低风险提醒');
    expect(report).toContain('仅用于 synthetic 测试');
    expect(report).not.toContain('若为真实 Token，请通过 GitHub 吊销或轮换');
  });

  it('states explicitly when a clean analysis has no findings or checklist', () => {
    const report = generateMarkdownReport(analysis([]), { locale: 'en', generatedAt });

    expect(report).toContain('No score-producing findings.');
    expect(report).toContain('No rule-based findings were produced.');
    expect(report).toContain('No additional risk-specific checks were generated.');
    expect(report).toContain('| Risk score | **0/100 - Low** |');
  });
});
