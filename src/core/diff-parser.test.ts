import { describe, expect, it } from 'vitest';

import { DiffParseError, parseUnifiedDiff } from './diff-parser';

describe('parseUnifiedDiff', () => {
  it('parses a normal modified file with exact line numbers and totals', () => {
    const parsed = parseUnifiedDiff(`diff --git a/src/math.ts b/src/math.ts
index 1111111..2222222 100644
--- a/src/math.ts
+++ b/src/math.ts
@@ -10,3 +10,4 @@ export function total() {
   const base = 1;
-  return base;
+  const fee = 2;
+  return base + fee;
 }
`);

    expect(parsed).toMatchObject({ additions: 2, deletions: 1, warnings: [] });
    expect(parsed.files).toHaveLength(1);
    expect(parsed.files[0]).toMatchObject({
      path: 'src/math.ts',
      oldPath: 'src/math.ts',
      newPath: 'src/math.ts',
      changeType: 'modified',
      additions: 2,
      deletions: 1,
      isBinary: false,
    });
    expect(parsed.files[0]?.hunks[0]?.lines).toEqual([
      {
        type: 'context',
        content: '  const base = 1;',
        oldLineNumber: 10,
        newLineNumber: 10,
      },
      {
        type: 'deletion',
        content: '  return base;',
        oldLineNumber: 11,
        newLineNumber: null,
      },
      {
        type: 'addition',
        content: '  const fee = 2;',
        oldLineNumber: null,
        newLineNumber: 11,
      },
      {
        type: 'addition',
        content: '  return base + fee;',
        oldLineNumber: null,
        newLineNumber: 12,
      },
      {
        type: 'context',
        content: '}',
        oldLineNumber: 12,
        newLineNumber: 13,
      },
    ]);
  });

  it('parses multiple files and aggregates additions and deletions', () => {
    const parsed = parseUnifiedDiff(`diff --git a/a.txt b/a.txt
--- a/a.txt
+++ b/a.txt
@@ -1 +1 @@
-before
+after
diff --git a/b.txt b/b.txt
--- a/b.txt
+++ b/b.txt
@@ -1,0 +1,2 @@
+one
+two
`);

    expect(parsed.files.map((file) => file.path)).toEqual(['a.txt', 'b.txt']);
    expect(parsed).toMatchObject({ additions: 3, deletions: 1 });
  });

  it('supports a plain unified diff without diff --git metadata', () => {
    const parsed = parseUnifiedDiff(`--- lib/old.js
+++ lib/new.js
@@ -2 +2 @@
-oldValue
+newValue
`);

    expect(parsed.files[0]).toMatchObject({
      path: 'lib/new.js',
      oldPath: 'lib/old.js',
      newPath: 'lib/new.js',
      changeType: 'renamed',
    });
  });

  it('recognizes an added file through /dev/null', () => {
    const parsed = parseUnifiedDiff(`diff --git a/src/new.ts b/src/new.ts
new file mode 100644
--- /dev/null
+++ b/src/new.ts
@@ -0,0 +1,2 @@
+export const ready = true;
+export default ready;
`);

    expect(parsed.files[0]).toMatchObject({
      path: 'src/new.ts',
      oldPath: null,
      newPath: 'src/new.ts',
      changeType: 'added',
      additions: 2,
      deletions: 0,
    });
  });

  it('recognizes a deleted file through /dev/null', () => {
    const parsed = parseUnifiedDiff(`diff --git a/legacy.txt b/legacy.txt
deleted file mode 100644
--- a/legacy.txt
+++ /dev/null
@@ -1,2 +0,0 @@
-legacy
-content
`);

    expect(parsed.files[0]).toMatchObject({
      path: 'legacy.txt',
      oldPath: 'legacy.txt',
      newPath: null,
      changeType: 'deleted',
      additions: 0,
      deletions: 2,
    });
  });

  it('parses a metadata-only rename with spaces in its paths', () => {
    const parsed = parseUnifiedDiff(`diff --git "a/docs/old name.md" "b/docs/new name.md"
similarity index 100%
rename from docs/old name.md
rename to docs/new name.md
`);

    expect(parsed.files[0]).toMatchObject({
      path: 'docs/new name.md',
      oldPath: 'docs/old name.md',
      newPath: 'docs/new name.md',
      changeType: 'renamed',
      additions: 0,
      deletions: 0,
    });
  });

  it('decodes quoted Git path escapes', () => {
    const parsed = parseUnifiedDiff(`diff --git "a/docs/old\\040name.md" "b/docs/new\\040name.md"
similarity index 100%
rename from docs/old\\040name.md
rename to docs/new\\040name.md
`);

    expect(parsed.files[0]?.oldPath).toBe('docs/old name.md');
    expect(parsed.files[0]?.newPath).toBe('docs/new name.md');
  });

  it('recognizes binary file changes without treating payload metadata as lines', () => {
    const parsed = parseUnifiedDiff(`diff --git a/assets/logo.png b/assets/logo.png
index 1111111..2222222 100644
Binary files a/assets/logo.png and b/assets/logo.png differ
`);

    expect(parsed.files[0]).toMatchObject({
      path: 'assets/logo.png',
      changeType: 'binary',
      isBinary: true,
      additions: 0,
      deletions: 0,
      hunks: [],
    });
  });

  it('recognizes GNU-style binary diffs without a Git header', () => {
    const parsed = parseUnifiedDiff('Binary files /dev/null and b/archive.zip differ\n');

    expect(parsed.files[0]).toMatchObject({
      path: 'archive.zip',
      oldPath: null,
      newPath: 'archive.zip',
      changeType: 'binary',
      isBinary: true,
    });
  });

  it('supports GIT binary patch markers', () => {
    const parsed = parseUnifiedDiff(`diff --git a/image.bin b/image.bin
index 1111111..2222222 100644
GIT binary patch
literal 3
abc
`);

    expect(parsed.files[0]).toMatchObject({ path: 'image.bin', changeType: 'binary' });
  });

  it('accepts CRLF input without retaining carriage returns', () => {
    const diff = `--- a/readme.txt
+++ b/readme.txt
@@ -1 +1 @@
-old
+new
`.replace(/\n/g, '\r\n');
    const parsed = parseUnifiedDiff(diff);

    expect(parsed.files[0]?.hunks[0]?.lines.map((line) => line.content)).toEqual(['old', 'new']);
  });

  it('ignores No newline markers while retaining the adjacent changed lines', () => {
    const parsed = parseUnifiedDiff(`--- a/value.txt
+++ b/value.txt
@@ -1 +1 @@
-old
\\ No newline at end of file
+new
\\ No newline at end of file
`);

    expect(parsed.files[0]?.hunks[0]?.lines).toHaveLength(2);
    expect(parsed).toMatchObject({ additions: 1, deletions: 1 });
  });

  it('accepts valid empty-file additions and mode-only changes', () => {
    const parsed = parseUnifiedDiff(`diff --git a/empty.txt b/empty.txt
new file mode 100644
index 0000000..e69de29
diff --git a/script.sh b/script.sh
old mode 100644
new mode 100755
`);

    expect(parsed.files).toHaveLength(2);
    expect(parsed.files[0]).toMatchObject({ changeType: 'added', oldPath: null });
    expect(parsed.files[1]).toMatchObject({ changeType: 'modified' });
  });

  it('throws a recognizable error for empty or unrelated content', () => {
    for (const input of ['', 'hello, this is not a patch']) {
      try {
        parseUnifiedDiff(input);
        throw new Error('expected parsing to fail');
      } catch (error) {
        expect(error).toBeInstanceOf(DiffParseError);
        expect(error).toMatchObject({ name: 'DiffParseError', code: 'INVALID_UNIFIED_DIFF' });
        expect((error as Error).message).toMatch(/^Invalid unified diff/);
      }
    }
  });

  it('rejects incomplete and malformed file structures', () => {
    expect(() => parseUnifiedDiff('+++ b/file.txt\n')).toThrow(/does not follow/);
    expect(() => parseUnifiedDiff('--- a/file.txt\n')).toThrow(/counterpart/);
    expect(() =>
      parseUnifiedDiff(`diff --git a/file.txt b/file.txt extra
--- a/file.txt
+++ b/file.txt
@@ -1 +1 @@
-a
+b
`),
    ).toThrow(/malformed diff --git header/);
    expect(() => parseUnifiedDiff('diff --git a/file.txt b/file.txt\n')).toThrow(/no change data/);
    expect(() =>
      parseUnifiedDiff(`diff --git a/old.txt b/new.txt
similarity index 100%
rename from old.txt
`),
    ).toThrow(/rename metadata/);
  });

  it('rejects malformed or truncated hunks', () => {
    expect(() =>
      parseUnifiedDiff(`--- a/file.txt
+++ b/file.txt
@@ broken @@
`),
    ).toThrow(/malformed hunk header/);
    expect(() =>
      parseUnifiedDiff(`--- a/file.txt
+++ b/file.txt
@@ -1,2 +1,2 @@
-old
+new
`),
    ).toThrow(/hunk ended before|unexpected line inside hunk/);
    expect(() =>
      parseUnifiedDiff(`--- a/file.txt
+++ b/file.txt
@@ -1 +1 @@
-old
+new
+uncounted
`),
    ).toThrow(/beyond its declared counts/);
  });
});
