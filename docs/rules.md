# Rule catalog

This catalog documents the stable rule IDs emitted by DiffSentry. Rules are deterministic review heuristics: a finding means “inspect this change,” not “a vulnerability has been proven.” Default severities prioritize review effort and are not exploitability or probability estimates.

Line rules inspect parsed additions (or deletions where explicitly noted), not raw diff text or unchanged context. File and change-set rules are identified below. Evidence is whitespace-normalized, length-limited, and passed through credential redaction before display or report generation.

## Credentials and sensitive information

Common placeholder markers such as `example`, `sample`, `placeholder`, `your_token_here`, and test fixtures are suppressed by credential rules. Credential-shaped values made from one repeated character are retained as explainable `Low` synthetic findings instead of being treated as real `Critical` exposure. This reduces noise but cannot establish whether any other value is active.

| ruleId                         | Default                  | Detection target                                                                           | Likely false positives                                                                   | Suggested review action                                                                                       |
| ------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `credentials.env-file-added`   | High                     | A newly added `.env` or `.env.*` file, excluding obvious example/template/test paths       | A committed file containing only non-sensitive defaults                                  | Inspect the full file; move sensitive values to an approved secret store and ignore private environment files |
| `credentials.private-key`      | Critical                 | A private-key PEM header on an added line                                                  | Deliberately synthetic documentation not marked as a placeholder                         | Remove the material; if usable, revoke or rotate the key before merge                                         |
| `credentials.aws-access-key`   | Critical / Low synthetic | Added `AKIA`/`ASIA` access-key-ID-shaped values                                            | Repeated-character synthetic values are retained at Low                                  | Confirm synthetic fixtures are obvious; remove and rotate genuine credentials                                 |
| `credentials.github-token`     | Critical / Low synthetic | Added common GitHub token shapes (`gh*_*` or `github_pat_*`)                               | Repeated-character synthetic values are retained at Low                                  | Keep fixtures unmistakably fake; remove and revoke or rotate genuine GitHub tokens                            |
| `credentials.database-url`     | Critical                 | A database connection URL with literal username and password                               | Local-only disposable credentials not labeled as a sample                                | Replace literals with a runtime secret reference and rotate exposed passwords                                 |
| `credentials.bearer-token`     | Critical / Low synthetic | A sufficiently long literal after `Bearer`                                                 | Repeated-character synthetic values are retained at Low                                  | Use obvious fixture text for tests; use a secret reference and revoke or rotate a genuine token               |
| `credentials.hardcoded-secret` | High                     | A complex literal assigned to a sensitive name such as API key, password, secret, or token | Non-secret identifiers, test constants, or encrypted values with sensitive-looking names | Confirm what the value represents, externalize secrets, and rotate genuine credentials                        |

## Dangerous commands

These rules operate on added lines in any changed text file. A command may be legitimate in a tightly controlled environment; reviewers should confirm inputs, scope, and integrity controls.

| ruleId                                 | Default | Detection target                                                                | Likely false positives                                      | Suggested review action                                                                       |
| -------------------------------------- | ------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `commands.download-pipe-shell`         | High    | `curl` or `wget` output piped directly to a shell                               | Trusted bootstrap scripts whose source is controlled        | Download separately, verify a pinned checksum/signature, inspect, then execute                |
| `commands.eval`                        | High    | Shell-style dynamic `eval` execution                                            | Evaluation of a fixed internal expression                   | Replace with parsing or an explicit operation allowlist; verify whether input is controllable |
| `commands.rm-rf`                       | High    | Recursive forced `rm` variants                                                  | Cleanup confined to a disposable, validated directory       | Resolve and validate the target; constrain deletion to the intended workspace                 |
| `commands.chmod-777`                   | High    | World-writable mode `777`                                                       | Short-lived isolated fixtures that truly require it         | Grant only the minimum owner/group mode and document ownership                                |
| `commands.powershell-download-execute` | High    | PowerShell web request or `WebClient` content executed directly                 | Controlled internal provisioning with out-of-band integrity | Save, authenticate, and verify the artifact before invocation                                 |
| `commands.tls-verification-disabled`   | High    | Common flags/settings that bypass TLS or certificate verification               | Temporary local development against a private CA            | Install the correct CA or trust configuration; restore verification                           |
| `commands.sensitive-value-logged`      | High    | Output statements referencing environment/secret variables with sensitive names | A misleading variable name whose value is non-sensitive     | Remove the output or log only an explicit, redacted status value                              |

## GitHub Actions and CI

These rules are scoped to `.github/workflows/*.yml` and `.yaml`. They identify trust-boundary changes that require manual confirmation; they do not claim a workflow is exploitable.

| ruleId                           | Default | Detection target                                                                                        | Likely false positives                                       | Suggested review action                                                                 |
| -------------------------------- | ------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `ci.write-all-permissions`       | High    | Added `permissions: write-all`                                                                          | A narrowly isolated administrative workflow                  | Replace with the smallest explicit permissions, preferably at job scope                 |
| `ci.pull-request-target`         | High    | Added `pull_request_target` trigger                                                                     | Metadata-only workflows that never execute pull-request code | Ensure untrusted code and event data cannot run with base-repository credentials        |
| `ci.permission-expanded`         | Medium  | An added explicit GitHub token permission with `write`                                                  | A required deployment/status permission                      | Confirm necessity, trust of inputs, and narrow job-level scope                          |
| `ci.third-party-action-unpinned` | Medium  | A non-GitHub/`actions` Action referenced by mutable tag or branch rather than a full commit SHA         | A repository policy that intentionally trusts version tags   | Review publisher and source, then pin the reviewed full commit SHA                      |
| `ci.secret-logged`               | High    | Output commands that directly reference `${{ secrets.* }}`                                              | Output relying on GitHub masking                             | Remove secret output; masking may fail after transformation                             |
| `ci.suspicious-shell-command`    | High    | Direct download/execute, recursive deletion, `chmod 777`, or dynamic PowerShell execution in a workflow | A controlled maintenance job with validated inputs           | Verify runner impact and untrusted inputs; use verified artifacts and narrower commands |

## Docker and infrastructure

Infrastructure path detection covers common Docker, Compose, Terraform, Kubernetes, Helm, and Nginx locations and extensions.

| ruleId                                     | Default | Detection target                                                                 | Likely false positives                                       | Suggested review action                                                        |
| ------------------------------------------ | ------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `infrastructure.file-changed`              | Info    | Any real change in a recognized infrastructure file                              | A documentation-like file under an infrastructure directory  | Ask an infrastructure owner to review plan, privileges, exposure, and rollback |
| `infrastructure.production-config-changed` | Medium  | A configuration path that appears to target `prod`/`production`                  | Naming that does not reflect deployment scope                | Confirm the true environment, sequencing, monitoring, and rollback plan        |
| `infrastructure.privileged-container`      | High    | `privileged: true` or `--privileged` on an added line                            | A dedicated low-risk hardware/CI workload                    | Remove privileged mode or grant only required devices/capabilities             |
| `infrastructure.docker-socket-mounted`     | High    | Added mount of `/var/run/docker.sock`                                            | An isolated builder explicitly designed around daemon access | Avoid the mount or use a narrowly authorized proxy/rootless isolated daemon    |
| `infrastructure.container-root-user`       | Medium  | Added Docker/Kubernetes/Compose configuration that explicitly selects UID 0/root | An image bootstrap step that later drops privileges          | Use a dedicated non-root UID and minimum filesystem/capability access          |
| `infrastructure.wildcard-listener`         | Medium  | A new `0.0.0.0` bind/listener                                                    | A local container whose published ports remain restricted    | Bind narrowly or verify firewall, ingress, and authentication controls         |

## Database changes

Database path detection covers migrations, schema/database directories, and common SQL/DDL files. SQL matching is syntactic and does not understand procedures or multi-line query semantics.

| ruleId                                 | Default | Detection target                                                                           | Likely false positives                                                                    | Suggested review action                                                               |
| -------------------------------------- | ------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `database.schema-or-migration-changed` | Info    | Any real change in a database/schema/migration path                                        | A non-executable note stored alongside migrations                                         | Review compatibility, deployment order, backups, and rollback behavior                |
| `database.drop-statement`              | High    | Added `DROP` for common database objects                                                   | Cleanup targeting a disposable test database                                              | Confirm environment and retention impact; prefer staged compatibility changes         |
| `database.truncate-statement`          | High    | Added `TRUNCATE` statement                                                                 | Explicit reset of disposable seed/test data                                               | Require environment guards, backup verification, and recovery plan                    |
| `database.delete-without-where`        | High    | A single added `DELETE FROM` line with no visible `WHERE`                                  | A multi-line statement whose `WHERE` is on a later line, or an intentional full purge     | Inspect the complete statement and require explicit scoping or operational safeguards |
| `database.destructive-migration`       | High    | Destructive SQL or schema operation inside a migration path                                | A safe staged operation in a disposable or already-drained environment                    | Validate compatibility, retained data, deployment order, and recovery                 |
| `database.rollback-not-evident`        | Medium  | Changed migration files with no recognizable down/rollback/undo implementation in the diff | Irreversible migrations, framework-managed rollback, or rollback covered outside the diff | Document and test rollback/recovery, or explain why forward-only recovery is safe     |

## Authentication and authorization

| ruleId                        | Default | Detection target                                                                                                                      | Likely false positives                                  | Suggested review action                                                                                          |
| ----------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `auth.sensitive-area-changed` | Medium  | Changed paths or lines associated with auth, login, session, permission, role, access control, middleware, CORS, CSRF, cookie, or JWT | Incidental naming, comments, or non-security middleware | Review trust boundaries, positive/negative authorization cases, session/cookie behavior, and corresponding tests |

This rule is explicitly a path-and-keyword heuristic. It is never a conclusion that the change contains an authentication vulnerability.

## Dependencies, build, and release

| ruleId                                    | Default | Detection target                                                            | Likely false positives                                                             | Suggested review action                                                                  |
| ----------------------------------------- | ------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `dependencies.file-changed`               | Info    | A dependency manifest or recognized lockfile changed                        | Metadata-only edits in a manifest                                                  | Review the resolved graph, provenance, constraints, licenses, and lockfile output        |
| `dependencies.added`                      | Medium  | A manifest line that looks like a newly added dependency                    | A moved/reformatted entry or non-package version field that resembles a dependency | Confirm necessity, owner, source, maintenance, license, and resolved version             |
| `dependencies.removed`                    | Low     | A manifest line that looks like a removed dependency                        | Reformatting, moving dependency groups, or a replacement in the same diff          | Run build/tests and remove stale imports/configuration                                   |
| `dependencies.build-config-changed`       | Low     | Recognized build-tool or build-system configuration changed                 | Formatting or comment-only changes represented as real diff lines                  | Run a clean supported-environment build and inspect artifacts/bundle changes             |
| `dependencies.release-config-changed`     | Medium  | Release, publish, changeset, npm, or release-workflow configuration changed | Documentation-only edits within a release workflow file                            | Confirm destination, triggers, credentials, permissions, artifacts, and dry-run behavior |
| `dependencies.version-changed`            | Low     | The `package.json` version value changed                                    | A deliberate version bump                                                          | Verify semantic-version intent, release notes, and publishing workflow                   |
| `dependencies.lockfile-only-large-change` | Medium  | At least 200 changed lines when every changed file is a lockfile            | Legitimate regeneration with a new package-manager version or platform metadata    | Regenerate with the documented tool and explain why the manifest is unchanged            |

## Test risk

Test path detection recognizes common test/spec directories and filename suffixes. Absence-of-test rules describe only what is visible in the submitted diff.

| ruleId                                    | Default | Detection target                                                                                  | Likely false positives                                                                  | Suggested review action                                               |
| ----------------------------------------- | ------- | ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `tests.file-deleted`                      | Medium  | A recognized test file was deleted                                                                | Tests consolidated or behavior intentionally removed                                    | Identify the behavior and preserve or replace equivalent coverage     |
| `tests.skip-added`                        | Medium  | Added skip/disabled markers in common JS/Python test styles                                       | A documented platform-specific quarantine                                               | Fix the cause or add a tracked, narrow reason and re-enable deadline  |
| `tests.only-added`                        | High    | Added `.only` focused-test marker                                                                 | A runner/configuration that ignores `.only`                                             | Remove the marker and run the complete suite                          |
| `tests.large-source-change-without-tests` | Medium  | At least 100 changed source lines with no recognized test-file change                             | Existing tests already cover behavior, or tests live in an unrecognized path/repository | Add/update tests or point reviewers to the existing coverage evidence |
| `tests.sensitive-change-without-tests`    | Medium  | Auth, database, payment, permission, or related sensitive source changes with no test-file change | Coverage outside the diff or generated tests                                            | Confirm positive, negative, boundary, failure, and rollback cases     |

## Maintainability and reviewability

| ruleId                                      | Default | Detection target                                               | Likely false positives                            | Suggested review action                                                  |
| ------------------------------------------- | ------- | -------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------ |
| `maintainability.todo-added`                | Low     | Added `TODO`, `FIXME`, or `HACK` marker                        | A deliberately tracked reminder                   | Resolve it or link context, owner, and follow-up issue                   |
| `maintainability.debug-output-added`        | Low     | Common ad-hoc debug printing or `debugger` on an added line    | Intentional production diagnostics                | Remove it or use structured logging with the right level and redaction   |
| `maintainability.very-large-file-diff`      | Medium  | At least 500 changed lines in one file                         | Generated/mechanical changes that cannot be split | Separate mechanical/generated work and provide focused review guidance   |
| `maintainability.high-file-churn`           | Low     | 200–499 changed lines in one file                              | Cohesive refactoring or formatting                | Separate behavior from mechanical edits where practical                  |
| `maintainability.unusually-large-deletion`  | Medium  | At least 250 deleted lines in one file                         | Intentional removal of obsolete/generated content | Review callers, safeguards, documentation, and replacement coverage      |
| `maintainability.binary-file-changed`       | Info    | A parsed binary file change                                    | Expected image or test asset updates              | Verify source, checksum, license, reproducibility, and necessity         |
| `maintainability.generated-or-archive-file` | Low     | Generated/vendor/build paths or compressed/compiled extensions | A required checked-in distribution or fixture     | Prefer reproducible generation; otherwise document and verify provenance |

## Severity and scoring notes

Base score contributions are Critical 35, High 20, Medium 10, Low 4, and Info 0. Repeated occurrences of the same rule in the same file are capped at 40 points before the overall score is capped at 100. The results UI exposes raw and applied contributions.

`Info` findings intentionally contribute no points: they preserve review context without inflating the score. Multiple rules may legitimately describe the same line from different review perspectives—for example a `DROP` statement in a migration can trigger the specific statement rule, destructive-migration review, migration-scope information, and missing-test/rollback heuristics.

> Risk score is a review aid, not a security verdict.
