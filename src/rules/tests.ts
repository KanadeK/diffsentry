import type { Finding, ParsedDiff } from '../core/types';
import {
  createFinding,
  firstChangedLine,
  getChangedLines,
  isSourceFile,
  isTestFile,
  normalizePath,
  pathEvidence,
  uniqueByRuleFileLine,
} from './helpers';

const SENSITIVE_PATH_PATTERN =
  /(?:^|[/_.-])(?:auth(?:entication|orization)?|login|permissions?|roles?|access[-_]?control|database|db|migrations?|payments?|billing|checkout)(?:[/_.-]|$)/i;

const SENSITIVE_CODE_PATTERN =
  /\b(?:authenticate|authorize|permission|role|session|payment|charge|refund|migration|DROP\s+TABLE|DELETE\s+FROM)\b/i;

export function analyzeTests(parsed: ParsedDiff): Finding[] {
  const findings: Finding[] = [];
  const testFilesChanged = parsed.files.some(
    (file) => isTestFile(file.path) && (getChangedLines(file).length > 0 || file.isBinary),
  );

  for (const file of parsed.files) {
    if (file.changeType === 'deleted' && isTestFile(file.path)) {
      findings.push(
        createFinding({
          ruleId: 'tests.file-deleted',
          category: 'tests',
          severity: 'Medium',
          title: 'Test file deleted',
          file: file.path,
          line: firstChangedLine(file),
          evidence: pathEvidence(file),
          explanation:
            'A test file was removed. Confirm that equivalent coverage exists elsewhere and that the behavior is intentionally retired.',
          recommendation:
            'Identify the covered behavior and keep or replace the test unless that behavior was deliberately removed.',
        }),
      );
    }

    for (const changed of getChangedLines(file, 'addition')) {
      if (
        /\b(?:describe|context|suite|test|it)\.skip\s*\(|\b(?:xdescribe|xcontext|xsuite|xit|xtest)\s*\(|@pytest\.mark\.skip\b/i.test(
          changed.content,
        )
      ) {
        findings.push(
          createFinding({
            ruleId: 'tests.skip-added',
            category: 'tests',
            severity: 'Medium',
            title: 'Skipped test added',
            file: file.path,
            line: changed.line,
            evidence: changed.content,
            explanation:
              'A changed line appears to disable a test. Confirm whether the skip is temporary and what behavior is no longer exercised.',
            recommendation:
              'Fix the underlying instability or add a tracked, narrowly scoped reason and deadline for re-enabling the test.',
          }),
        );
      }

      if (/\b(?:describe|context|suite|test|it)\.only\s*\(/i.test(changed.content)) {
        findings.push(
          createFinding({
            ruleId: 'tests.only-added',
            category: 'tests',
            severity: 'High',
            title: 'Focused-only test added',
            file: file.path,
            line: changed.line,
            evidence: changed.content,
            explanation:
              'A focused test marker can prevent the rest of the suite from running in some runners. Confirm the effective CI behavior.',
            recommendation:
              'Remove the only marker and run the complete test suite before merging.',
          }),
        );
      }
    }
  }

  const changedSourceFiles = parsed.files.filter(
    (file) => isSourceFile(file.path) && getChangedLines(file).length > 0,
  );
  const sourceLineCount = changedSourceFiles.reduce(
    (total, file) => total + getChangedLines(file).length,
    0,
  );

  if (!testFilesChanged && sourceLineCount >= 100) {
    const first = changedSourceFiles[0];
    if (first !== undefined) {
      findings.push(
        createFinding({
          ruleId: 'tests.large-source-change-without-tests',
          category: 'tests',
          severity: 'Medium',
          title: 'Large source change has no test-file change',
          file: first.path,
          line: firstChangedLine(first),
          evidence: `${sourceLineCount} changed source lines across ${changedSourceFiles.length} file(s)`,
          explanation:
            'The diff contains substantial source changes but no changed test path. Tests may be generated or located elsewhere, so confirm coverage manually.',
          recommendation:
            'Add or update tests for changed behavior, or document where existing coverage proves it.',
        }),
      );
    }
  }

  if (!testFilesChanged) {
    for (const file of changedSourceFiles) {
      const changedLines = getChangedLines(file);
      const pathMatches = SENSITIVE_PATH_PATTERN.test(normalizePath(file.path));
      const sensitiveLine = changedLines.find(({ content }) =>
        SENSITIVE_CODE_PATTERN.test(content),
      );
      if (!pathMatches && sensitiveLine === undefined) continue;
      findings.push(
        createFinding({
          ruleId: 'tests.sensitive-change-without-tests',
          category: 'tests',
          severity: 'Medium',
          title: 'Sensitive module changed without a test-file change',
          file: file.path,
          line: sensitiveLine?.line ?? firstChangedLine(file),
          evidence: sensitiveLine?.content ?? pathEvidence(file),
          explanation:
            'Authentication, database, payment, or permission heuristics matched this source change, while no test file changed. This does not prove coverage is absent.',
          recommendation:
            'Confirm positive, negative, authorization-boundary, failure, and rollback cases in automated tests.',
        }),
      );
    }
  }

  return uniqueByRuleFileLine(findings);
}
