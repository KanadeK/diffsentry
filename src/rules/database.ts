import type { Finding, ParsedDiff, ParsedFile } from '../core/types';
import {
  createFinding,
  firstChangedLine,
  getChangedLines,
  isDatabaseFile,
  normalizePath,
  pathEvidence,
  uniqueByRuleFileLine,
} from './helpers';

function isMigrationFile(file: ParsedFile): boolean {
  return /(?:^|\/)(?:migrations?|migrate)(?:\/|$)/i.test(normalizePath(file.path));
}

function containsRollbackImplementation(file: ParsedFile): boolean {
  if (file.changeType === 'deleted' || getChangedLines(file).length === 0) return false;
  if (/(?:^|[/_.-])(?:down|rollback|undo)(?:[/_.-]|$)/i.test(normalizePath(file.path))) {
    return true;
  }
  return getChangedLines(file, 'addition').some(({ content }) =>
    /(?:\b(?:async\s+)?(?:function\s+)?down\s*\(|\bdef\s+down\b|\bexports\.down\s*=|\brollback\s*[:=])/i.test(
      content,
    ),
  );
}

export function analyzeDatabase(parsed: ParsedDiff): Finding[] {
  const findings: Finding[] = [];
  const changedMigrations = parsed.files.filter(
    (file) =>
      file.changeType !== 'deleted' && isMigrationFile(file) && getChangedLines(file).length > 0,
  );
  const rollbackPresent = parsed.files.some(containsRollbackImplementation);

  for (const file of parsed.files) {
    const hasRealChange = getChangedLines(file).length > 0 || file.isBinary;
    if (hasRealChange && isDatabaseFile(file.path)) {
      findings.push(
        createFinding({
          ruleId: 'database.schema-or-migration-changed',
          category: 'database',
          severity: 'Info',
          title: 'Database schema or migration file changed',
          file: file.path,
          line: firstChangedLine(file),
          evidence: pathEvidence(file),
          explanation:
            'A database-related file changed. This path/extension heuristic is a prompt to review data compatibility and deployment order.',
          recommendation:
            'Review forward migration, compatibility during rollout, backup needs, and rollback behavior.',
        }),
      );
    }

    for (const changed of getChangedLines(file, 'addition')) {
      const content = changed.content;
      if (/^\s*(?:--|#|\/\/|\/\*)/.test(content)) continue;

      if (/\bDROP\s+(?:TABLE|DATABASE|SCHEMA|INDEX|COLUMN|VIEW|TYPE)\b/i.test(content)) {
        findings.push(
          createFinding({
            ruleId: 'database.drop-statement',
            category: 'database',
            severity: 'High',
            title: 'DROP statement added',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'The added statement may remove a database object. Confirm the target, environment, and data-retention impact.',
            recommendation:
              'Use a staged compatibility migration, preserve required data, and document a tested recovery or rollback plan.',
          }),
        );
      }

      if (/\bTRUNCATE\s+(?:TABLE\s+)?[A-Za-z_"`[]/i.test(content)) {
        findings.push(
          createFinding({
            ruleId: 'database.truncate-statement',
            category: 'database',
            severity: 'High',
            title: 'TRUNCATE statement added',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'TRUNCATE can remove all rows with limited recovery options. Confirm that this is intentional and correctly scoped.',
            recommendation:
              'Require an explicit operational plan, backup verification, environment guard, and tested recovery procedure.',
          }),
        );
      }

      if (/\bDELETE\s+FROM\s+[A-Za-z_"`[]/i.test(content) && !/\bWHERE\b/i.test(content)) {
        findings.push(
          createFinding({
            ruleId: 'database.delete-without-where',
            category: 'database',
            severity: 'High',
            title: 'DELETE statement lacks an obvious WHERE clause',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'The changed line starts a DELETE without an obvious WHERE clause on that line. A multi-line condition may exist, so manual confirmation is required.',
            recommendation:
              'Verify the complete statement and add an explicit, tested predicate or a documented intentional full-table operation.',
          }),
        );
      }

      if (
        isMigrationFile(file) &&
        /\b(?:DROP\s+(?:TABLE|DATABASE|SCHEMA|COLUMN)|TRUNCATE\b|DELETE\s+FROM\b|ALTER\s+TABLE\b[^;]*\bDROP\b)/i.test(
          content,
        )
      ) {
        findings.push(
          createFinding({
            ruleId: 'database.destructive-migration',
            category: 'database',
            severity: 'High',
            title: 'Migration contains a destructive operation',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'A migration adds an operation that may discard data or schema. The rule cannot determine whether a safe staged rollout already exists.',
            recommendation:
              'Confirm backups and recovery, use expand-and-contract where possible, and test the migration on production-like data.',
          }),
        );
      }
    }
  }

  if (!rollbackPresent) {
    for (const file of changedMigrations) {
      findings.push(
        createFinding({
          ruleId: 'database.rollback-not-evident',
          category: 'database',
          severity: 'Medium',
          title: 'Migration rollback is not evident in this diff',
          file: file.path,
          line: firstChangedLine(file),
          evidence: pathEvidence(file),
          explanation:
            'A migration changed, but this diff does not contain an obvious down/rollback file or method. Some migration systems intentionally use forward-only recovery.',
          recommendation:
            'Document and test either a rollback path or the forward-fix/recovery procedure before deployment.',
        }),
      );
    }
  }

  return uniqueByRuleFileLine(findings);
}
