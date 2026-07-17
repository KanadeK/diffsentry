import type { Finding, ParsedDiff, ParsedFile } from '../core/types';
import {
  createFinding,
  firstChangedLine,
  getChangedLines,
  isDependencyManifest,
  isLockfile,
  normalizePath,
  pathEvidence,
  uniqueByRuleFileLine,
} from './helpers';

const NON_DEPENDENCY_JSON_KEYS = new Set([
  'name',
  'version',
  'description',
  'author',
  'authors',
  'bin',
  'browser',
  'bugs',
  'config',
  'contributors',
  'engines',
  'exports',
  'files',
  'funding',
  'homepage',
  'keywords',
  'license',
  'type',
  'main',
  'module',
  'types',
  'private',
  'node',
  'npm',
  'packageManager',
  'publishConfig',
  'repository',
  'scripts',
]);

function dependencyName(file: ParsedFile, content: string): string | null {
  const path = normalizePath(file.path);
  const trimmed = content.trim();
  if (trimmed === '' || /^(?:#|\/\/)/.test(trimmed)) return null;

  if (/(?:^|\/)package\.json$/i.test(path)) {
    const match = trimmed.match(/^"([^"]+)"\s*:\s*"([^"]+)"\s*,?$/);
    if (match === null) return null;
    const name = match[1] ?? '';
    const value = match[2] ?? '';
    if (NON_DEPENDENCY_JSON_KEYS.has(name)) return null;
    if (
      !/^(?:[~^<>=*|\s]*\d|workspace:|file:|link:|https?:|git(?:\+|:)|github:|npm:)/i.test(value)
    ) {
      return null;
    }
    return name;
  }

  if (/requirements(?:-[^/]+)?\.txt$/i.test(path)) {
    const match = trimmed.match(/^([A-Za-z0-9_.-]+)\s*(?:\[[^\]]+\])?\s*(?:[=<>!~]=?|@)\s*\S+/);
    return match?.[1] ?? null;
  }

  if (/(?:^|\/)go\.mod$/i.test(path)) {
    const match = trimmed.match(/^(?:require\s+)?([^\s()]+)\s+v\d+\.\d+/);
    return match?.[1] ?? null;
  }

  if (/(?:^|\/)(?:Cargo\.toml|pyproject\.toml|Pipfile)$/i.test(path)) {
    const match = trimmed.match(/^([A-Za-z0-9_.-]+)\s*=\s*(?:["']\d|\{[^}]*\bversion\s*=)/);
    const name = match?.[1] ?? null;
    if (
      name === null ||
      /^(?:version|edition|name|description|license|authors|requires-python)$/i.test(name)
    ) {
      return null;
    }
    return name;
  }

  return null;
}

function isBuildConfig(path: string): boolean {
  const value = normalizePath(path);
  return /(?:^|\/)(?:vite|webpack|rollup|esbuild|babel|postcss|tsconfig|jsconfig|turbo|nx|gulp|grunt)(?:\.config)?(?:\.[^/]+)?$|(?:^|\/)(?:Makefile|CMakeLists\.txt|build\.gradle(?:\.kts)?|settings\.gradle(?:\.kts)?|pom\.xml)$/i.test(
    value,
  );
}

function isReleaseConfig(path: string): boolean {
  const value = normalizePath(path);
  return (
    /(?:^|\/)(?:\.releaserc(?:\.[^/]+)?|release\.config\.[^/]+|\.npmrc)$/i.test(value) ||
    /(?:^|\/)\.changeset(?:\/|$)/i.test(value) ||
    /(?:^|\/)\.github\/workflows\/[^/]*(?:release|publish)[^/]*\.ya?ml$/i.test(value)
  );
}

function declaredVersion(content: string): string | null {
  return content.match(/^\s*["']?version["']?\s*[:=]\s*["']([^"']+)["']/i)?.[1] ?? null;
}

export function analyzeDependencies(parsed: ParsedDiff): Finding[] {
  const findings: Finding[] = [];
  const changedFiles = parsed.files.filter(
    (file) => getChangedLines(file).length > 0 || file.isBinary,
  );

  for (const file of changedFiles) {
    if (isDependencyManifest(file.path) || isLockfile(file.path)) {
      findings.push(
        createFinding({
          ruleId: 'dependencies.file-changed',
          category: 'dependencies',
          severity: 'Info',
          title: 'Dependency manifest or lockfile changed',
          file: file.path,
          line: firstChangedLine(file),
          evidence: pathEvidence(file),
          explanation:
            'A dependency input or resolved lockfile changed. Confirm that the resulting package graph is intentional.',
          recommendation:
            'Review package provenance, version constraints, transitive changes, license impact, and the generated lockfile diff.',
        }),
      );
    }

    if (isDependencyManifest(file.path)) {
      for (const changed of getChangedLines(file)) {
        const name = dependencyName(file, changed.content);
        if (name === null) continue;
        const addition = changed.kind === 'addition';
        findings.push(
          createFinding({
            ruleId: addition ? 'dependencies.added' : 'dependencies.removed',
            category: 'dependencies',
            severity: addition ? 'Medium' : 'Low',
            title: addition ? 'Dependency appears to be added' : 'Dependency appears to be removed',
            file: file.path,
            line: changed.line,
            evidence: changed.content,
            explanation: addition
              ? `The changed manifest line looks like a new dependency (${name}). Confirm that the package and requested source/version are intended.`
              : `The changed manifest line looks like a removed dependency (${name}). Confirm that no build or runtime path still relies on it.`,
            recommendation: addition
              ? 'Review ownership, maintenance, source, exact resolved version, license, and necessity before accepting it.'
              : 'Run the relevant build and tests and remove any now-unused imports, configuration, or transitive assumptions.',
          }),
        );
      }
    }

    if (isBuildConfig(file.path)) {
      findings.push(
        createFinding({
          ruleId: 'dependencies.build-config-changed',
          category: 'dependencies',
          severity: 'Low',
          title: 'Build configuration changed',
          file: file.path,
          line: firstChangedLine(file),
          evidence: pathEvidence(file),
          explanation:
            'A build-tool configuration file changed. Confirm the generated artifacts, environment assumptions, and reproducibility.',
          recommendation:
            'Run a clean build for supported environments and inspect output and bundle changes.',
        }),
      );
    }

    const packageReleaseLine = /(?:^|\/)package\.json$/i.test(normalizePath(file.path))
      ? getChangedLines(file).find(({ content }) => /^\s*"publishConfig"\s*:/.test(content))
      : undefined;
    if (isReleaseConfig(file.path) || packageReleaseLine !== undefined) {
      findings.push(
        createFinding({
          ruleId: 'dependencies.release-config-changed',
          category: 'dependencies',
          severity: 'Medium',
          title: 'Release or publishing configuration changed',
          file: file.path,
          line: packageReleaseLine?.line ?? firstChangedLine(file),
          evidence: packageReleaseLine?.content ?? pathEvidence(file),
          explanation:
            'A release/publishing path changed. Confirm destinations, credentials, artifacts, and trigger conditions.',
          recommendation:
            'Review registry and permission scope, protect release triggers, and validate a dry run before publishing.',
        }),
      );
    }

    if (isDependencyManifest(file.path)) {
      const oldLine = getChangedLines(file, 'deletion').find(
        ({ content }) => declaredVersion(content) !== null,
      );
      const newLine = getChangedLines(file, 'addition').find(
        ({ content }) => declaredVersion(content) !== null,
      );
      const oldVersion = oldLine === undefined ? null : declaredVersion(oldLine.content);
      const newVersion = newLine === undefined ? null : declaredVersion(newLine.content);
      if (oldVersion !== null && newVersion !== null && oldVersion !== newVersion) {
        findings.push(
          createFinding({
            ruleId: 'dependencies.version-changed',
            category: 'dependencies',
            severity: 'Low',
            title: 'Package version changed',
            file: file.path,
            line: newLine?.line ?? null,
            evidence: `${oldVersion} -> ${newVersion}`,
            explanation:
              'The package version changed. Confirm that the release intent and semantic-version impact match the code changes.',
            recommendation:
              'Verify release notes, compatibility expectations, and publishing workflow before merging.',
          }),
        );
      }
    }
  }

  const onlyLockfiles =
    changedFiles.length > 0 && changedFiles.every((file) => isLockfile(file.path));
  const lockfileChangeSize = changedFiles.reduce(
    (total, file) => total + file.additions + file.deletions,
    0,
  );
  if (onlyLockfiles && lockfileChangeSize >= 200) {
    const file = changedFiles[0];
    if (file !== undefined) {
      findings.push(
        createFinding({
          ruleId: 'dependencies.lockfile-only-large-change',
          category: 'dependencies',
          severity: 'Medium',
          title: 'Large lockfile-only change',
          file: file.path,
          line: firstChangedLine(file),
          evidence: `${lockfileChangeSize} changed lockfile lines across ${changedFiles.length} file(s)`,
          explanation:
            'Only lockfiles changed and the diff is large. This can be a legitimate regeneration, but the initiating manifest change is not visible here.',
          recommendation:
            'Regenerate with the documented package-manager version and verify why the resolved graph changed without a manifest change.',
        }),
      );
    }
  }

  return uniqueByRuleFileLine(findings);
}
