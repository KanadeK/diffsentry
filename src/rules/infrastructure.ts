import type { Finding, ParsedDiff } from '../core/types';
import {
  createFinding,
  firstChangedLine,
  getChangedLines,
  isInfrastructureFile,
  normalizePath,
  pathEvidence,
  uniqueByRuleFileLine,
} from './helpers';

export function analyzeInfrastructure(parsed: ParsedDiff): Finding[] {
  const findings: Finding[] = [];

  for (const file of parsed.files) {
    const path = normalizePath(file.path);
    const additions = getChangedLines(file, 'addition');
    const hasRealChange = getChangedLines(file).length > 0 || file.isBinary;

    if (hasRealChange && isInfrastructureFile(path)) {
      findings.push(
        createFinding({
          ruleId: 'infrastructure.file-changed',
          category: 'infrastructure',
          severity: 'Info',
          title: 'Infrastructure configuration changed',
          file: file.path,
          line: firstChangedLine(file),
          evidence: pathEvidence(file),
          explanation:
            'Terraform, Kubernetes, Docker, Helm, or Nginx configuration changed. This is a scope reminder, not a security conclusion.',
          recommendation:
            'Have an infrastructure owner review the plan, runtime privileges, network exposure, and rollback procedure.',
        }),
      );
    }

    if (
      hasRealChange &&
      /(?:^|\/)(?:prod|production)(?:\/|[._-])/i.test(path) &&
      /(?:\.ya?ml|\.json|\.toml|\.ini|\.conf|\.env|\.tf(?:vars)?|Dockerfile)$/i.test(path)
    ) {
      findings.push(
        createFinding({
          ruleId: 'infrastructure.production-config-changed',
          category: 'infrastructure',
          severity: 'Medium',
          title: 'Production configuration changed',
          file: file.path,
          line: firstChangedLine(file),
          evidence: pathEvidence(file),
          explanation:
            'The changed path appears to target production. Path naming is heuristic, so confirm the actual deployment scope.',
          recommendation:
            'Review the production diff, deployment sequencing, monitoring, and rollback plan before merging.',
        }),
      );
    }

    for (const changed of additions) {
      const content = changed.content;
      if (/^\s*#/.test(content)) continue;

      if (/\bprivileged\s*:\s*true\b/i.test(content) || /--privileged\b/i.test(content)) {
        findings.push(
          createFinding({
            ruleId: 'infrastructure.privileged-container',
            category: 'infrastructure',
            severity: 'High',
            title: 'Privileged container mode added',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'Privileged mode substantially weakens container isolation. Confirm that the workload and environment require it.',
            recommendation:
              'Remove privileged mode and grant only the specific Linux capabilities, devices, or mounts required.',
          }),
        );
      }

      if (/\/var\/run\/docker\.sock(?:\s|:|$)/i.test(content)) {
        findings.push(
          createFinding({
            ruleId: 'infrastructure.docker-socket-mounted',
            category: 'infrastructure',
            severity: 'High',
            title: 'Docker daemon socket mount added',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'Access to the Docker socket commonly permits control over the host daemon. Confirm the trust boundary and necessity.',
            recommendation:
              'Avoid the socket mount or use a narrowly authorized proxy/rootless build service with an isolated daemon.',
          }),
        );
      }

      if (
        /(?:^|\s)USER\s+(?:0|root)\s*$/i.test(content) ||
        /^\s*user\s*:\s*["']?(?:0|root)["']?\s*(?:#.*)?$/i.test(content) ||
        /^\s*runAsUser\s*:\s*0\s*(?:#.*)?$/i.test(content)
      ) {
        findings.push(
          createFinding({
            ruleId: 'infrastructure.container-root-user',
            category: 'infrastructure',
            severity: 'Medium',
            title: 'Container explicitly runs as root',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'The added configuration explicitly selects UID 0/root. Some images require it, but the resulting host and volume impact needs review.',
            recommendation:
              'Use a dedicated non-root UID and set filesystem ownership/capabilities to the minimum required.',
          }),
        );
      }

      if (
        /(?:0\.0\.0\.0:\d{2,5}|--host(?:=|\s+)0\.0\.0\.0\b|\blisten\b[^\r\n]*0\.0\.0\.0|\bhost\s*[:=]\s*["']?0\.0\.0\.0)/i.test(
          content,
        )
      ) {
        findings.push(
          createFinding({
            ruleId: 'infrastructure.wildcard-listener',
            category: 'infrastructure',
            severity: 'Medium',
            title: 'Service may listen on all network interfaces',
            file: file.path,
            line: changed.line,
            evidence: content,
            explanation:
              'A wildcard bind address was added. Whether this is externally reachable depends on network controls, so exposure must be confirmed.',
            recommendation:
              'Bind to the required interface only, or document and verify the firewall, ingress, and authentication controls.',
          }),
        );
      }
    }
  }

  return uniqueByRuleFileLine(findings);
}
