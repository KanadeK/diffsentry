import type { Finding, ParsedDiff } from '../core/types';
import {
  createFinding,
  firstChangedLine,
  getChangedLines,
  normalizePath,
  pathEvidence,
  uniqueByRuleFileLine,
} from './helpers';

const GENERATED_OR_ARCHIVE_PATTERN =
  /(?:^|\/)(?:dist|build|coverage|generated|vendor)(?:\/|$)|(?:\.generated\.|\.g\.[a-z]+$|\.min\.(?:js|css)$|\.map$|\.(?:zip|tar|tgz|gz|bz2|xz|7z|rar|jar|war|exe|dll|so|dylib|class|pyc|wasm)$)/i;

export function analyzeMaintainability(parsed: ParsedDiff): Finding[] {
  const findings: Finding[] = [];

  for (const file of parsed.files) {
    const changedLines = getChangedLines(file);
    const changedCount = changedLines.length;
    const deletionCount = changedLines.filter(({ kind }) => kind === 'deletion').length;

    for (const changed of getChangedLines(file, 'addition')) {
      if (/\b(?:TODO|FIXME|HACK)\b/i.test(changed.content)) {
        findings.push(
          createFinding({
            ruleId: 'maintainability.todo-added',
            category: 'maintainability',
            severity: 'Low',
            title: 'TODO, FIXME, or HACK marker added',
            file: file.path,
            line: changed.line,
            evidence: changed.content,
            explanation:
              'An unfinished-work marker was added. It may be intentional, but ownership and follow-up should be explicit.',
            recommendation:
              'Resolve it before merge or link it to a tracked issue with context and an owner.',
          }),
        );
      }

      if (
        /\b(?:console\.(?:log|debug)|debugger\s*;|System\.out\.println\s*\(|fmt\.Print(?:f|ln)?\s*\([^\r\n]*(?:DEBUG|debug)|print\s*\([^\r\n]*(?:DEBUG|debug))/.test(
          changed.content,
        )
      ) {
        findings.push(
          createFinding({
            ruleId: 'maintainability.debug-output-added',
            category: 'maintainability',
            severity: 'Low',
            title: 'Debug output may have been added',
            file: file.path,
            line: changed.line,
            evidence: changed.content,
            explanation:
              'The added line resembles ad-hoc debug output. Confirm that it is appropriate for production and cannot expose noisy or sensitive data.',
            recommendation:
              'Remove it or use the project logger with an appropriate level and explicit redaction.',
          }),
        );
      }
    }

    if (changedCount >= 500) {
      findings.push(
        createFinding({
          ruleId: 'maintainability.very-large-file-diff',
          category: 'maintainability',
          severity: 'Medium',
          title: 'Very large change concentrated in one file',
          file: file.path,
          line: firstChangedLine(file),
          evidence: `${changedCount} changed lines in ${file.path}`,
          explanation:
            'A single-file diff of this size is harder to review reliably and may mix generated/mechanical and behavioral changes.',
          recommendation:
            'Split independent changes, isolate generated output, and provide focused tests or review guidance.',
        }),
      );
    } else if (changedCount >= 200) {
      findings.push(
        createFinding({
          ruleId: 'maintainability.high-file-churn',
          category: 'maintainability',
          severity: 'Low',
          title: 'High changed-line count in one file',
          file: file.path,
          line: firstChangedLine(file),
          evidence: `${changedCount} changed lines in ${file.path}`,
          explanation:
            'This file has a high amount of churn. Confirm that the diff remains reviewable and cohesive.',
          recommendation:
            'Separate mechanical edits from behavior changes and add focused review notes where practical.',
        }),
      );
    }

    if (deletionCount >= 250) {
      findings.push(
        createFinding({
          ruleId: 'maintainability.unusually-large-deletion',
          category: 'maintainability',
          severity: 'Medium',
          title: 'Unusually large deletion',
          file: file.path,
          line: firstChangedLine(file),
          evidence: `${deletionCount} deleted lines in ${file.path}`,
          explanation:
            'A large amount of content was removed from one file. Confirm that required behavior, safeguards, and documentation were not lost.',
          recommendation:
            'Review callers and coverage, and document the replacement or intentional removal.',
        }),
      );
    }

    if (file.isBinary || file.changeType === 'binary') {
      findings.push(
        createFinding({
          ruleId: 'maintainability.binary-file-changed',
          category: 'maintainability',
          severity: 'Info',
          title: 'Binary file changed',
          file: file.path,
          line: null,
          evidence: pathEvidence(file),
          explanation:
            'Binary content cannot be inspected by the text rules. Confirm its provenance and expected contents through an appropriate binary review process.',
          recommendation:
            'Verify the source, checksum, license, reproducible build path, and necessity of committing it.',
        }),
      );
    }

    if (
      (changedCount > 0 || file.isBinary) &&
      GENERATED_OR_ARCHIVE_PATTERN.test(normalizePath(file.path))
    ) {
      findings.push(
        createFinding({
          ruleId: 'maintainability.generated-or-archive-file',
          category: 'maintainability',
          severity: 'Low',
          title: 'Generated or compressed artifact changed',
          file: file.path,
          line: firstChangedLine(file),
          evidence: pathEvidence(file),
          explanation:
            'The path or extension suggests generated, vendored, compiled, or compressed content. Confirm it belongs in source control and can be reproduced.',
          recommendation:
            'Prefer reproducible generation from reviewed source; otherwise document provenance and verify the artifact independently.',
        }),
      );
    }
  }

  return uniqueByRuleFileLine(findings);
}
