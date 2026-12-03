/**
 * Regex Visualizer & Tester — pure, 100% client-side tool logic.
 *
 * Everything in this module is dependency-free so it can be unit tested
 * directly and reused by the URL-state, import/export and shortcut layers.
 */

export interface HistoryEntry {
  /** Short human readable description of the match run. */
  text: string;
  /** ISO timestamp when the entry was saved. */
  createdAt: string;
}

export type MatchView = 'matches' | 'groups';

export interface ToolState {
  /** The regular expression source (without delimiters). */
  pattern: string;
  /** JavaScript regex flags (any combination of dgimsuvy). */
  flags: string;
  /** The input text to test the pattern against. */
  input: string;
  /** Sample preset currently loaded, or '' for custom input. */
  preset: string;
  /** Which result panel is shown in the canvas. */
  matchView: MatchView;
  /** Saved match runs, newest first. */
  history: HistoryEntry[];
}

export const DEFAULT_STATE: ToolState = {
  pattern: '([a-z])\\1+',
  flags: 'g',
  input: 'the quick brown fox jumps over the lazy dog',
  preset: 'lorem',
  matchView: 'matches',
  history: [],
};

export const MAX_HISTORY = 20;

/** Every flag the JavaScript RegExp constructor accepts. */
export const VALID_FLAGS = 'dgimsuvy';

/** Sample presets: a pattern, flags and a piece of text to test it with. */
export const PRESETS: {
  id: string;
  label: string;
  pattern: string;
  flags: string;
  input: string;
}[] = [
  {
    id: 'lorem',
    label: 'Lorem ipsum text',
    pattern: '([a-z])\\1+',
    flags: 'g',
    input: 'a success, an address and an occurrence of the pattern',
  },
  {
    id: 'email',
    label: 'Email addresses',
    pattern: '[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}',
    flags: 'gi',
    input:
      'Contact us at sales@itsjust.tools or press+support@itsjust.tools!\nInvalid: @foo.com, bar@, baz@@qux.org',
  },
  {
    id: 'date',
    label: 'ISO dates (YYYY-MM-DD)',
    pattern: '(\\d{4})-(\\d{2})-(\\d{2})',
    flags: 'g',
    input: 'Deployed on 2026-12-03, rolled back 2026-12-02, hotfix planned 2027-01-15.',
  },
  {
    id: 'url',
    label: 'URLs with protocol',
    pattern: '(https?:\\/\\/)([a-z0-9-]+\\.)+[a-z]{2,}(\\/[\\w./?%&=-]*)?',
    flags: 'gi',
    input: 'See https://example.com/docs?x=1 and http://sub.example.org/a/b.html for details.',
  },
  {
    id: 'phone',
    label: 'German phone numbers',
    pattern: '\\+49[ \\t-]?\\d{2,5}[ \\t-]?\\d{3,8}',
    flags: 'g',
    input: 'Call +49 30 1234567 or +49-89-9876543. Bad: +49 12.',
  },
  {
    id: 'hex',
    label: 'Hex colors',
    pattern: '#([0-9a-f]{6}|[0-9a-f]{3})\\b',
    flags: 'gi',
    input: 'Use #10b981, #f59e0b and #fff on a #111827 background.',
  },
  {
    id: 'multiline',
    label: 'Multiline line numbers',
    pattern: '^\\s*(\\d+)',
    flags: 'gm',
    input: '   1 first item\n  12 second item\n    345 third item\nno number here',
  },
  {
    id: 'lookahead',
    label: 'Lookahead (no digits)',
    pattern: '\\b\\w+(?![^\\s]*\\d)',
    flags: 'g',
    input: 'alpha beta42 gamma99 delta 101 epsilon',
  },
];

export interface CompiledPattern {
  /** True when a RegExp could be constructed for pattern+flags. */
  valid: boolean;
  /** The RegExp instance when valid. */
  regex: RegExp | null;
  /** Human readable error when invalid. */
  error: string | null;
}

/**
 * Compile pattern + flags into a RegExp.
 * Accepts only the canonical JavaScript flag set so that invalid flags
 * (e.g. 'x') surface as a validation error instead of a bare SyntaxError.
 */
export function compilePattern(pattern: string, rawFlags: string): CompiledPattern {
  const flags = [...new Set(rawFlags.replace(/[^a-z]/gi, '').split(''))]
    .filter((f) => VALID_FLAGS.includes(f))
    .sort()
    .join('');
  if (rawFlags.length > 0) {
    const bad = [...new Set(rawFlags.split(''))].filter((f) => !VALID_FLAGS.includes(f));
    if (bad.length > 0) {
      return {
        valid: false,
        regex: null,
        error: `Unknown flag${bad.length > 1 ? 's' : ''}: ${bad.join(', ')} (valid: ${VALID_FLAGS.split('').join(', ')})`,
      };
    }
  }
  try {
    return { valid: true, regex: new RegExp(pattern, flags), error: null };
  } catch (error) {
    return {
      valid: false,
      regex: null,
      error: error instanceof Error ? error.message : 'Invalid regular expression',
    };
  }
}

export interface MatchResult {
  index: number;
  end: number;
  text: string;
  /** Named groups by name plus numeric group indices as strings. */
  groups: Record<string, string | undefined>;
}

export interface RunOutput {
  /** True when a RegExp could be constructed. */
  valid: boolean;
  /** Compilation error message when invalid. */
  error: string | null;
  /** All matches found in the input (empty for no match). */
  matches: MatchResult[];
  /** True when at least one match exists. */
  found: boolean;
  /** Number of input characters scanned until the first match (-1 when none). */
  firstMatchAt: number;
  /** Number of matches for global patterns, 0/1 for non-global. */
  count: number;
}

const MAX_MATCHES = 10000;

function collectGroups(match: RegExpExecArray): Record<string, string | undefined> {
  const groups: Record<string, string | undefined> = {};
  for (let i = 1; i < match.length; i += 1) {
    groups[String(i)] = match[i];
  }
  if (match.groups) {
    for (const [name, value] of Object.entries(match.groups)) {
      groups[name] = value;
    }
  }
  return groups;
}

/**
 * Run a compiled regex over the input text.
 * Global patterns use /g semantics (advancing lastIndex, zero-length matches
 * skipped); non-global patterns report a single match via .exec.
 */
export function runPattern(pattern: string, flags: string, input: string): RunOutput {
  const compiled = compilePattern(pattern, flags);
  if (!compiled.valid || !compiled.regex) {
    return {
      valid: false,
      error: compiled.error ?? 'Invalid regular expression',
      matches: [],
      found: false,
      firstMatchAt: -1,
      count: 0,
    };
  }
  const regex = compiled.regex;
  const global = regex.flags.includes('g');
  const matches: MatchResult[] = [];

  if (global) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(input)) !== null) {
      matches.push({
        index: match.index,
        end: match.index + match[0].length,
        text: match[0],
        groups: collectGroups(match),
      });
      if (match[0].length === 0) regex.lastIndex += 1;
      if (matches.length >= MAX_MATCHES) break;
    }
    regex.lastIndex = 0;
  } else {
    const match = regex.exec(input);
    if (match) {
      matches.push({
        index: match.index,
        end: match.index + match[0].length,
        text: match[0],
        groups: collectGroups(match),
      });
    }
  }

  const found = matches.length > 0;
  return {
    valid: true,
    error: null,
    matches,
    found,
    firstMatchAt: found ? matches[0]!.index : -1,
    count: matches.length,
  };
}

/** Human readable one-line summary of a run (status bar, history, copy). */
export function summaryText(state: ToolState): string {
  const output = runPattern(state.pattern, state.flags, state.input);
  if (!output.valid) return `Pattern error: ${output.error}`;
  const source = state.pattern.length > 40 ? `${state.pattern.slice(0, 37)}…` : state.pattern;
  const flags = state.flags || '—';
  if (!output.found) return `/${source}/${flags} — no match in ${state.input.length} chars`;
  const count = `${output.count} match${output.count === 1 ? '' : 'es'}`;
  return `/${source}/${flags} — ${count}, first at index ${output.firstMatchAt}`;
}

/** Plain text of all match runs, used by the copy button. */
export function matchesToText(state: ToolState): string {
  const output = runPattern(state.pattern, state.flags, state.input);
  if (!output.valid) return `Pattern error: ${output.error}`;
  if (!output.found) return 'No matches.';
  const lines = output.matches.map((m) => {
    const named = Object.entries(m.groups)
      .filter(([name]) => !/^\d+$/.test(name))
      .map(([name, value]) => `${name}=${value ?? 'undefined'}`)
      .join(', ');
    const numbered = Object.entries(m.groups)
      .filter(([name]) => /^\d+$/.test(name))
      .map(([name, value]) => `$${name}=${value ?? 'undefined'}`)
      .join(', ');
    const parts = [`[${m.index}:${m.end}] "${m.text}"`];
    if (numbered) parts.push(numbered);
    if (named) parts.push(named);
    return parts.join('  ');
  });
  return `/${state.pattern}/${state.flags} — ${output.count} match(es)\n${lines.join('\n')}`;
}

/** Regex source with all capture groups annotated with indices (1-based). */
export function annotateGroups(pattern: string): string {
  let depth = 0;
  let out = '';
  let inCharClass = false;
  let escaped = false;
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i]!;
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      out += ch;
      escaped = true;
      continue;
    }
    if (inCharClass) {
      out += ch;
      if (ch === ']') inCharClass = false;
      continue;
    }
    if (ch === '[') {
      inCharClass = true;
      out += ch;
      continue;
    }
    if (ch === '(') {
      depth += 1;
      out += `(${depth}`;
      continue;
    }
    if (ch === ')') {
      out += `)${depth}`;
      depth = Math.max(0, depth - 1);
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Break the regex source into colored tokens for the visualizer:
 * literal, group open/close (with index), quantifier, anchor, class, escape.
 */
export interface RegexToken {
  type: 'literal' | 'group-open' | 'group-close' | 'quantifier' | 'anchor' | 'class' | 'escape';
  text: string;
  /** Group index for group-open/group-close tokens (1-based). */
  groupIndex?: number;
}

export function findBraceQuantifierEnd(pattern: string, start: number): number {
  if (pattern[start] !== '{') return start;
  let end = start + 1;
  while (end < pattern.length && /^[0-9,]/.test(pattern[end]!)) end += 1;
  return end < pattern.length && pattern[end] === '}' ? end + 1 : start;
}

export function tokenizeRegex(pattern: string): RegexToken[] {
  const tokens: RegexToken[] = [];
  let inClass = false;
  let escaped = false;
  let depth = 0;
  let buffer = '';
  const flush = () => {
    if (buffer) {
      tokens.push(inClass ? { type: 'class', text: buffer } : { type: 'literal', text: buffer });
      buffer = '';
    }
  };
  let groupNumber = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i]!;
    if (escaped) {
      buffer += ch;
      escaped = false;
      if (!inClass) {
        flush();
        const last = tokens[tokens.length - 1];
        if (last) last.type = 'escape';
      }
      continue;
    }
    if (ch === '\\') {
      if (!inClass) flush();
      escaped = true;
      buffer += ch;
      continue;
    }
    if (inClass) {
      buffer += ch;
      if (ch === ']') {
        flush();
        inClass = false;
      }
      continue;
    }
    if (ch === '[') {
      flush();
      inClass = true;
      buffer = ch;
      continue;
    }
    if (ch === '(') {
      flush();
      depth += 1;
      const isCapturing = !inClass && pattern.slice(i + 1, i + 3) !== '(?:';
      if (isCapturing) groupNumber += 1;
      tokens.push({
        type: 'group-open',
        text: '(',
        groupIndex: isCapturing ? groupNumber : depth,
      });
      continue;
    }
    if (ch === ')') {
      flush();
      tokens.push({ type: 'group-close', text: ')', groupIndex: depth });
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (ch === '^' || ch === '$') {
      flush();
      tokens.push({ type: 'anchor', text: ch });
      continue;
    }
    if ('*+?'.includes(ch)) {
      flush();
      tokens.push({ type: 'quantifier', text: ch });
      continue;
    }
    if (ch === '{') {
      const end = findBraceQuantifierEnd(pattern, i);
      if (end > i) {
        flush();
        tokens.push({ type: 'quantifier', text: pattern.slice(i, end) });
        i = end - 1;
        continue;
      }
    }
    buffer += ch;
  }
  flush();
  return tokens;
}

export function isState(value: unknown): value is ToolState {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<ToolState>;
  return (
    typeof v.pattern === 'string' && typeof v.flags === 'string' && typeof v.input === 'string'
  );
}
