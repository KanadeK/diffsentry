import { describe, expect, it } from 'vitest';
import { analyzeDiff } from '../core/analyzer';
import { parseUnifiedDiff } from '../core/diff-parser';
import type {
  ChangeType,
  DiffLine,
  Finding,
  ParsedDiff,
  ParsedFile,
  Severity,
} from '../core/types';
import { riskyDiff } from '../fixtures';
import { analyzeAuth } from './auth';
import { analyzeCi } from './ci';
import { analyzeCredentials } from './credentials';
import { analyzeDangerousCommands } from './dangerous-commands';
import { analyzeDatabase } from './database';
import { analyzeDependencies } from './dependencies';
import { analyzeInfrastructure } from './infrastructure';
import { analyzeMaintainability } from './maintainability';
import { analyzeTests } from './tests';

interface FileOptions {
  added?: string[];
  deleted?: string[];
  context?: string[];
  changeType?: ChangeType;
  binary?: boolean;
}

function makeFile(path: string, options: FileOptions = {}): ParsedFile {
  const added = options.added ?? [];
  const deleted = options.deleted ?? [];
  const context = options.context ?? [];
  const lines: DiffLine[] = [
    ...deleted.map((content, index) => ({
      type: 'deletion' as const,
      content,
      oldLineNumber: index + 1,
      newLineNumber: null,
    })),
    ...context.map((content, index) => ({
      type: 'context' as const,
      content,
      oldLineNumber: deleted.length + index + 1,
      newLineNumber: index + 1,
    })),
    ...added.map((content, index) => ({
      type: 'addition' as const,
      content,
      oldLineNumber: null,
      newLineNumber: context.length + index + 1,
    })),
  ];
  const changeType = options.changeType ?? 'modified';
  return {
    path,
    oldPath: changeType === 'added' ? null : path,
    newPath: changeType === 'deleted' ? null : path,
    changeType,
    additions: added.length,
    deletions: deleted.length,
    hunks:
      lines.length === 0
        ? []
        : [
            {
              header: '@@ -1 +1 @@',
              oldStart: 1,
              oldCount: deleted.length + context.length,
              newStart: 1,
              newCount: added.length + context.length,
              lines,
            },
          ],
    isBinary: options.binary ?? false,
  };
}

function makeDiff(...files: ParsedFile[]): ParsedDiff {
  return {
    files,
    additions: files.reduce((total, file) => total + file.additions, 0),
    deletions: files.reduce((total, file) => total + file.deletions, 0),
    warnings: [],
  };
}

function ruleIds(findings: Finding[]): string[] {
  return findings.map((finding) => finding.ruleId);
}

describe('credential rules', () => {
  it('detects private keys and known cloud-token formats on added lines', () => {
    const findings = analyzeCredentials(
      makeDiff(
        makeFile('src/config.ts', {
          added: [
            '-----BEGIN PRIVATE KEY-----',
            'const aws = "AKIAQWERTYUIOPASDFGH";',
            'const github = "ghp_a1B2c3D4e5F6g7H8i9J0k1L2m3N4";',
          ],
        }),
      ),
    );

    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'credentials.private-key',
        'credentials.aws-access-key',
        'credentials.github-token',
      ]),
    );
    expect(findings.find(({ ruleId }) => ruleId === 'credentials.github-token')?.severity).toBe(
      'Critical',
    );
  });

  it('detects embedded database, bearer, and generic credential literals', () => {
    const findings = analyzeCredentials(
      makeDiff(
        makeFile('src/config.ts', {
          added: [
            'DATABASE_URL="postgres://deploy:S3cur3-Pass-889@db.internal/app"',
            'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.payload.signature',
            'const password = "K8sP@ssw0rd-2026";',
          ],
        }),
      ),
    );

    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'credentials.database-url',
        'credentials.bearer-token',
        'credentials.hardcoded-secret',
      ]),
    );
  });

  it('flags a newly tracked real environment file but not a template', () => {
    const real = analyzeCredentials(
      makeDiff(makeFile('.env.production', { changeType: 'added', added: ['PORT=3000'] })),
    );
    const template = analyzeCredentials(
      makeDiff(makeFile('.env.example', { changeType: 'added', added: ['TOKEN=your_token_here'] })),
    );

    expect(ruleIds(real)).toContain('credentials.env-file-added');
    expect(template).toEqual([]);
  });

  it('ignores placeholders, environment references, fixture paths, and variable names alone', () => {
    const findings = analyzeCredentials(
      makeDiff(
        makeFile('src/test/fixtures/auth.ts', {
          added: [
            'const token = process.env.DEPLOY_TOKEN;',
            'const apiKey = "your_token_here";',
            'const password = "sample-password-123";',
            'let refreshToken: string;',
          ],
        }),
      ),
    );

    expect(findings).toEqual([]);
  });

  it('redacts and truncates credential evidence', () => {
    const raw = 'ghp_a1B2c3D4e5F6g7H8i9J0k1L2m3N4';
    const findings = analyzeCredentials(
      makeDiff(
        makeFile('config.ts', {
          added: [`const github = "${raw}"; // ${'X'.repeat(240)}`],
        }),
      ),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence).not.toContain(raw);
    expect(findings[0]?.evidence.length).toBeLessThanOrEqual(180);
  });

  it('downgrades the built-in all-zero synthetic token and keeps its evidence redacted', () => {
    const raw = 'ghp_000000000000000000000000000000000000';
    const findings = analyzeDiff(parseUnifiedDiff(riskyDiff));
    const credentialFindings = findings.filter(({ category }) => category === 'credentials');
    const githubFinding = credentialFindings.find(
      ({ ruleId }) => ruleId === 'credentials.github-token',
    );

    expect(credentialFindings.length).toBeGreaterThan(0);
    expect(credentialFindings.every(({ severity }) => severity !== 'Critical')).toBe(true);
    expect(githubFinding?.severity).toBe('Low');
    expect(githubFinding?.evidence).not.toContain(raw);
    expect(githubFinding?.evidence).toContain('…');
  });

  it('downgrades other single-character repeated token bodies without weakening real tokens', () => {
    const repeated = analyzeCredentials(
      makeDiff(
        makeFile('synthetic.ts', {
          added: ['const github = "ghp_ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ";'],
        }),
      ),
    );
    const real = analyzeCredentials(
      makeDiff(
        makeFile('config.ts', {
          added: ['const github = "ghp_a1B2c3D4e5F6g7H8i9J0k1L2m3N4";'],
        }),
      ),
    );

    expect(repeated[0]?.severity).toBe('Low');
    expect(real[0]?.severity).toBe('Critical');
  });
});

describe('dangerous command rules', () => {
  it('detects download execution, eval, destructive commands, and broad permissions', () => {
    const findings = analyzeDangerousCommands(
      makeDiff(
        makeFile('scripts/install.sh', {
          added: [
            'curl https://tools.invalid/install | sh',
            'eval "$INPUT"',
            'rm -rf "$TARGET"',
            'chmod 777 cache',
          ],
        }),
      ),
    );

    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'commands.download-pipe-shell',
        'commands.eval',
        'commands.rm-rf',
        'commands.chmod-777',
      ]),
    );
  });

  it('detects PowerShell download execution, disabled TLS checks, and secret logging', () => {
    const findings = analyzeDangerousCommands(
      makeDiff(
        makeFile('scripts/bootstrap.ps1', {
          added: [
            'Invoke-WebRequest https://tools.invalid/a.ps1 | Invoke-Expression',
            'curl --insecure https://internal.invalid',
            'echo "$DEPLOY_TOKEN"',
          ],
        }),
      ),
    );

    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'commands.powershell-download-execute',
        'commands.tls-verification-disabled',
        'commands.sensitive-value-logged',
      ]),
    );
  });

  it('does not treat context or removed commands as newly introduced risk', () => {
    const findings = analyzeDangerousCommands(
      makeDiff(
        makeFile('scripts/install.sh', {
          context: ['curl https://tools.invalid/install | sh', 'rm -rf "$TARGET"'],
          deleted: ['chmod 777 cache'],
          added: ['curl --fail --output tool.tar.gz https://tools.invalid/tool.tar.gz'],
        }),
      ),
    );

    expect(findings).toEqual([]);
  });
});

describe('CI rules', () => {
  it('detects broad permissions, privileged events, floating actions, secret output, and risky shell', () => {
    const findings = analyzeCi(
      makeDiff(
        makeFile('.github/workflows/ci.yml', {
          added: [
            'permissions: write-all',
            '  pull_request_target:',
            '  contents: write',
            '  - uses: third-party/tool@v3',
            '  - run: echo "${{ secrets.DEPLOY_TOKEN }}"',
            '  - run: curl https://tools.invalid/install | bash',
          ],
        }),
      ),
    );

    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'ci.write-all-permissions',
        'ci.pull-request-target',
        'ci.permission-expanded',
        'ci.third-party-action-unpinned',
        'ci.secret-logged',
        'ci.suspicious-shell-command',
      ]),
    );
  });

  it('accepts read-only permissions and commit-pinned third-party actions', () => {
    const findings = analyzeCi(
      makeDiff(
        makeFile('.github/workflows/ci.yaml', {
          added: [
            'permissions: read-all',
            '  contents: read',
            '  - uses: actions/checkout@v4',
            '  - uses: third-party/tool@0123456789abcdef0123456789abcdef01234567',
          ],
        }),
      ),
    );

    expect(findings).toEqual([]);
  });

  it('does not scan similarly named files outside the workflows directory', () => {
    const findings = analyzeCi(
      makeDiff(makeFile('docs/workflow-example.yml', { added: ['permissions: write-all'] })),
    );
    expect(findings).toEqual([]);
  });
});

describe('infrastructure rules', () => {
  it('detects elevated container privileges, host socket mounts, root, and wildcard listeners', () => {
    const findings = analyzeInfrastructure(
      makeDiff(
        makeFile('infra/production/docker-compose.yml', {
          added: [
            '    privileged: true',
            '    - /var/run/docker.sock:/var/run/docker.sock',
            '    user: root',
            '    ports: ["0.0.0.0:8080:8080"]',
          ],
        }),
      ),
    );

    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'infrastructure.file-changed',
        'infrastructure.production-config-changed',
        'infrastructure.privileged-container',
        'infrastructure.docker-socket-mounted',
        'infrastructure.container-root-user',
        'infrastructure.wildcard-listener',
      ]),
    );
  });

  it('does not flag least-privileged local-only container settings', () => {
    const findings = analyzeInfrastructure(
      makeDiff(
        makeFile('config/dev.yml', {
          added: ['privileged: false', 'user: "10001"', 'host: 127.0.0.1'],
        }),
      ),
    );

    expect(findings).toEqual([]);
  });

  it('reports ordinary Terraform changes as informational infrastructure scope', () => {
    const findings = analyzeInfrastructure(
      makeDiff(makeFile('terraform/main.tf', { added: ['resource "null_resource" "example" {}'] })),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      ruleId: 'infrastructure.file-changed',
      severity: 'Info',
    });
  });
});

describe('database rules', () => {
  it('detects destructive statements and a missing rollback in migrations', () => {
    const findings = analyzeDatabase(
      makeDiff(
        makeFile('db/migrations/004_cleanup.sql', {
          added: [
            'DROP TABLE legacy_accounts;',
            'TRUNCATE audit_events;',
            'DELETE FROM stale_sessions;',
          ],
        }),
      ),
    );

    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'database.schema-or-migration-changed',
        'database.drop-statement',
        'database.truncate-statement',
        'database.delete-without-where',
        'database.destructive-migration',
        'database.rollback-not-evident',
      ]),
    );
  });

  it('does not claim a WHERE-scoped delete lacks a predicate', () => {
    const findings = analyzeDatabase(
      makeDiff(
        makeFile('db/query.sql', { added: ['DELETE FROM sessions WHERE expires_at < NOW();'] }),
      ),
    );

    expect(ruleIds(findings)).not.toContain('database.delete-without-where');
  });

  it('recognizes an explicit down migration and ignores destructive words in comments', () => {
    const findings = analyzeDatabase(
      makeDiff(
        makeFile('db/migrations/005_accounts.ts', {
          added: ['// DROP TABLE is intentionally not used', 'export async function down() {', '}'],
        }),
      ),
    );

    expect(ruleIds(findings)).not.toContain('database.drop-statement');
    expect(ruleIds(findings)).not.toContain('database.rollback-not-evident');
  });

  it('does not count a deleted rollback file as an available rollback', () => {
    const findings = analyzeDatabase(
      makeDiff(
        makeFile('db/migrations/006_add_index.sql', {
          added: ['CREATE INDEX idx_name ON users(name);'],
        }),
        makeFile('db/migrations/006_rollback.sql', {
          changeType: 'deleted',
          deleted: ['DROP INDEX idx_name;'],
        }),
      ),
    );

    expect(ruleIds(findings)).toContain('database.rollback-not-evident');
  });
});

describe('authentication and authorization scope rule', () => {
  it('marks auth paths and clearly labels the result as a heuristic', () => {
    const findings = analyzeAuth(
      makeDiff(makeFile('src/auth/session.ts', { added: ['cookie.sameSite = "strict";'] })),
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]?.ruleId).toBe('auth.sensitive-area-changed');
    expect(findings[0]?.explanation).toMatch(/heuristic/i);
    expect(findings[0]?.explanation).toMatch(/not a security-vulnerability conclusion/i);
  });

  it('uses only changed lines, not an auth keyword present in context', () => {
    const findings = analyzeAuth(
      makeDiff(
        makeFile('src/format.ts', {
          context: ['const session = getSession();'],
          added: ['return input.trim();'],
        }),
      ),
    );

    expect(findings).toEqual([]);
  });
});

describe('dependency and release rules', () => {
  it('detects added and removed dependencies plus a package version change', () => {
    const findings = analyzeDependencies(
      makeDiff(
        makeFile('package.json', {
          deleted: ['  "version": "1.0.0",', '  "lodash": "^4.17.21",'],
          added: ['  "version": "2.0.0",', '  "left-pad": "^1.3.0",'],
        }),
      ),
    );

    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'dependencies.file-changed',
        'dependencies.added',
        'dependencies.removed',
        'dependencies.version-changed',
      ]),
    );
  });

  it('does not misclassify package metadata or script values as dependencies', () => {
    const findings = analyzeDependencies(
      makeDiff(
        makeFile('package.json', {
          deleted: ['  "description": "Old",'],
          added: [
            '  "description": "New",',
            '  "homepage": "https://project.invalid",',
            '  "build": "vite build",',
          ],
        }),
      ),
    );

    expect(ruleIds(findings)).not.toContain('dependencies.added');
    expect(ruleIds(findings)).not.toContain('dependencies.removed');
  });

  it('detects a large lockfile-only regeneration', () => {
    const findings = analyzeDependencies(
      makeDiff(
        makeFile('package-lock.json', {
          added: Array.from({ length: 200 }, (_, index) => `resolved-${index}`),
        }),
      ),
    );
    expect(ruleIds(findings)).toContain('dependencies.lockfile-only-large-change');
  });

  it('does not flag a small lockfile-only edit as a large regeneration', () => {
    const findings = analyzeDependencies(
      makeDiff(makeFile('pnpm-lock.yaml', { added: ['lockfileVersion: 9'] })),
    );
    expect(ruleIds(findings)).not.toContain('dependencies.lockfile-only-large-change');
  });

  it('detects build and publishing configuration paths', () => {
    const findings = analyzeDependencies(
      makeDiff(
        makeFile('vite.config.ts', { added: ['export default {};'] }),
        makeFile('.github/workflows/release.yml', { added: ['name: Release'] }),
      ),
    );
    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'dependencies.build-config-changed',
        'dependencies.release-config-changed',
      ]),
    );
  });

  it('detects manifest publishing settings and non-npm version changes', () => {
    const findings = analyzeDependencies(
      makeDiff(
        makeFile('package.json', { added: ['  "publishConfig": {'] }),
        makeFile('Cargo.toml', { deleted: ['version = "1.0.0"'], added: ['version = "1.1.0"'] }),
      ),
    );

    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'dependencies.release-config-changed',
        'dependencies.version-changed',
      ]),
    );
  });
});

describe('test-risk rules', () => {
  it('detects deleted, skipped, and focused tests', () => {
    const findings = analyzeTests(
      makeDiff(
        makeFile('src/old.test.ts', {
          changeType: 'deleted',
          deleted: ['it("worked", () => {});'],
        }),
        makeFile('src/new.test.ts', {
          added: ['describe.skip("flaky", () => {});', 'it.only("one", () => {});'],
        }),
      ),
    );

    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining(['tests.file-deleted', 'tests.skip-added', 'tests.only-added']),
    );
  });

  it('does not flag skip and only markers that are context or removed', () => {
    const findings = analyzeTests(
      makeDiff(
        makeFile('src/value.test.ts', {
          context: ['describe.skip("existing", () => {});'],
          deleted: ['it.only("old", () => {});'],
          added: ['it("new", () => {});'],
        }),
      ),
    );
    expect(ruleIds(findings)).not.toEqual(
      expect.arrayContaining(['tests.skip-added', 'tests.only-added']),
    );
  });

  it('detects a large source change with no test-file change', () => {
    const findings = analyzeTests(
      makeDiff(
        makeFile('src/processor.ts', {
          added: Array.from(
            { length: 100 },
            (_, index) => `export const value${index} = ${index};`,
          ),
        }),
      ),
    );
    expect(ruleIds(findings)).toContain('tests.large-source-change-without-tests');
  });

  it('detects sensitive code changes without corresponding tests', () => {
    const findings = analyzeTests(
      makeDiff(makeFile('src/payments/charge.ts', { added: ['export function charge() {}'] })),
    );
    expect(ruleIds(findings)).toContain('tests.sensitive-change-without-tests');
  });

  it('suppresses no-test heuristics when a test file changes', () => {
    const findings = analyzeTests(
      makeDiff(
        makeFile('src/auth/login.ts', { added: ['export function login() {}'] }),
        makeFile('src/auth/login.test.ts', { added: ['it("logs in", () => {});'] }),
      ),
    );
    expect(ruleIds(findings)).not.toContain('tests.sensitive-change-without-tests');
  });

  it('recognizes conventional root-level Python test names', () => {
    const findings = analyzeTests(
      makeDiff(
        makeFile('auth/login.py', { added: ['def login(): pass'] }),
        makeFile('test_login.py', { added: ['def test_login(): pass'] }),
      ),
    );
    expect(ruleIds(findings)).not.toContain('tests.sensitive-change-without-tests');
  });
});

describe('maintainability rules', () => {
  it('detects newly added work markers and debug output', () => {
    const findings = analyzeMaintainability(
      makeDiff(
        makeFile('src/service.ts', { added: ['// TODO: retry policy', 'console.log(result);'] }),
      ),
    );
    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining(['maintainability.todo-added', 'maintainability.debug-output-added']),
    );
  });

  it('does not flag existing markers in context or removed debug output', () => {
    const findings = analyzeMaintainability(
      makeDiff(
        makeFile('src/service.ts', {
          context: ['// FIXME: existing'],
          deleted: ['console.log(result);'],
          added: ['return result;'],
        }),
      ),
    );
    expect(findings).toEqual([]);
  });

  it('reports high per-file churn and unusually large deletion', () => {
    const churn = analyzeMaintainability(
      makeDiff(
        makeFile('src/generated-parser.ts', {
          added: Array.from({ length: 210 }, (_, index) => `const v${index} = ${index};`),
        }),
      ),
    );
    const deletion = analyzeMaintainability(
      makeDiff(
        makeFile('src/legacy.ts', {
          deleted: Array.from({ length: 250 }, (_, index) => `const old${index} = ${index};`),
        }),
      ),
    );

    expect(ruleIds(churn)).toContain('maintainability.high-file-churn');
    expect(ruleIds(deletion)).toContain('maintainability.unusually-large-deletion');
  });

  it('reports a very large single-file diff', () => {
    const findings = analyzeMaintainability(
      makeDiff(
        makeFile('src/compiler.ts', {
          added: Array.from({ length: 500 }, (_, index) => `const n${index} = ${index};`),
        }),
      ),
    );
    expect(ruleIds(findings)).toContain('maintainability.very-large-file-diff');
  });

  it('reports binary and generated/archive artifacts', () => {
    const findings = analyzeMaintainability(
      makeDiff(makeFile('dist/release.zip', { changeType: 'binary', binary: true })),
    );
    expect(ruleIds(findings)).toEqual(
      expect.arrayContaining([
        'maintainability.binary-file-changed',
        'maintainability.generated-or-archive-file',
      ]),
    );
  });
});

describe('combined deterministic analyzer', () => {
  it('exports analyzeDiff and sorts higher-severity findings first', () => {
    const findings = analyzeDiff(
      makeDiff(
        makeFile('src/config.ts', {
          added: ['// TODO: clean this up', 'const key = "AKIAQWERTYUIOPASDFGH";'],
        }),
      ),
    );
    expect(findings[0]?.severity).toBe('Critical');
    expect(ruleIds(findings)).toContain('maintainability.todo-added');
  });

  it('never turns a context-only risky line into a finding', () => {
    const findings = analyzeDiff(
      makeDiff(
        makeFile('src/format.ts', {
          context: ['const password = "R3al-Looking-Passw0rd";', 'rm -rf /tmp/cache'],
          added: ['return value.trim();'],
        }),
      ),
    );
    expect(findings).toEqual([]);
  });

  it('fills every finding field and uses the documented severity weights', () => {
    const findings = analyzeDiff(
      makeDiff(
        makeFile('.github/workflows/ci.yml', {
          added: ['permissions: write-all', '// TODO: narrow this permission'],
        }),
      ),
    );
    const weights: Record<Severity, number> = {
      Critical: 35,
      High: 20,
      Medium: 10,
      Low: 4,
      Info: 0,
    };

    expect(findings.length).toBeGreaterThan(0);
    for (const finding of findings) {
      expect(typeof finding.ruleId).toBe('string');
      expect(typeof finding.category).toBe('string');
      expect(typeof finding.severity).toBe('string');
      expect(typeof finding.title).toBe('string');
      expect(typeof finding.file).toBe('string');
      expect(typeof finding.evidence).toBe('string');
      expect(typeof finding.explanation).toBe('string');
      expect(typeof finding.recommendation).toBe('string');
      expect(finding.line === null || typeof finding.line === 'number').toBe(true);
      expect(finding.scoreContribution).toBe(weights[finding.severity]);
    }
  });
});
