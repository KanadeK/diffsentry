import type { Finding, ParsedDiff } from '../core/types';
import { createFinding, getChangedLines, isWorkflowFile, uniqueByRuleFileLine } from './helpers';

export function analyzeCi(parsed: ParsedDiff): Finding[] {
  const findings: Finding[] = [];

  for (const file of parsed.files) {
    if (!isWorkflowFile(file.path)) continue;

    for (const changed of getChangedLines(file, 'addition')) {
      const content = changed.content;
      if (/^\s*#/.test(content)) continue;

      if (/\bpermissions\s*:\s*write-all\b/i.test(content)) {
        findings.push(
          createFinding({
            ruleId: 'ci.write-all-permissions',
            category: 'ci',
            severity: 'High',
            title: 'Workflow requests write-all permissions',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'The added workflow setting grants broad write access to the token. This is a review prompt, not a claim that the workflow is exploitable.',
            recommendation:
              'Replace write-all with the smallest explicit read/write permissions required by each job.',
          }),
        );
      }

      if (/^\s*pull_request_target\s*:/i.test(content)) {
        findings.push(
          createFinding({
            ruleId: 'ci.pull-request-target',
            category: 'ci',
            severity: 'High',
            title: 'pull_request_target trigger added',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'pull_request_target runs in the base-repository security context. It can be appropriate, but code checkout and secret use require especially careful review.',
            recommendation:
              'Confirm that untrusted pull-request code is never executed with base-repository credentials or write permissions.',
          }),
        );
      }

      if (
        /^\s*(?:actions|attestations|checks|contents|deployments|discussions|id-token|issues|packages|pages|pull-requests|repository-projects|security-events|statuses)\s*:\s*write\s*(?:#.*)?$/i.test(
          content,
        )
      ) {
        findings.push(
          createFinding({
            ruleId: 'ci.permission-expanded',
            category: 'ci',
            severity: 'Medium',
            title: 'Workflow write permission added',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'An explicit write permission was added. It may be necessary, but the scope and job trust boundary should be confirmed.',
            recommendation:
              'Keep the permission at job scope where possible and verify that all inputs used by that job are trusted.',
          }),
        );
      }

      const action = content.match(/\buses\s*:\s*([^\s/@]+)\/([^\s@]+)@([^\s#]+)/i);
      if (action !== null) {
        const owner = (action[1] ?? '').toLowerCase();
        const reference = action[3] ?? '';
        const isOfficial = owner === 'actions' || owner === 'github';
        const isCommitSha = /^[a-f0-9]{40}$/i.test(reference);
        if (!isOfficial && !isCommitSha) {
          findings.push(
            createFinding({
              ruleId: 'ci.third-party-action-unpinned',
              category: 'ci',
              severity: 'Medium',
              title: 'Third-party Action is not pinned to a commit',
              file: file.path,
              line: changed.line,
              evidence: content,
              explanation:
                'The third-party Action uses a mutable tag or branch rather than a full commit SHA. Confirm the publisher and accepted update policy.',
              recommendation:
                'Pin the Action to a reviewed full commit SHA and record the corresponding release in a comment.',
            }),
          );
        }
      }

      if (
        /\$\{\{\s*secrets\.[A-Za-z0-9_]+\s*\}\}/i.test(content) &&
        /(?:\becho\b|\bprintf\b|console\.log|Write-(?:Host|Output))/i.test(content)
      ) {
        findings.push(
          createFinding({
            ruleId: 'ci.secret-logged',
            category: 'ci',
            severity: 'High',
            title: 'Workflow secret may be printed',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'An added output command references a GitHub Actions secret. Masking can be bypassed by transformations, so the output needs manual confirmation.',
            recommendation:
              'Remove secret output and log only a non-sensitive success or failure indicator.',
          }),
        );
      }

      if (
        /(?:\b(?:curl|wget)\b[^\r\n|]*\|\s*(?:ba|z|k|c)?sh\b|\brm\s+-rf\b|\bchmod\s+777\b|\b(?:iex|Invoke-Expression)\b)/i.test(
          content,
        )
      ) {
        findings.push(
          createFinding({
            ruleId: 'ci.suspicious-shell-command',
            category: 'ci',
            severity: 'High',
            title: 'Risky shell command added to workflow',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'The workflow adds a command with destructive or direct-execution characteristics. Confirm its inputs and runner impact; this heuristic is not a vulnerability verdict.',
            recommendation:
              'Use a verified artifact and narrowly scoped command, and ensure untrusted event data cannot influence arguments.',
          }),
        );
      }
    }
  }

  return uniqueByRuleFileLine(findings);
}
