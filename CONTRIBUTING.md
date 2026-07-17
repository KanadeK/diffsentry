# Contributing to DiffSentry

Thank you for helping make code review more focused and private. This guide applies to code, rules, tests, documentation, and accessibility improvements.

## Before you start

- Search existing issues before opening a new one.
- Keep changes focused. Discuss broad rule-model or parser changes before investing in a large pull request.
- Never include real credentials, private source code, customer data, or proprietary diffs in an issue, fixture, screenshot, test, or commit.
- Use only synthetic values and reserved domains such as `.invalid` in security-related fixtures.
- Follow the [Code of Conduct](CODE_OF_CONDUCT.md) and the private reporting process in [SECURITY.md](SECURITY.md).

## Development setup

Requirements:

- Node.js 24.18.0
- npm 11.6.x

Install the locked dependency tree and start Vite:

```bash
npm ci
npm run dev
```

Install Chromium once before running browser tests:

```bash
npx playwright install chromium
```

Do not introduce a backend, analytics service, remote runtime asset, credential, or unnecessary runtime dependency. Imported diffs must remain in memory and must never be sent over the network or persisted.

## Making a change

1. Create a focused branch from the current default branch.
2. Add or update tests before relying on a behavior change.
3. Update `docs/rules.md` or `docs/architecture.md` when the public behavior or extension contract changes.
4. Run the complete local verification commands.
5. Describe the user impact, privacy impact, screenshots where relevant, and test evidence in the pull request.

### Adding or changing a rule

Every risk rule must:

- operate deterministically and be explainable without claiming that a vulnerability is proven;
- inspect actual additions/deletions rather than treating context lines as code changes;
- use a stable, category-prefixed `ruleId`;
- emit severity, file, line, redacted evidence, explanation, recommendation, and score contribution;
- minimize false positives with path, placeholder, or syntax checks where practical;
- include at least one positive unit test and one representative non-match test;
- confirm that credential evidence is masked and length-limited;
- document likely false positives and the expected reviewer action in `docs/rules.md`;
- add a dynamic checklist item only when the finding warrants one.

Use synthetic, unmistakably invalid strings for secret-shaped tests. Never copy a value from a real incident.

### Parser changes

Parser changes should preserve correct old/new line numbers and cover relevant Git variants. Add focused fixtures for additions, deletions, multiple files, `/dev/null`, renames, binary files, CRLF, and `No newline at end of file` as applicable.

### UI changes

- Keep English and Simplified Chinese translation keys complete.
- Use semantic controls and associated labels.
- Preserve visible keyboard focus, screen-reader announcements, WCAG AA contrast, and reduced-motion behavior.
- Check both 1440 × 1000 and 390 × 844 layouts.
- Do not use `dangerouslySetInnerHTML` for diff or report content.

## Quality gates

Run:

```bash
npm run verify
npm run test:e2e
```

`npm run verify` runs lint, formatting, TypeScript, unit coverage, and the production build in sequence. Pull requests should not lower the configured coverage thresholds for `src/core` and `src/rules`.

You can run a narrower check while iterating:

```bash
npm run test
npm run typecheck
npm run format:check
```

## Commit and pull request guidance

- Write concise imperative commit subjects.
- Keep formatting-only edits separate from behavioral changes when possible.
- Explain newly accepted false positives or false negatives.
- Link the issue being addressed, but do not place sensitive reproduction data in the issue or pull request.
- Check every applicable item in `.github/pull_request_template.md`.

Maintainers may ask for a smaller fixture, a clearer rule explanation, stronger redaction, or additional non-match tests before merging.
