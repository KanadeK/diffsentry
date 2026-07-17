import type {
  AnalysisResult,
  ChangeType,
  Finding,
  ReportOptions,
  RiskBand,
  RiskCategory,
  Severity,
} from './types';
import { localizeFinding } from '../i18n/findings';

type Locale = ReportOptions['locale'];

interface ChecklistDefinition {
  category: RiskCategory;
  en: string;
  'zh-CN': string;
}

const checklistDefinitions: readonly ChecklistDefinition[] = [
  {
    category: 'credentials',
    en: 'Confirm suspected credentials are invalid; revoke and rotate any real exposure',
    'zh-CN': '确认疑似凭证均为无效数据；如有真实泄露，请立即吊销并轮换',
  },
  {
    category: 'dangerous-commands',
    en: 'Review dangerous command execution and confirm the safeguards are sufficient',
    'zh-CN': '复核危险命令的执行方式，并确认防护措施充分',
  },
  {
    category: 'ci',
    en: 'Review GitHub Actions permissions, secret handling, and third-party actions',
    'zh-CN': '复核 GitHub Actions 权限、密钥处理和第三方 Action',
  },
  {
    category: 'infrastructure',
    en: 'Validate infrastructure privileges, network exposure, and production impact',
    'zh-CN': '验证基础设施权限、网络暴露范围和生产环境影响',
  },
  {
    category: 'database',
    en: 'Verify database migration safety, backups, and the rollback procedure',
    'zh-CN': '验证数据库迁移安全性、备份和回滚流程',
  },
  {
    category: 'auth',
    en: 'Review authentication and authorization behavior, including failure paths',
    'zh-CN': '复核认证与授权行为，包括失败路径',
  },
  {
    category: 'dependencies',
    en: 'Confirm dependency, build, and release changes are intentional and reproducible',
    'zh-CN': '确认依赖、构建和发布变更符合预期且可复现',
  },
  {
    category: 'tests',
    en: 'Add or update tests for the changed behavior and important edge cases',
    'zh-CN': '为变更行为和重要边界情况新增或更新测试',
  },
  {
    category: 'maintainability',
    en: 'Review maintainability warnings and remove accidental debug or generated content',
    'zh-CN': '复核可维护性提醒，并移除意外提交的调试或生成内容',
  },
];

const severityLabels: Readonly<Record<Locale, Record<Severity, string>>> = {
  en: {
    Critical: 'Critical',
    High: 'High',
    Medium: 'Medium',
    Low: 'Low',
    Info: 'Info',
  },
  'zh-CN': {
    Critical: '严重',
    High: '高',
    Medium: '中',
    Low: '低',
    Info: '信息',
  },
};

const bandLabels: Readonly<Record<Locale, Record<RiskBand, string>>> = {
  en: {
    Low: 'Low',
    Moderate: 'Moderate',
    High: 'High',
    'Critical attention': 'Critical attention',
  },
  'zh-CN': {
    Low: '低',
    Moderate: '中等',
    High: '高',
    'Critical attention': '需重点关注',
  },
};

const changeTypeLabels: Readonly<Record<Locale, Record<ChangeType, string>>> = {
  en: {
    added: 'Added',
    deleted: 'Deleted',
    modified: 'Modified',
    renamed: 'Renamed',
    binary: 'Binary',
  },
  'zh-CN': {
    added: '新增',
    deleted: '删除',
    modified: '修改',
    renamed: '重命名',
    binary: '二进制',
  },
};

function isAnalysisResult(source: AnalysisResult | readonly Finding[]): source is AnalysisResult {
  return !Array.isArray(source);
}

function escapeTableCell(value: string): string {
  return value.replace(/\r?\n/g, ' / ').replace(/\|/g, '\\|');
}

function escapeInline(value: string): string {
  return value.replace(/\r?\n/g, ' ').replace(/([\\`*_{}[\]()#+.!>|-])/g, '\\$1');
}

function code(value: string): string {
  return `\`${value.replace(/`/g, 'ˋ')}\``;
}

function localizedCategory(category: RiskCategory, locale: Locale): string {
  const labels: Record<RiskCategory, string> =
    locale === 'en'
      ? {
          credentials: 'Credentials',
          'dangerous-commands': 'Dangerous commands',
          ci: 'CI',
          infrastructure: 'Infrastructure',
          database: 'Database',
          auth: 'Authentication and authorization',
          dependencies: 'Dependencies and release',
          tests: 'Tests',
          maintainability: 'Maintainability',
        }
      : {
          credentials: '凭证与敏感信息',
          'dangerous-commands': '危险命令',
          ci: '持续集成',
          infrastructure: '基础设施',
          database: '数据库',
          auth: '认证与授权',
          dependencies: '依赖与发布',
          tests: '测试',
          maintainability: '可维护性',
        };
  return labels[category];
}

/** Generate only the checklist items whose categories occur in this analysis. */
export function generatePrChecklist(
  source: AnalysisResult | readonly Finding[],
  locale: Locale = 'en',
): string[] {
  const findings = isAnalysisResult(source) ? source.findings : source;
  const categories = new Set(findings.map((finding) => finding.category));
  return checklistDefinitions
    .filter((definition) => categories.has(definition.category))
    .map((definition) => `- [ ] ${definition[locale]}`);
}

export function generatePrChecklistMarkdown(
  source: AnalysisResult | readonly Finding[],
  locale: Locale = 'en',
): string {
  return generatePrChecklist(source, locale).join('\n');
}

function renderEnglishReport(result: AnalysisResult, generatedAt: Date): string {
  const { parsed, findings, score } = result;
  const counts = Object.fromEntries(
    (['Critical', 'High', 'Medium', 'Low', 'Info'] as const).map((severity) => [
      severity,
      findings.filter((finding) => finding.severity === severity).length,
    ]),
  ) as Record<Severity, number>;
  const checklist = generatePrChecklist(result, 'en');
  const lines: string[] = [
    '# DiffSentry Review Report',
    '',
    `Generated: ${generatedAt.toISOString()}`,
    '',
    '> Risk score is a review aid, not a security verdict.',
    '',
    '## Summary',
    '',
    '| Metric | Value |',
    '| --- | ---: |',
    `| Risk score | **${score.score}/100 - ${bandLabels.en[score.band]}** |`,
    `| Changed files | ${parsed.files.length} |`,
    `| Additions | +${parsed.additions} |`,
    `| Deletions | -${parsed.deletions} |`,
    `| Findings | ${findings.length} |`,
    `| Critical / High / Medium / Low / Info | ${counts.Critical} / ${counts.High} / ${counts.Medium} / ${counts.Low} / ${counts.Info} |`,
    '',
    '## Score contributions',
    '',
  ];

  if (score.contributions.length === 0) {
    lines.push('No score-producing findings.', '');
  } else {
    lines.push(
      '| Rule | File | Severity | Raw | Applied |',
      '| --- | --- | --- | ---: | ---: |',
      ...score.contributions.map(
        (contribution) =>
          `| ${code(contribution.ruleId)} | ${code(escapeTableCell(contribution.file))} | ${severityLabels.en[contribution.severity]} | ${contribution.raw} | ${contribution.applied} / ${contribution.cap} cap |`,
      ),
      '',
    );
  }

  lines.push(
    '## File statistics',
    '',
    '| File | Change | Additions | Deletions |',
    '| --- | --- | ---: | ---: |',
    ...parsed.files.map(
      (file) =>
        `| ${code(escapeTableCell(file.path))} | ${changeTypeLabels.en[file.changeType]} | +${file.additions} | -${file.deletions} |`,
    ),
    '',
    '## Findings',
    '',
  );

  if (findings.length === 0) {
    lines.push('No rule-based findings were produced.', '');
  } else {
    findings.forEach((finding, index) => {
      const location = `${finding.file}${finding.line === null ? '' : `:${finding.line}`}`;
      lines.push(
        `### ${index + 1}. [${severityLabels.en[finding.severity]}] ${escapeInline(finding.title)}`,
        '',
        `- Rule: ${code(finding.ruleId)}`,
        `- Category: ${localizedCategory(finding.category, 'en')}`,
        `- Location: ${code(location)}`,
        `- Score weight: ${finding.scoreContribution}`,
        `- Evidence: ${code(finding.evidence)}`,
        `- Why it matters: ${escapeInline(finding.explanation)}`,
        `- Recommendation: ${escapeInline(finding.recommendation)}`,
        '',
      );
    });
  }

  lines.push('## PR review checklist', '');
  if (checklist.length === 0) lines.push('No additional risk-specific checks were generated.');
  else lines.push(...checklist);
  return `${lines.join('\n').trimEnd()}\n`;
}

function renderChineseReport(result: AnalysisResult, generatedAt: Date): string {
  const { parsed, findings, score } = result;
  const counts = Object.fromEntries(
    (['Critical', 'High', 'Medium', 'Low', 'Info'] as const).map((severity) => [
      severity,
      findings.filter((finding) => finding.severity === severity).length,
    ]),
  ) as Record<Severity, number>;
  const checklist = generatePrChecklist(result, 'zh-CN');
  const lines: string[] = [
    '# DiffSentry 审查报告',
    '',
    `生成时间：${generatedAt.toISOString()}`,
    '',
    '> 风险分数仅用于辅助审查，不代表安全结论。',
    '',
    '## 摘要',
    '',
    '| 指标 | 数值 |',
    '| --- | ---: |',
    `| 风险分数 | **${score.score}/100 - ${bandLabels['zh-CN'][score.band]}** |`,
    `| 变更文件 | ${parsed.files.length} |`,
    `| 新增行 | +${parsed.additions} |`,
    `| 删除行 | -${parsed.deletions} |`,
    `| 风险发现 | ${findings.length} |`,
    `| 严重 / 高 / 中 / 低 / 信息 | ${counts.Critical} / ${counts.High} / ${counts.Medium} / ${counts.Low} / ${counts.Info} |`,
    '',
    '## 分数贡献',
    '',
  ];

  if (score.contributions.length === 0) {
    lines.push('没有产生分数的风险发现。', '');
  } else {
    lines.push(
      '| 规则 | 文件 | 严重级别 | 原始分 | 实际分 |',
      '| --- | --- | --- | ---: | ---: |',
      ...score.contributions.map(
        (contribution) =>
          `| ${code(contribution.ruleId)} | ${code(escapeTableCell(contribution.file))} | ${severityLabels['zh-CN'][contribution.severity]} | ${contribution.raw} | ${contribution.applied} / 上限 ${contribution.cap} |`,
      ),
      '',
    );
  }

  lines.push(
    '## 文件统计',
    '',
    '| 文件 | 变更类型 | 新增 | 删除 |',
    '| --- | --- | ---: | ---: |',
    ...parsed.files.map(
      (file) =>
        `| ${code(escapeTableCell(file.path))} | ${changeTypeLabels['zh-CN'][file.changeType]} | +${file.additions} | -${file.deletions} |`,
    ),
    '',
    '## 风险发现',
    '',
  );

  if (findings.length === 0) {
    lines.push('规则分析未产生风险发现。', '');
  } else {
    findings.forEach((finding, index) => {
      const location = `${finding.file}${finding.line === null ? '' : `:${finding.line}`}`;
      const copy = localizeFinding(finding, 'zh-CN');
      lines.push(
        `### ${index + 1}. [${severityLabels['zh-CN'][finding.severity]}] ${escapeInline(copy.title)}`,
        '',
        `- 规则：${code(finding.ruleId)}`,
        `- 类别：${localizedCategory(finding.category, 'zh-CN')}`,
        `- 位置：${code(location)}`,
        `- 分数权重：${finding.scoreContribution}`,
        `- 证据：${code(finding.evidence)}`,
        `- 风险说明：${escapeInline(copy.explanation)}`,
        `- 建议：${escapeInline(copy.recommendation)}`,
        '',
      );
    });
  }

  lines.push('## PR 审查清单', '');
  if (checklist.length === 0) lines.push('本次没有生成额外的风险专项检查项。');
  else lines.push(...checklist);
  return `${lines.join('\n').trimEnd()}\n`;
}

/** Generate a complete, deterministic (when generatedAt is supplied) Markdown report. */
export function generateMarkdownReport(
  result: AnalysisResult,
  options: ReportOptions = { locale: 'en' },
): string {
  const generatedAt = options.generatedAt ?? new Date();
  return options.locale === 'zh-CN'
    ? renderChineseReport(result, generatedAt)
    : renderEnglishReport(result, generatedAt);
}
