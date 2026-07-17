import type { Finding, ParsedDiff } from '../core/types';
import { createFinding, getChangedLines, normalizePath } from './helpers';

const AUTH_PATH_PATTERN =
  /(?:^|[/_.-])(?:auth(?:entication|orization)?|login|sessions?|permissions?|roles?|access[-_]?control|middleware|cors|csrf|cookies?|jwt)(?:[/_.-]|$)/i;

const AUTH_CODE_PATTERN =
  /\b(?:authenticate|authorization|authorise|authorize|login|logout|session|permission|role|access[_-]?control|middleware|CORS|CSRF|SameSite|HttpOnly|cookie|JWT|jsonwebtoken)\b/i;

export function analyzeAuth(parsed: ParsedDiff): Finding[] {
  const findings: Finding[] = [];

  for (const file of parsed.files) {
    const changedLines = getChangedLines(file);
    if (changedLines.length === 0) continue;

    const pathMatches = AUTH_PATH_PATTERN.test(normalizePath(file.path));
    const keywordLine = changedLines.find(({ content }) => AUTH_CODE_PATTERN.test(content));
    if (!pathMatches && keywordLine === undefined) continue;

    const evidenceLine = keywordLine ?? changedLines[0];
    findings.push(
      createFinding({
        ruleId: 'auth.sensitive-area-changed',
        category: 'auth',
        severity: 'Medium',
        title: 'Authentication or access-control area changed',
        file: file.path,
        line: evidenceLine?.line ?? null,
        evidence: evidenceLine?.content ?? file.path,
        explanation:
          'The changed path or changed-line keywords suggest authentication, login, session, permission, role, middleware, CORS, CSRF, cookie, or JWT behavior. This is a heuristic review reminder, not a security-vulnerability conclusion.',
        recommendation:
          'Review trust boundaries, deny/default behavior, privilege changes, session lifecycle, browser controls, and corresponding negative tests.',
      }),
    );
  }

  return findings;
}
