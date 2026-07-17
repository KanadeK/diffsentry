export type ChangeType = 'added' | 'deleted' | 'modified' | 'renamed' | 'binary';

export type DiffLineType = 'addition' | 'deletion' | 'context';

export interface DiffLine {
  type: DiffLineType;
  content: string;
  oldLineNumber: number | null;
  newLineNumber: number | null;
}

export interface DiffHunk {
  header: string;
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  lines: DiffLine[];
}

export interface ParsedFile {
  path: string;
  oldPath: string | null;
  newPath: string | null;
  changeType: ChangeType;
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
  isBinary: boolean;
}

export interface ParsedDiff {
  files: ParsedFile[];
  additions: number;
  deletions: number;
  warnings: string[];
}

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low' | 'Info';

export type RiskCategory =
  | 'credentials'
  | 'dangerous-commands'
  | 'ci'
  | 'infrastructure'
  | 'database'
  | 'auth'
  | 'dependencies'
  | 'tests'
  | 'maintainability';

export interface Finding {
  ruleId: string;
  category: RiskCategory;
  severity: Severity;
  title: string;
  file: string;
  line: number | null;
  evidence: string;
  explanation: string;
  recommendation: string;
  scoreContribution: number;
}

export interface ScoreContribution {
  ruleId: string;
  file: string;
  severity: Severity;
  raw: number;
  applied: number;
  cap: number;
}

export type RiskBand = 'Low' | 'Moderate' | 'High' | 'Critical attention';

export interface ScoreResult {
  score: number;
  band: RiskBand;
  contributions: ScoreContribution[];
}

export interface AnalysisResult {
  parsed: ParsedDiff;
  findings: Finding[];
  score: ScoreResult;
}

export interface ReportOptions {
  locale: 'en' | 'zh-CN';
  generatedAt?: Date;
}
