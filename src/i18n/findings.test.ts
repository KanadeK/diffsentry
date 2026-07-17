import { describe, expect, it } from 'vitest';
import type { Finding } from '../core/types';
import { chineseRuleCopy, localizeFinding } from './findings';

function finding(ruleId: string, severity: Finding['severity'] = 'High'): Finding {
  return {
    ruleId,
    category: 'credentials',
    severity,
    title: 'English title',
    file: 'config.ts',
    line: 1,
    evidence: 'redacted evidence',
    explanation: 'English explanation',
    recommendation: 'English recommendation',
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

describe('finding localization', () => {
  it('provides complete Chinese copy for all 52 deterministic rules', () => {
    expect(Object.keys(chineseRuleCopy)).toHaveLength(52);
    for (const copy of Object.values(chineseRuleCopy)) {
      expect(copy.title.length).toBeGreaterThan(0);
      expect(copy.explanation.length).toBeGreaterThan(0);
      expect(copy.recommendation.length).toBeGreaterThan(0);
    }
  });

  it('uses source English copy and mapped Chinese copy', () => {
    const source = finding('credentials.private-key');
    expect(localizeFinding(source, 'en')).toEqual({
      title: 'English title',
      explanation: 'English explanation',
      recommendation: 'English recommendation',
    });
    expect(localizeFinding(source, 'zh-CN').title).toBe('可能新增了私钥材料');
  });

  it('uses a cautious Chinese fallback for unknown future rules', () => {
    const copy = localizeFinding(finding('future.rule'), 'zh-CN');
    expect(copy.title).toContain('需要人工复核');
    expect(copy.explanation).toContain('不代表已经确认存在漏洞');
  });

  it.each([
    ['credentials.aws-access-key', 'AWS Key'],
    ['credentials.github-token', 'GitHub Token'],
    ['credentials.bearer-token', 'Bearer Token'],
  ])('explains the downgraded synthetic Low variant for %s', (ruleId, label) => {
    const copy = localizeFinding(finding(ruleId, 'Low'), 'zh-CN');

    expect(copy.title).toContain(`测试用 ${label}`);
    expect(copy.explanation).toContain('单一字符重复');
    expect(copy.explanation).toContain('已降级为低风险提醒');
    expect(copy.recommendation).toContain('synthetic 测试');
    expect(copy.recommendation).not.toMatch(/吊销|轮换/);
  });

  it('keeps the real Critical GitHub-token copy unchanged', () => {
    const copy = localizeFinding(finding('credentials.github-token', 'Critical'), 'zh-CN');

    expect(copy.title).toBe('新增内容符合 GitHub Token 格式');
    expect(copy.explanation).toContain('规则不会验证 Token 是否真实可用');
    expect(copy.recommendation).toContain('吊销或轮换');
  });
});
