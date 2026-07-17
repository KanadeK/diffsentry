# Security Policy

## Supported versions

Security fixes are developed for the latest released major version. Before a first public release, report issues against the current `main` branch.

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |
| < 0.1.0 | No        |

## Reporting a vulnerability privately

**Do not open a public issue containing a real secret, private diff, proprietary source code, exploit details, or personal data.**

Use GitHub Private Vulnerability Reporting / Security Advisories:

`https://github.com/KanadeK/diffsentry/security/advisories/new`

If private vulnerability reporting is unavailable, do not disclose sensitive details in a public issue. Open a minimal issue asking the maintainer to enable a private reporting channel.

Include only the minimum information needed to reproduce the issue:

- affected version or commit;
- security impact and preconditions;
- a minimal synthetic reproduction;
- relevant browser and operating-system details;
- suggested mitigation, if known.

Please do not attach a real customer patch or active credential. Replace sensitive values with unmistakably invalid synthetic data while preserving the relevant shape.

Maintainers should acknowledge a complete private report, assess scope, and coordinate disclosure and remediation through the advisory. Response times are not guaranteed until the project publishes an explicit maintainer service level.

## Security properties and scope

DiffSentry is designed to process diff content locally in browser memory. It has no application backend, upload endpoint, telemetry, or diff persistence. Only theme and language preferences may be stored locally.

A change that sends, logs, persists, embeds, or exposes imported diff content outside the active page is security-sensitive and should be reported privately.

DiffSentry is **not** a complete security audit tool. Its deterministic heuristics can miss risky changes and can flag benign ones. A low score is not proof of safety, a high score is not proof of a vulnerability, and credential-shaped matches are not validity checks. Use normal code review, secret scanning, dependency review, testing, and organization-specific controls alongside it.

## Safe research

Good-faith research using synthetic inputs and a local build is welcome. Do not test with data or systems you do not own, attempt to access another person's content, or publish an unpatched vulnerability before maintainers have had a reasonable opportunity to respond.
