# Architecture

DiffSentry is a static, local-first browser application. Its parser, rules, scoring, and report generation are deterministic TypeScript modules; React is the presentation layer. There is no server-side component.

## Design goals

1. **Keep imported code local.** Diff content is read into memory, analyzed in the active tab, and discarded on refresh.
2. **Make every result explainable.** A finding names the rule, changed line, redacted evidence, rationale, recommendation, and score contribution.
3. **Separate mechanics from presentation.** Core analysis can be tested without rendering React.
4. **Fail clearly.** Empty, oversized, unsupported, and unrecognized inputs produce actionable errors instead of partial success presented as certainty.
5. **Treat heuristics honestly.** Findings request human review; they do not claim to prove a vulnerability.

## Data flow

```mermaid
flowchart TD
    A["Paste, drop, or choose .diff/.patch"] --> B["Input validation (type, 5 MiB limit, non-empty)"]
    F["Bundled synthetic fixture"] --> B
    B --> C["In-memory unified diff text"]
    C --> D["Parser"]
    D --> E["Parsed files, hunks, changed lines, warnings"]
    E --> G["Deterministic rule registry"]
    G --> H["Findings with redacted evidence"]
    H --> I["Capped score calculation"]
    H --> J["Dynamic checklist and Markdown report"]
    E --> J
    E --> K["File and change statistics"]
    H --> L["Filters and finding views"]
    I --> L
    J --> L
    K --> L
```

The input component obtains text from one of three sources:

- direct paste or typing;
- a browser `FileReader` for a user-selected `.diff` or `.patch` file;
- a fixture bundled at build time with Vite's `?raw` import.

After basic validation, the same text follows the same parser and analyzer path regardless of its source. There is no upload path and no separate “demo” analyzer.

## Unified diff parsing

The parser is a small state machine rather than a general Git client. It normalizes CRLF and CR newlines for parsing, then recognizes these structural records:

- `diff --git a/... b/...` starts a file record;
- `---` and `+++` establish old and new paths, including `/dev/null`;
- `new file mode`, `deleted file mode`, and rename metadata refine the change type;
- `Binary files ... differ` and Git binary patch markers identify content the text analyzer cannot inspect;
- `@@ -oldStart,oldCount +newStart,newCount @@` starts a hunk;
- leading space, `+`, and `-` identify context, addition, and deletion lines within that hunk;
- `\ No newline at end of file` is recognized and ignored for line counting; it does not become a changed line.

Each hunk keeps independent old and new line cursors. A context line advances both cursors, a deletion advances only the old cursor, and an addition advances only the new cursor. The resulting changed line therefore carries the relevant old or new line number. File-level addition/deletion totals are derived from parsed hunk lines rather than trusting external metadata.

The parsed result reserves a warnings collection for non-fatal diagnostics. Structural inconsistencies and content without recognizable unified-diff changes raise a parse error instead of returning a misleading partial result. The parser does not execute Git, apply patches, or read the user's repository.

## Rule execution

The analyzer passes a `ParsedDiff` to a fixed registry of rule analyzers in `src/rules/`. Categories are credentials, dangerous commands, CI, infrastructure, database, authentication, dependencies, tests, and maintainability.

Line-level patterns operate on actual additions or deletions from parsed hunks. They do not scan raw diff headers or unchanged context as if those were new code. File-level and change-set rules may additionally use normalized paths, file state, aggregate change size, and whether related tests or rollback files changed.

Every emitted finding conforms to this shape:

```ts
interface Finding {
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
```

Rules should use shared helpers for path normalization, changed-line iteration, finding construction, evidence masking, and duplicate suppression. Credential evidence is truncated and masks recognized token, authorization, secret-assignment, and credentialed-URL shapes before it reaches the UI or report generator.

Placeholder detection deliberately suppresses common documentation values such as `example`, `sample`, `placeholder`, `your_token_here`, and test fixtures. Credential-shaped values made from one repeated character are retained as `Low` synthetic findings so the downgrade remains visible and explainable. This reduces noise but is not a validity check.

## Scoring

Severity provides the base contribution:

| Severity | Base weight |
| -------- | ----------: |
| Critical |          35 |
| High     |          20 |
| Medium   |          10 |
| Low      |           4 |
| Info     |           0 |

Scoring groups repeat findings by rule and file, applies a 40-point contribution ceiling to that group, and then caps the total at 100. The score result retains raw, applied, and cap values so the UI can explain exactly how the number was obtained.

The presentation bands are Low (0–19), Moderate (20–39), High (40–69), and Critical attention (70–100). These labels prioritize review effort; they are not likelihood estimates or security verdicts.

## Report and checklist generation

Report generation is a pure transformation of the parsed statistics, findings, score, and selected locale. It produces:

- a summary and the review-aid disclaimer;
- file, addition, deletion, and severity counts;
- findings with already-redacted evidence;
- checklist items selected from the categories and rule IDs that actually fired.

Copy uses the browser clipboard API and exposes success or failure through an accessible status message. Download creates an in-memory text `Blob`, triggers a local `diffsentry-report.md` download, and releases the object URL. Neither action sends the report to a service.

## UI state and preferences

The active diff, parsed output, findings, filters, and report remain React state in the current page. Navigation between input and results does not require a router or backend. Refreshing clears the input and result.

Only these preferences may be persisted:

- `language`: English or Simplified Chinese;
- `theme`: light or dark.

No storage key may contain diff text, file names from the diff, findings, evidence, score details, or generated reports.

## Privacy boundary

| Data or action             | Location                              | Persistence / network behavior                                |
| -------------------------- | ------------------------------------- | ------------------------------------------------------------- |
| Pasted diff                | Page memory                           | Cleared on refresh; never uploaded                            |
| Selected file              | Read by browser `FileReader`          | Original file is not modified or uploaded                     |
| Parsed model and findings  | Page memory                           | Cleared on refresh; never stored                              |
| Markdown report            | Page memory / explicit local download | Not transmitted by DiffSentry                                 |
| Language and theme         | `localStorage`                        | The only allowed persistent application state                 |
| Repository link            | Build-time configuration              | External navigation only after an explicit click              |
| Bundled application assets | Static host                           | No remote runtime font, script, icon, or analytics dependency |

Static hosting necessarily serves the application files, but analysis begins only after those assets are loaded. The application must not call `fetch`, `XMLHttpRequest`, `WebSocket`, or `sendBeacon` with user content. A release check searches for those APIs and reviews any future use explicitly.

## Adding a rule

1. Choose the narrowest existing category module in `src/rules/`.
2. Define a stable, lowercase, category-prefixed rule ID. Do not reuse an ID for a different meaning.
3. Decide whether the rule needs added lines, deleted lines, a path heuristic, or whole-change-set context.
4. Create findings through the shared helper so severity weights and evidence redaction stay consistent.
5. Phrase the explanation as a review request, not a vulnerability conclusion.
6. Add at least one positive unit test and one realistic non-match or placeholder test.
7. If the rule can see a credential-shaped value, add a test proving the emitted evidence is masked.
8. Add the rule to the registry and document it in [rules.md](rules.md), including false positives and reviewer action.
9. Update checklist mapping only if the finding implies a distinct, actionable review step.
10. Run `npm run verify` and `npm run test:e2e`.

## Verification strategy

- Parser tests cover file forms, hunk accounting, CRLF, line numbers, binary records, and invalid input.
- Rule tests pair positive cases with cases that should not match.
- Scoring tests prove per-rule/file ceilings and the global 100 cap.
- Report tests assert locale-aware summaries and checklist relevance.
- Component tests cover validation, keyboard operation, preference changes, and accessible status feedback.
- Playwright tests exercise complete user flows and desktop/mobile layouts against a production-like browser.
- CI repeats lint, formatting, type checking, coverage, build, and Playwright tests from the locked dependency tree.
