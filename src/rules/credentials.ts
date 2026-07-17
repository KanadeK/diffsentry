import type { Finding, ParsedDiff, Severity } from '../core/types';
import {
  createFinding,
  getChangedLines,
  isObviouslySyntheticCredential,
  normalizePath,
  uniqueByRuleFileLine,
} from './helpers';

const PLACEHOLDER_PATTERN =
  /\b(?:example|sample|placeholder|your[_-]?token[_-]?here|replace[_-]?me|change[_-]?me|dummy|fake|not[_-]?(?:a[_-]?)?real|test[_-]?(?:token|secret|key)|fixture)\b/i;

function isPlaceholder(value: string, path: string): boolean {
  return PLACEHOLDER_PATTERN.test(`${value} ${normalizePath(path)}`);
}

function credentialFinding(
  ruleId: string,
  title: string,
  severity: Severity,
  file: string,
  line: number | null,
  evidence: string,
  explanation: string,
  recommendation: string,
): Finding {
  return createFinding({
    ruleId,
    category: 'credentials',
    severity,
    title,
    file,
    line,
    evidence,
    explanation,
    recommendation,
  });
}

export function analyzeCredentials(parsed: ParsedDiff): Finding[] {
  const findings: Finding[] = [];

  for (const file of parsed.files) {
    const additions = getChangedLines(file, 'addition');
    const path = normalizePath(file.path);

    if (
      file.changeType === 'added' &&
      /(?:^|\/)\.env(?:\.[^/]+)?$/i.test(path) &&
      !/(?:example|sample|template|test|fixture)/i.test(path)
    ) {
      findings.push(
        credentialFinding(
          'credentials.env-file-added',
          'Environment file added to version control',
          'High',
          file.path,
          additions[0]?.line ?? null,
          `added file: ${file.path}`,
          'Environment files commonly contain deployment credentials. This heuristic needs confirmation; the file may contain only non-sensitive settings.',
          'Review the entire file, move secrets to the deployment secret store, and ignore the environment file if it is not intended for version control.',
        ),
      );
    }

    for (const changed of additions) {
      const content = changed.content;

      if (/-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/.test(content)) {
        if (!isPlaceholder(content, file.path)) {
          findings.push(
            credentialFinding(
              'credentials.private-key',
              'Private-key material may have been added',
              'Critical',
              file.path,
              changed.line,
              content,
              'A private-key header appears on an added line. Confirm whether usable key material is present; this finding is not proof that the key is valid.',
              'Remove the key from the change and, if it was usable, revoke or rotate it before merging.',
            ),
          );
        }
      }

      const awsKeys = content.match(/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g) ?? [];
      for (const key of awsKeys) {
        if (isPlaceholder(`${content} ${key}`, file.path)) continue;
        const isSynthetic = isObviouslySyntheticCredential(key);
        findings.push(
          credentialFinding(
            'credentials.aws-access-key',
            isSynthetic
              ? 'Obviously synthetic AWS-key-shaped value added'
              : 'AWS access-key-shaped value added',
            isSynthetic ? 'Low' : 'Critical',
            file.path,
            changed.line,
            content,
            isSynthetic
              ? 'The value matches an AWS access-key shape but its body is one repeated character, which strongly suggests deliberately invalid test data. Confirm that it cannot be used outside the fixture.'
              : 'The added value matches the shape of an AWS access key ID. Confirm whether it is active; format matching alone cannot establish validity.',
            isSynthetic
              ? 'Keep the synthetic intent explicit and use an unmistakable placeholder when exact key shape is unnecessary.'
              : 'Remove it from source control and rotate the related credential if it is genuine.',
          ),
        );
      }

      const githubTokens =
        content.match(/\b(?:gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{20,255})\b/g) ??
        [];
      for (const token of githubTokens) {
        if (isPlaceholder(`${content} ${token}`, file.path)) continue;
        const isSynthetic = isObviouslySyntheticCredential(token);
        findings.push(
          credentialFinding(
            'credentials.github-token',
            isSynthetic
              ? 'Obviously synthetic GitHub-token-shaped value added'
              : 'GitHub-token-shaped value added',
            isSynthetic ? 'Low' : 'Critical',
            file.path,
            changed.line,
            content,
            isSynthetic
              ? 'The token-shaped value contains one repeated character, which strongly suggests deliberately invalid test data. Confirm that it remains fixture-only.'
              : 'The added value matches a common GitHub token format. Confirm whether it is active; the rule does not validate the token.',
            isSynthetic
              ? 'Keep the test-only intent explicit and prefer an unmistakable placeholder when exact token shape is unnecessary.'
              : 'Remove the value and revoke or rotate it through GitHub if it is genuine.',
          ),
        );
      }

      const databaseUrl = content.match(
        /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis):\/\/([^\s:@/]+):([^\s@/]+)@/i,
      );
      if (
        databaseUrl !== null &&
        !/[${}%]/.test(databaseUrl[1] ?? '') &&
        !/[${}%]/.test(databaseUrl[2] ?? '') &&
        !isPlaceholder(content, file.path)
      ) {
        findings.push(
          credentialFinding(
            'credentials.database-url',
            'Database URL appears to contain credentials',
            'Critical',
            file.path,
            changed.line,
            content,
            'A newly added database connection string appears to embed both a username and password. Confirm whether the values are real.',
            'Reference credentials through an approved secret source and rotate the password if it was exposed.',
          ),
        );
      }

      const bearer = content.match(/\bBearer\s+([A-Za-z0-9._~+/=-]{12,})/i);
      if (
        bearer !== null &&
        !content.includes('${') &&
        !isPlaceholder(`${content} ${bearer[1] ?? ''}`, file.path)
      ) {
        const bearerValue = bearer[1] ?? '';
        const isSynthetic = isObviouslySyntheticCredential(bearerValue);
        findings.push(
          credentialFinding(
            'credentials.bearer-token',
            isSynthetic
              ? 'Obviously synthetic bearer-token-shaped value added'
              : 'Literal bearer token may have been added',
            isSynthetic ? 'Low' : 'Critical',
            file.path,
            changed.line,
            content,
            isSynthetic
              ? 'The literal token contains one repeated character, strongly suggesting intentionally invalid test data. Confirm that it remains fixture-only.'
              : 'An added Authorization value contains a literal bearer-token-shaped value. Confirm whether the token is usable.',
            isSynthetic
              ? 'Prefer an unmistakable placeholder unless the test requires an exact bearer-token shape.'
              : 'Replace the literal with a secret reference and revoke or rotate it if it is genuine.',
          ),
        );
      }

      const assignment = content.match(
        /\b(api[_-]?key|secret(?:[_-]?key)?|password|passwd|token|client[_-]?secret)\b\s*[:=]\s*["'`]([^"'`\r\n]{8,})["'`]/i,
      );
      if (assignment !== null) {
        const assignedValue = assignment[2] ?? '';
        const isReference =
          /(?:process\.env|import\.meta\.env|os\.(?:environ|getenv)|ENV\[|secret\(|vault|\$\{|<%)/i.test(
            assignedValue,
          );
        const hasCredentialLikeValue =
          assignedValue.length >= 12 &&
          /[A-Za-z]/.test(assignedValue) &&
          /(?:\d|[^A-Za-z\s])/.test(assignedValue);
        if (
          !isReference &&
          hasCredentialLikeValue &&
          !isPlaceholder(`${content} ${assignedValue}`, file.path)
        ) {
          findings.push(
            credentialFinding(
              'credentials.hardcoded-secret',
              'Credential-like literal assigned in code',
              'High',
              file.path,
              changed.line,
              content,
              'A sensitive-name assignment contains a non-placeholder literal with credential-like complexity. This needs human confirmation and is not proof of a live secret.',
              'Use a runtime secret source; if the literal is genuine, remove and rotate it before merging.',
            ),
          );
        }
      }
    }
  }

  return uniqueByRuleFileLine(findings);
}
