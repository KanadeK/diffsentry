import type {
  DiffLine,
  Finding,
  ParsedDiff,
  ParsedFile,
  RiskCategory,
  Severity,
} from '../core/types';

export interface ChangedLine {
  file: ParsedFile;
  kind: 'addition' | 'deletion';
  content: string;
  line: number | null;
}

export interface FindingInput {
  ruleId: string;
  category: RiskCategory;
  severity: Severity;
  title: string;
  file: string;
  line?: number | null;
  evidence: string;
  explanation: string;
  recommendation: string;
}

export type RuleAnalyzer = (parsed: ParsedDiff) => Finding[];

const severityWeights: Record<Severity, number> = {
  Critical: 35,
  High: 20,
  Medium: 10,
  Low: 4,
  Info: 0,
};

const TEST_PATH_PATTERN =
  /(?:^|\/)(?:__tests__|tests?|specs?|fixtures?)(?:\/|$)|\.(?:test|spec)\.[cm]?[jt]sx?$|(?:^|\/)(?:test_[^/]+|[^/]+_test)\.(?:py|rb|go|rs|java|kt|php)$/i;

const LOCKFILE_PATTERN =
  /(?:^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|go\.sum|Pipfile\.lock|poetry\.lock|uv\.lock|composer\.lock|Gemfile\.lock)$/i;

const DEPENDENCY_MANIFEST_PATTERN =
  /(?:^|\/)(?:package\.json|requirements(?:-[^/]+)?\.txt|pyproject\.toml|Pipfile|Cargo\.toml|go\.mod|composer\.json|Gemfile|build\.gradle(?:\.kts)?|pom\.xml)$/i;

export function normalizePath(path: string): string {
  return path.replaceAll('\\', '/');
}

export function isTestFile(path: string): boolean {
  return TEST_PATH_PATTERN.test(normalizePath(path));
}

export function isLockfile(path: string): boolean {
  return LOCKFILE_PATTERN.test(normalizePath(path));
}

export function isDependencyManifest(path: string): boolean {
  return DEPENDENCY_MANIFEST_PATTERN.test(normalizePath(path));
}

export function isWorkflowFile(path: string): boolean {
  return /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(normalizePath(path));
}

export function isInfrastructureFile(path: string): boolean {
  const value = normalizePath(path);
  return (
    /(?:^|\/)(?:Dockerfile(?:\.[^/]+)?|docker-compose(?:\.[^/]+)?\.ya?ml)$/i.test(value) ||
    /\.(?:tf|tfvars|hcl)$/i.test(value) ||
    /(?:^|\/)(?:k8s|kubernetes|helm|terraform|infra|nginx)(?:\/|$)/i.test(value) ||
    /(?:^|\/)nginx(?:\.conf|\/)/i.test(value)
  );
}

export function isDatabaseFile(path: string): boolean {
  const value = normalizePath(path);
  return (
    /(?:^|\/)(?:migrations?|schema|database|db)(?:\/|\.|$)/i.test(value) ||
    /\.(?:sql|ddl)$/i.test(value)
  );
}

export function isSourceFile(path: string): boolean {
  const value = normalizePath(path);
  if (isTestFile(value) || isLockfile(value) || isDependencyManifest(value)) return false;
  return /\.(?:[cm]?[jt]sx?|py|rb|php|java|kt|kts|go|rs|cs|cpp|cc|c|h|swift|scala|vue|svelte)$/i.test(
    value,
  );
}

function lineNumber(line: DiffLine): number | null {
  return line.type === 'addition' ? line.newLineNumber : line.oldLineNumber;
}

export function getChangedLines(file: ParsedFile, kind?: 'addition' | 'deletion'): ChangedLine[] {
  const lines: ChangedLine[] = [];
  for (const hunk of file.hunks) {
    for (const line of hunk.lines) {
      if (line.type === 'context' || (kind !== undefined && line.type !== kind)) continue;
      lines.push({
        file,
        kind: line.type,
        content: line.content,
        line: lineNumber(line),
      });
    }
  }
  return lines;
}

export function getAllChangedLines(
  parsed: ParsedDiff,
  kind?: 'addition' | 'deletion',
): ChangedLine[] {
  return parsed.files.flatMap((file) => getChangedLines(file, kind));
}

export function firstChangedLine(file: ParsedFile): number | null {
  return getChangedLines(file)[0]?.line ?? null;
}

function maskValue(value: string): string {
  if (value.length <= 6) return '[redacted]';
  return `${value.slice(0, 4)}…${value.slice(-2)}`;
}

export function redactEvidence(raw: string, maximumLength = 180): string {
  let value = raw.trim().replace(/\s+/g, ' ');

  value = value.replace(/\b((?:AKIA|ASIA)[A-Z0-9]{16})\b/g, (match: string) => maskValue(match));
  value = value.replace(
    /\b((?:gh[pousr]_[A-Za-z0-9]{20,255}|github_pat_[A-Za-z0-9_]{20,255}))\b/g,
    (match: string) => maskValue(match),
  );
  value = value.replace(
    /(\bAuthorization\s*[:=]\s*["']?Bearer\s+)([^\s"']+)/gi,
    (_match: string, prefix: string, secret: string) => `${prefix}${maskValue(secret)}`,
  );
  value = value.replace(
    /(\bBearer\s+)([A-Za-z0-9._~+/=-]{8,})/gi,
    (_match: string, prefix: string, secret: string) => `${prefix}${maskValue(secret)}`,
  );
  value = value.replace(
    /(\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis):\/\/[^\s:@/]+:)([^\s@/]+)(@)/gi,
    '$1[redacted]$3',
  );
  value = value.replace(
    /(\b(?:api[_-]?key|secret|password|passwd|token|client[_-]?secret)\b\s*[:=]\s*["']?)([^\s"',;}]{8,})/gi,
    (_match: string, prefix: string, secret: string) => `${prefix}${maskValue(secret)}`,
  );

  if (value.length > maximumLength) return `${value.slice(0, maximumLength - 1)}…`;
  return value;
}

/** Identifies deliberately unusable values such as ghp_0000… or AKIAAAAA…. */
export function isObviouslySyntheticCredential(raw: string): boolean {
  const body = raw
    .trim()
    .replace(/^(?:(?:AKIA|ASIA)|gh[pousr]_|github_pat_|Bearer\s+)/i, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toLowerCase();
  return body.length >= 12 && new Set(body).size === 1;
}

export function createFinding(input: FindingInput): Finding {
  return {
    ruleId: input.ruleId,
    category: input.category,
    severity: input.severity,
    title: input.title,
    file: input.file,
    line: input.line ?? null,
    evidence: redactEvidence(input.evidence),
    explanation: input.explanation,
    recommendation: input.recommendation,
    scoreContribution: severityWeights[input.severity],
  };
}

export function pathEvidence(file: ParsedFile): string {
  return `${file.changeType}: ${file.path}`;
}

export function uniqueByRuleFileLine(findings: Finding[]): Finding[] {
  const seen = new Set<string>();
  return findings.filter((finding) => {
    const key = `${finding.ruleId}\u0000${finding.file}\u0000${finding.line ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
