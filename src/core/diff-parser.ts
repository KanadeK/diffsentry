import type { ChangeType, DiffHunk, DiffLine, ParsedDiff, ParsedFile } from './types';

const NO_NEWLINE_MARKER = '\\ No newline at end of file';

interface MutableFile {
  oldPath: string | null;
  newPath: string | null;
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
  hasDiffHeader: boolean;
  hasHunk: boolean;
  sawOldHeader: boolean;
  sawNewHeader: boolean;
  isBinary: boolean;
  isNewFile: boolean;
  isDeletedFile: boolean;
  oldMode: string | null;
  newMode: string | null;
  renameFrom: string | null;
  renameTo: string | null;
  sawSimilarity: boolean;
}

interface ParsedHunk {
  hunk: DiffHunk;
  nextIndex: number;
}

interface Token {
  value: string;
  nextIndex: number;
}

/** An error whose code can be safely mapped to a localized invalid-diff message. */
export class DiffParseError extends Error {
  readonly code = 'INVALID_UNIFIED_DIFF' as const;

  constructor(reason: string, line?: number) {
    const location = line === undefined ? '' : ` at line ${line}`;
    super(`Invalid unified diff${location}: ${reason}`);
    this.name = 'DiffParseError';
  }
}

function createMutableFile(
  oldPath: string | null,
  newPath: string | null,
  hasDiffHeader: boolean,
): MutableFile {
  return {
    oldPath,
    newPath,
    additions: 0,
    deletions: 0,
    hunks: [],
    hasDiffHeader,
    hasHunk: false,
    sawOldHeader: false,
    sawNewHeader: false,
    isBinary: false,
    isNewFile: false,
    isDeletedFile: false,
    oldMode: null,
    newMode: null,
    renameFrom: null,
    renameTo: null,
    sawSimilarity: false,
  };
}

function decodeGitEscapes(value: string): string {
  let decoded = '';

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if (character !== '\\') {
      decoded += character;
      continue;
    }

    const next = value[index + 1];
    if (next === undefined) {
      decoded += '\\';
      continue;
    }

    const octal = value.slice(index + 1).match(/^[0-7]{1,3}/)?.[0];
    if (octal !== undefined) {
      decoded += String.fromCharCode(Number.parseInt(octal, 8));
      index += octal.length;
      continue;
    }

    const escaped: Record<string, string> = {
      a: '\x07',
      b: '\b',
      f: '\f',
      n: '\n',
      r: '\r',
      t: '\t',
      v: '\v',
      '\\': '\\',
      '"': '"',
    };
    decoded += escaped[next] ?? next;
    index += 1;
  }

  return decoded;
}

function readToken(value: string, startIndex: number): Token | null {
  let index = startIndex;
  while (index < value.length && /\s/.test(value[index] ?? '')) index += 1;
  if (index >= value.length) return null;

  if (value[index] === '"') {
    index += 1;
    let token = '';
    let closed = false;
    while (index < value.length) {
      const character = value[index];
      if (character === '"') {
        index += 1;
        closed = true;
        break;
      }
      if (character === '\\' && value[index + 1] !== undefined) {
        const octal = value.slice(index + 1).match(/^[0-7]{1,3}/)?.[0];
        if (octal !== undefined) {
          token += String.fromCharCode(Number.parseInt(octal, 8));
          index += octal.length + 1;
          continue;
        }
        token += decodeGitEscapes(value.slice(index, index + 2));
        index += 2;
        continue;
      }
      token += character;
      index += 1;
    }
    if (!closed) return null;
    return { value: token, nextIndex: index };
  }

  const tokenStart = index;
  while (index < value.length && !/\s/.test(value[index] ?? '')) index += 1;
  return { value: decodeGitEscapes(value.slice(tokenStart, index)), nextIndex: index };
}

function parseGitPaths(value: string, line: number): [string, string] {
  const oldToken = readToken(value, 0);
  const newToken = oldToken === null ? null : readToken(value, oldToken.nextIndex);
  const extraToken = newToken === null ? null : readToken(value, newToken.nextIndex);
  if (oldToken === null || newToken === null || extraToken !== null) {
    throw new DiffParseError('malformed diff --git header', line);
  }
  return [oldToken.value, newToken.value];
}

function extractHeaderPath(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('"')) {
    const token = readToken(trimmed, 0);
    if (token !== null) return token.value;
  }
  return decodeGitEscapes(trimmed.split('\t', 1)[0] ?? '');
}

function normalizePath(value: string, side?: 'old' | 'new'): string | null {
  const path = extractHeaderPath(value);
  if (path === '/dev/null') return null;
  if (side === 'old' && path.startsWith('a/')) return path.slice(2);
  if (side === 'new' && path.startsWith('b/')) return path.slice(2);
  return path;
}

function requirePath(value: string, description: string, line: number): string {
  const path = normalizePath(value);
  if (path === null || path.length === 0) {
    throw new DiffParseError(`missing ${description} path`, line);
  }
  return path;
}

function parseHunk(lines: string[], headerIndex: number): ParsedHunk {
  const header = lines[headerIndex] ?? '';
  const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(?:.*)?$/.exec(header);
  if (match === null) throw new DiffParseError('malformed hunk header', headerIndex + 1);

  const oldStart = Number.parseInt(match[1] ?? '', 10);
  const oldCount = match[2] === undefined ? 1 : Number.parseInt(match[2], 10);
  const newStart = Number.parseInt(match[3] ?? '', 10);
  const newCount = match[4] === undefined ? 1 : Number.parseInt(match[4], 10);
  const hunkLines: DiffLine[] = [];
  let oldLine = oldStart;
  let newLine = newStart;
  let oldUsed = 0;
  let newUsed = 0;
  let index = headerIndex + 1;

  while (oldUsed < oldCount || newUsed < newCount) {
    const line = lines[index];
    if (line === undefined) {
      throw new DiffParseError('hunk ended before its declared line counts', headerIndex + 1);
    }
    if (line === NO_NEWLINE_MARKER) {
      index += 1;
      continue;
    }

    const prefix = line[0];
    const content = line.slice(1);
    if (prefix === '+') {
      if (newUsed >= newCount) {
        throw new DiffParseError('hunk contains too many new lines', index + 1);
      }
      hunkLines.push({
        type: 'addition',
        content,
        oldLineNumber: null,
        newLineNumber: newLine,
      });
      newLine += 1;
      newUsed += 1;
    } else if (prefix === '-') {
      if (oldUsed >= oldCount) {
        throw new DiffParseError('hunk contains too many old lines', index + 1);
      }
      hunkLines.push({
        type: 'deletion',
        content,
        oldLineNumber: oldLine,
        newLineNumber: null,
      });
      oldLine += 1;
      oldUsed += 1;
    } else if (prefix === ' ') {
      if (oldUsed >= oldCount || newUsed >= newCount) {
        throw new DiffParseError('hunk contains too many context lines', index + 1);
      }
      hunkLines.push({
        type: 'context',
        content,
        oldLineNumber: oldLine,
        newLineNumber: newLine,
      });
      oldLine += 1;
      newLine += 1;
      oldUsed += 1;
      newUsed += 1;
    } else {
      throw new DiffParseError('unexpected line inside hunk', index + 1);
    }
    index += 1;
  }

  while (lines[index] === NO_NEWLINE_MARKER) index += 1;

  const trailingLine = lines[index];
  const looksLikeUncountedBodyLine =
    trailingLine !== undefined &&
    (trailingLine.startsWith('+') ||
      trailingLine.startsWith(' ') ||
      (trailingLine.startsWith('-') && trailingLine !== '-- ')) &&
    !trailingLine.startsWith('+++ ') &&
    !trailingLine.startsWith('--- ');
  if (looksLikeUncountedBodyLine) {
    throw new DiffParseError('hunk contains lines beyond its declared counts', index + 1);
  }

  return {
    hunk: { header, oldStart, oldCount, newStart, newCount, lines: hunkLines },
    nextIndex: index,
  };
}

function hasFileEvidence(file: MutableFile): boolean {
  return (
    file.hasHunk ||
    file.isBinary ||
    file.isNewFile ||
    file.isDeletedFile ||
    (file.oldMode !== null && file.newMode !== null) ||
    (file.renameFrom !== null && file.renameTo !== null) ||
    (file.sawSimilarity &&
      file.oldPath !== null &&
      file.newPath !== null &&
      file.oldPath !== file.newPath)
  );
}

function finalizeFile(file: MutableFile, line: number): ParsedFile {
  if (file.sawOldHeader !== file.sawNewHeader) {
    throw new DiffParseError('file header is missing its --- or +++ counterpart', line);
  }
  if ((file.renameFrom === null) !== (file.renameTo === null)) {
    throw new DiffParseError('rename metadata is missing its from or to counterpart', line);
  }
  if (!hasFileEvidence(file)) {
    throw new DiffParseError('file section contains no change data', line);
  }

  if (file.renameFrom !== null) file.oldPath = file.renameFrom;
  if (file.renameTo !== null) file.newPath = file.renameTo;
  if (file.isNewFile) file.oldPath = null;
  if (file.isDeletedFile) file.newPath = null;

  if (
    file.oldPath === '' ||
    file.newPath === '' ||
    (file.oldPath === null && file.newPath === null)
  ) {
    throw new DiffParseError('file section has no usable path', line);
  }

  let changeType: ChangeType;
  if (file.isBinary) changeType = 'binary';
  else if (file.oldPath === null) changeType = 'added';
  else if (file.newPath === null) changeType = 'deleted';
  else if ((file.renameFrom !== null && file.renameTo !== null) || file.oldPath !== file.newPath) {
    changeType = 'renamed';
  } else changeType = 'modified';

  return {
    path: file.newPath ?? file.oldPath ?? '',
    oldPath: file.oldPath,
    newPath: file.newPath,
    changeType,
    additions: file.additions,
    deletions: file.deletions,
    hunks: file.hunks,
    isBinary: file.isBinary,
  };
}

function parseBinaryPaths(line: string): [string, string] | null {
  const match = /^(?:Binary files|Files) (.+) and (.+) differ$/.exec(line);
  if (match === null) return null;
  return [match[1] ?? '', match[2] ?? ''];
}

/** Parse a Git/GNU unified diff without evaluating or persisting its contents. */
export function parseUnifiedDiff(input: string): ParsedDiff {
  const normalized = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (normalized.trim().length === 0) throw new DiffParseError('input is empty');

  const lines = normalized.split('\n');
  const files: ParsedFile[] = [];
  let current: MutableFile | null = null;
  let index = 0;

  const finishCurrent = (line: number): void => {
    if (current === null) return;
    files.push(finalizeFile(current, line));
    current = null;
  };

  while (index < lines.length) {
    const line = lines[index] ?? '';

    if (line.startsWith('diff --git')) {
      if (!line.startsWith('diff --git ')) {
        throw new DiffParseError('malformed diff --git header', index + 1);
      }
      finishCurrent(index + 1);
      const [oldValue, newValue] = parseGitPaths(line.slice('diff --git '.length), index + 1);
      current = createMutableFile(
        normalizePath(oldValue, 'old'),
        normalizePath(newValue, 'new'),
        true,
      );
      index += 1;
      continue;
    }

    if (line.startsWith('--- ')) {
      if (current?.sawOldHeader === true) finishCurrent(index + 1);
      current ??= createMutableFile(null, null, false);
      current.oldPath = normalizePath(line.slice(4), 'old');
      current.sawOldHeader = true;
      index += 1;
      continue;
    }

    if (line.startsWith('+++ ')) {
      if (current === null || !current.sawOldHeader || current.sawNewHeader) {
        throw new DiffParseError('+++ header does not follow a --- header', index + 1);
      }
      current.newPath = normalizePath(line.slice(4), 'new');
      current.sawNewHeader = true;
      index += 1;
      continue;
    }

    if (line.startsWith('@@')) {
      if (current === null || !current.sawOldHeader || !current.sawNewHeader) {
        throw new DiffParseError('hunk appears before a complete file header', index + 1);
      }
      const parsedHunk = parseHunk(lines, index);
      current.hunks.push(parsedHunk.hunk);
      current.hasHunk = true;
      for (const hunkLine of parsedHunk.hunk.lines) {
        if (hunkLine.type === 'addition') current.additions += 1;
        else if (hunkLine.type === 'deletion') current.deletions += 1;
      }
      index = parsedHunk.nextIndex;
      continue;
    }

    if (current !== null && line.startsWith('new file mode ')) {
      current.isNewFile = true;
      current.newMode = line.slice('new file mode '.length).trim();
    } else if (current !== null && line.startsWith('deleted file mode ')) {
      current.isDeletedFile = true;
      current.oldMode = line.slice('deleted file mode '.length).trim();
    } else if (current !== null && line.startsWith('old mode ')) {
      current.oldMode = line.slice('old mode '.length).trim();
    } else if (current !== null && line.startsWith('new mode ')) {
      current.newMode = line.slice('new mode '.length).trim();
    } else if (current !== null && line.startsWith('rename from ')) {
      current.renameFrom = requirePath(line.slice('rename from '.length), 'rename-from', index + 1);
    } else if (current !== null && line.startsWith('rename to ')) {
      current.renameTo = requirePath(line.slice('rename to '.length), 'rename-to', index + 1);
    } else if (current !== null && line.startsWith('similarity index ')) {
      current.sawSimilarity = true;
    } else if (line === 'GIT binary patch') {
      if (current === null) {
        throw new DiffParseError('binary patch appears before a file header', index + 1);
      }
      current.isBinary = true;
    } else {
      const binaryPaths = parseBinaryPaths(line);
      if (binaryPaths !== null) {
        current ??= createMutableFile(
          normalizePath(binaryPaths[0], 'old'),
          normalizePath(binaryPaths[1], 'new'),
          false,
        );
        current.isBinary = true;
        if (normalizePath(binaryPaths[0], 'old') === null) current.isNewFile = true;
        if (normalizePath(binaryPaths[1], 'new') === null) current.isDeletedFile = true;
      }
    }

    index += 1;
  }

  finishCurrent(lines.length);
  if (files.length === 0) {
    throw new DiffParseError('no recognizable file changes were found');
  }

  return {
    files,
    additions: files.reduce((sum, file) => sum + file.additions, 0),
    deletions: files.reduce((sum, file) => sum + file.deletions, 0),
    warnings: [],
  };
}
