import type { Finding, ParsedDiff, Severity } from '../core/types';
import { createFinding, getAllChangedLines, uniqueByRuleFileLine } from './helpers';

interface CommandCheck {
  ruleId: string;
  title: string;
  severity: Severity;
  pattern: RegExp;
  explanation: string;
  recommendation: string;
}

const commandChecks: CommandCheck[] = [
  {
    ruleId: 'commands.download-pipe-shell',
    title: 'Downloaded content is piped to a shell',
    severity: 'High',
    pattern: /\b(?:curl|wget)\b[^\r\n|]*\|\s*(?:sudo\s+)?(?:ba|z|k|c)?sh\b/i,
    explanation:
      'An added command downloads content and executes it without a review step. Confirm the source, integrity controls, and intended execution path.',
    recommendation:
      'Download to a file, verify a pinned checksum or signature, inspect it, and then invoke the required interpreter explicitly.',
  },
  {
    ruleId: 'commands.eval',
    title: 'Dynamic eval execution added',
    severity: 'High',
    pattern: /(?:^|[;&|\s])eval(?:\s|\()/i,
    explanation:
      'Dynamic evaluation can turn data into executable code. The rule cannot determine whether the input is attacker-controlled, so this needs manual review.',
    recommendation:
      'Use a parser or an explicit command/operation allowlist instead of dynamic evaluation.',
  },
  {
    ruleId: 'commands.rm-rf',
    title: 'Recursive forced deletion added',
    severity: 'High',
    pattern:
      /(?:^|[;&|\s])rm\s+(?=[^\r\n]*-[A-Za-z]*r)(?=[^\r\n]*-[A-Za-z]*f)|(?:^|[;&|\s])rm\s+-rf\b/i,
    explanation:
      'A recursive forced deletion can remove more data than intended if its target expands unexpectedly. Confirm the target and safeguards.',
    recommendation:
      'Validate the resolved target, constrain it to the intended workspace, and prefer a narrower non-forced deletion.',
  },
  {
    ruleId: 'commands.chmod-777',
    title: 'World-writable permission change added',
    severity: 'High',
    pattern: /\bchmod\s+(?:-[A-Za-z]+\s+)*0?777\b/i,
    explanation:
      'Mode 777 grants write access to every local user. Confirm that such broad permissions are actually required.',
    recommendation:
      'Grant only the owner/group permissions the process needs and document the ownership model.',
  },
  {
    ruleId: 'commands.powershell-download-execute',
    title: 'PowerShell download-and-execute pattern added',
    severity: 'High',
    pattern:
      /(?:\b(?:iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^\r\n|]*\|\s*(?:iex|Invoke-Expression)\b|\b(?:iex|Invoke-Expression)\b[^\r\n]*(?:DownloadString|DownloadData|WebClient))/i,
    explanation:
      'The command appears to execute network-fetched content directly. Confirm the endpoint, pinning, and integrity checks.',
    recommendation:
      'Save the content, verify a trusted signature or checksum, and execute only the verified artifact.',
  },
  {
    ruleId: 'commands.tls-verification-disabled',
    title: 'TLS or certificate verification may be disabled',
    severity: 'High',
    pattern:
      /(?:\bcurl\b[^\r\n]*(?:\s-k(?:\s|$)|--insecure\b)|\bwget\b[^\r\n]*--no-check-certificate\b|\bverify\s*=\s*False\b|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*["']?0|sslVerify\s+(?:false|0)\b|rejectUnauthorized\s*:\s*false\b)/i,
    explanation:
      'This added setting may bypass certificate validation, allowing an untrusted endpoint to impersonate the expected service.',
    recommendation:
      'Restore verification and install or reference the correct trusted CA certificate instead of bypassing checks.',
  },
  {
    ruleId: 'commands.sensitive-value-logged',
    title: 'Sensitive environment value may be written to logs',
    severity: 'High',
    pattern:
      /(?:\b(?:echo|printf)\b[^\r\n]*(?:\$(?:\{)?(?:[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_KEY|PRIVATE_KEY)[A-Z0-9_]*)|\$\{\{\s*secrets\.)|\b(?:console\.log|print|logger\.(?:debug|info|warn|error))\s*\([^\r\n]*(?:process\.env|os\.environ|secrets\.)[^\r\n]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_KEY|PRIVATE_KEY))/i,
    explanation:
      'The new log command references a variable whose name suggests sensitive content. Confirm what reaches logs; variable names are only a heuristic.',
    recommendation:
      'Remove the output or log a non-sensitive status value with explicit redaction.',
  },
];

export function analyzeDangerousCommands(parsed: ParsedDiff): Finding[] {
  const findings: Finding[] = [];

  for (const changed of getAllChangedLines(parsed, 'addition')) {
    for (const check of commandChecks) {
      check.pattern.lastIndex = 0;
      if (!check.pattern.test(changed.content)) continue;
      findings.push(
        createFinding({
          ruleId: check.ruleId,
          category: 'dangerous-commands',
          severity: check.severity,
          title: check.title,
          file: changed.file.path,
          line: changed.line,
          evidence: changed.content,
          explanation: check.explanation,
          recommendation: check.recommendation,
        }),
      );
    }
  }

  return uniqueByRuleFileLine(findings);
}
