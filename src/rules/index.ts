import type { Finding, ParsedDiff } from '../core/types';
import { analyzeAuth } from './auth';
import { analyzeCi } from './ci';
import { analyzeCredentials } from './credentials';
import { analyzeDangerousCommands } from './dangerous-commands';
import { analyzeDatabase } from './database';
import { analyzeDependencies } from './dependencies';
import type { RuleAnalyzer } from './helpers';
import { analyzeInfrastructure } from './infrastructure';
import { analyzeMaintainability } from './maintainability';
import { analyzeTests } from './tests';

export const ruleAnalyzers: readonly RuleAnalyzer[] = [
  analyzeCredentials,
  analyzeDangerousCommands,
  analyzeCi,
  analyzeInfrastructure,
  analyzeDatabase,
  analyzeAuth,
  analyzeDependencies,
  analyzeTests,
  analyzeMaintainability,
];

const severityRank = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
  Info: 4,
} as const;

export function analyzeRules(parsed: ParsedDiff): Finding[] {
  return ruleAnalyzers
    .flatMap((analyze) => analyze(parsed))
    .sort(
      (left, right) =>
        severityRank[left.severity] - severityRank[right.severity] ||
        left.file.localeCompare(right.file) ||
        (left.line ?? Number.MAX_SAFE_INTEGER) - (right.line ?? Number.MAX_SAFE_INTEGER) ||
        left.ruleId.localeCompare(right.ruleId),
    );
}

export {
  analyzeAuth,
  analyzeCi,
  analyzeCredentials,
  analyzeDangerousCommands,
  analyzeDatabase,
  analyzeDependencies,
  analyzeInfrastructure,
  analyzeMaintainability,
  analyzeTests,
};
