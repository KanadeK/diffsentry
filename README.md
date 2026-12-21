# DiffSentry

> Local-first Git diff risk analyzer. Detect risky changes, explain why they matter, and generate a PR-ready review checklist.

[![CI](https://github.com/KanadeK/diffsentry/actions/workflows/ci.yml/badge.svg)](https://github.com/KanadeK/diffsentry/actions/workflows/ci.yml)
[![Pages](https://github.com/KanadeK/diffsentry/actions/workflows/pages.yml/badge.svg)](https://github.com/KanadeK/diffsentry/actions/workflows/pages.yml)
[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

[简体中文](README.zh-CN.md) · [Online demo](https://kanadek.github.io/diffsentry/) · [Repository](https://github.com/KanadeK/diffsentry)

![DiffSentry analyzing a synthetic risky diff](docs/screenshot.png)

DiffSentry reviews unified Git diffs entirely in the browser. It highlights changes that deserve extra human attention—such as credential-shaped values, destructive database statements, broad CI permissions, authentication changes, dependency edits, and missing tests—then turns the relevant findings into a Markdown review checklist.

It uses deterministic, explainable rules. It does **not** use AI, assign vulnerability probabilities, or replace a security review.

## Try it in 30 seconds

1. Paste a unified diff, drop a `.diff` or `.patch` file, or load one of the built-in synthetic examples.
2. Select **Analyze diff** (or press <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd>).
3. Filter the findings, inspect the evidence and recommendations, then copy or download the PR checklist.

Files are read with the browser's file APIs and are limited to 5 MiB by default. The risky demo contains deliberately invalid, all-zero credential-shaped data and reserved `.invalid` URLs; it contains no usable secret.

## Why DiffSentry

- **Explainable risk rules** — each finding includes a rule ID, severity, affected line, redacted evidence, rationale, recommendation, and score contribution.
- **PR-ready output** — the generated Markdown report contains the score, file statistics, relevant findings, and only the checklist items supported by the current diff.
- **Private by design** — analysis happens in memory in the current browser tab, with no backend, upload, account, telemetry, or diff persistence.
- **Review-focused navigation** — filter by severity, file, or category; search findings; expand evidence; and inspect per-file change statistics.
- **Bilingual and accessible** — English and Simplified Chinese UI, keyboard operation, visible focus states, screen-reader status messages, responsive layouts, and reduced-motion support.

## Privacy model

**Your code never leaves this browser.**

DiffSentry has no backend and makes no automated network request with imported content. It does not use analytics, cookies, remote fonts, external scripts, or browser storage for diffs, findings, or reports. Refreshing the page discards the analysis. Only the selected language and color theme may be saved in `localStorage`.

The optional repository link is configured at build time with `VITE_REPOSITORY_URL`; following that link is an explicit navigation away from the app.

See [Architecture: privacy boundary](docs/architecture.md#privacy-boundary) for the trust boundary and verification guidance.

## What it checks

Rules inspect actual added and deleted lines, plus narrowly scoped file-level and change-set heuristics. Context lines are not treated as changes.

| Category                 | Examples of review signals                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------------- |
| Credentials              | Private-key headers, token-shaped literals, credentialed database URLs, committed `.env` files          |
| Dangerous commands       | `curl`/`wget` piped to a shell, `eval`, recursive deletion, `chmod 777`, disabled TLS checks            |
| CI and GitHub Actions    | `write-all`, `pull_request_target`, broadened permissions, unpinned third-party actions, secret logging |
| Infrastructure           | Privileged containers, Docker socket mounts, root containers, broad binds, production config changes    |
| Database                 | `DROP`, `TRUNCATE`, unscoped `DELETE`, destructive migrations, missing rollback review                  |
| Authentication           | Auth, login, session, role, permission, CORS, CSRF, cookie, or JWT-sensitive changes                    |
| Dependencies and release | Manifest and lockfile edits, dependency additions/removals, build or release configuration changes      |
| Tests                    | Deleted tests, `.skip`/`.only`, sensitive or substantial source changes without related test changes    |
| Maintainability          | New TODOs, debug logging, unusually large diffs, binary or generated artifacts                          |

Path and keyword findings are prompts for human review, not statements that a vulnerability exists. The full catalog, including rule IDs and false-positive notes, is in [docs/rules.md](docs/rules.md).

## Risk score

The score is an explainable prioritization aid from 0 to 100:

| Severity | Base contribution |
| -------- | ----------------: |
| Critical |                35 |
| High     |                20 |
| Medium   |                10 |
| Low      |                 4 |
| Info     |                 0 |

Repeated findings from the same rule in the same file are capped so one pattern cannot dominate the result. The UI lists both raw and applied contributions.

|  Score | Label              |
| -----: | ------------------ |
|   0–19 | Low                |
|  20–39 | Moderate           |
|  40–69 | High               |
| 70–100 | Critical attention |

> Risk score is a review aid, not a security verdict.

## Local development

### Requirements

- Node.js 24.18.0 (also recorded in `.nvmrc`)
- npm 11.6.x

```bash
npm ci
npm run dev
```

Vite prints the local URL. No environment variable is required. To show a repository link in the UI, create `.env.local` without committing it:

```dotenv
VITE_REPOSITORY_URL=https://github.com/KanadeK/diffsentry
```

An empty value should keep the link hidden. Use only a repository URL you control.

### Commands

| Command                 | Purpose                                                      |
| ----------------------- | ------------------------------------------------------------ |
| `npm run dev`           | Start the local Vite development server                      |
| `npm run build`         | Type-check and create the production bundle                  |
| `npm run preview`       | Serve the production bundle locally                          |
| `npm run lint`          | Run ESLint with zero warnings allowed                        |
| `npm run format:check`  | Check formatting with Prettier                               |
| `npm run typecheck`     | Run TypeScript project checks                                |
| `npm run test`          | Run unit and component tests                                 |
| `npm run test:coverage` | Run tests with coverage thresholds                           |
| `npm run test:e2e`      | Run Playwright browser tests                                 |
| `npm run verify`        | Run lint, formatting, types, coverage, and build in sequence |

For a first E2E run, install the local Playwright browser once:

```bash
npx playwright install chromium
npm run test:e2e
```

## Architecture

```text
paste / FileReader / built-in fixture
                 │
                 ▼
        unified diff parser
                 │
                 ▼
      deterministic rule registry
                 │
        ┌────────┴────────┐
        ▼                 ▼
  capped risk score   dynamic checklist/report
        └────────┬────────┘
                 ▼
           React results UI
```

Parsing, findings, scoring, and report generation are framework-independent TypeScript modules under `src/core/` and `src/rules/`. React owns input, filtering, presentation, locale, and theme state. See [docs/architecture.md](docs/architecture.md) for the detailed data flow and extension guide.

## Current limitations

- DiffSentry analyzes the submitted patch, not the complete repository or runtime behavior.
- Pattern and path heuristics can miss risky changes or request review of benign changes.
- Credential-shaped values are never validated; a match does not prove that a secret is active.
- Binary changes can be flagged but their contents are not inspected.
- The parser targets standard unified Git diffs; vendor-specific review metadata may be ignored.
- It does not perform semantic code analysis, dependency vulnerability lookup, policy enforcement, or live CI inspection.

## Roadmap

- Versioned rule profiles and project-local rule configuration
- More precise ecosystem-specific dependency summaries
- Optional SARIF and machine-readable report export, still entirely local
- Expanded parser fixtures for uncommon rename and binary patch variants
- Additional accessible visual summaries without adding analytics or remote services

## Contributing

Issues and pull requests are welcome once the repository placeholders are configured. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before proposing a parser or rule change; every rule needs positive and non-matching tests, clear evidence handling, and a documented false-positive tradeoff.

## Security

Do not paste real private code or secrets into a public issue. Report security concerns through the private process in [SECURITY.md](SECURITY.md). DiffSentry is a review aid, not a complete security audit tool.

## License

Released under the [MITNC-1.0](LICENSE).

---

**中文简介：** DiffSentry 是一个完全在浏览器本地运行的 Git Diff 风险分析器。它使用可解释的确定性规则识别值得重点复核的变更，并生成 PR 审查清单；不会上传或持久化你的 diff。完整中文说明见 [README.zh-CN.md](README.zh-CN.md)。
