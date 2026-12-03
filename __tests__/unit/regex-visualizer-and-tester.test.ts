import { describe, it, expect } from 'vitest';
import {
  compilePattern,
  runPattern,
  annotateGroups,
  tokenizeRegex,
  summaryText,
  matchesToText,
  isState,
  PRESETS,
  VALID_FLAGS,
  type ToolState,
} from '@/tool/types';
import {
  deserializeState,
  serializeState,
  withHistory,
  roundTrips,
  regexVisualizerTool,
} from '@/tool/tool-definition';
import { DEFAULT_STATE, MAX_HISTORY } from '@/tool/types';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';
import type { ExporterLoader } from '@itsjust/core';

const state = (patch: Partial<ToolState> = {}): ToolState => ({ ...DEFAULT_STATE, ...patch });

describe('compilePattern', () => {
  it('compiles valid patterns and normalizes flags', () => {
    const compiled = compilePattern('[a-z]+', 'ig');
    expect(compiled.valid).toBe(true);
    expect(compiled.regex?.source).toBe('[a-z]+');
    expect(compiled.regex?.flags).toBe('gi');
  });

  it('deduplicates and sorts flags', () => {
    expect(compilePattern('a', 'ggi').regex?.flags).toBe('gi');
  });

  it('rejects unknown flags with a readable error', () => {
    const compiled = compilePattern('a', 'gx');
    expect(compiled.valid).toBe(false);
    expect(compiled.error).toContain('x');
    expect(compiled.regex).toBeNull();
  });

  it('surfaces syntax errors from the RegExp constructor', () => {
    expect(compilePattern('(', 'g').valid).toBe(false);
    expect(compilePattern('(', 'g').error).toMatch(/unterminated|parenthes/i);
  });
});

describe('runPattern', () => {
  it('finds all global matches with groups', () => {
    const output = runPattern('([a-z])\\1+', 'g', 'aabbcc');
    expect(output.valid).toBe(true);
    expect(output.found).toBe(true);
    expect(output.matches.map((m) => m.text)).toEqual(['aa', 'bb', 'cc']);
    expect(output.count).toBe(3);
    expect(output.firstMatchAt).toBe(0);
    expect(output.matches[0]!.groups['1']).toBe('a');
  });

  it('returns a single match for non-global patterns', () => {
    const output = runPattern('o+', '', 'foo boo');
    expect(output.count).toBe(1);
    expect(output.matches[0]!.text).toBe('oo');
    expect(output.matches[0]!.index).toBe(1);
    expect(output.matches[0]!.end).toBe(3);
  });

  it('reports no match with firstMatchAt -1', () => {
    const output = runPattern('[9]', 'g', 'abc');
    expect(output.valid).toBe(true);
    expect(output.found).toBe(false);
    expect(output.matches).toEqual([]);
    expect(output.firstMatchAt).toBe(-1);
    expect(output.count).toBe(0);
  });

  it('propagates pattern errors', () => {
    const output = runPattern('[', 'g', 'abc');
    expect(output.valid).toBe(false);
    expect(output.error).toBeTruthy();
    expect(output.matches).toEqual([]);
  });

  it('handles invalid flag input', () => {
    const output = runPattern('a', 'x', 'abc');
    expect(output.valid).toBe(false);
    expect(output.error).toContain('x');
  });

  it('skips zero-length matches so it does not loop forever', () => {
    const output = runPattern('x*', 'g', 'xxaxbxc');
    expect(output.valid).toBe(true);
    // Terminates and stays far below the cap
    expect(output.matches.length).toBeLessThan(10000);
    // The real x-runs are all found (xx, x, x)
    expect(output.matches.filter((m) => m.text === 'x' || m.text === 'xx').length).toBe(3);
    // Zero-length matches between them are reported too (standard exec behavior)
    expect(output.matches.filter((m) => m.text === '').length).toBe(4);
  });

  it('captures named groups', () => {
    const output = runPattern('(?<num>\\d+)-(?<tag>[a-z]+)', 'g', '42-abc 7-def');
    expect(output.matches[0]!.groups['num']).toBe('42');
    expect(output.matches[0]!.groups['tag']).toBe('abc');
    expect(output.matches[1]!.groups['num']).toBe('7');
  });

  it('represents unmatched optional groups as undefined', () => {
    const output = runPattern('(a)(b)?', 'g', 'a');
    expect(output.matches[0]!.groups['1']).toBe('a');
    expect(output.matches[0]!.groups['2']).toBeUndefined();
  });

  it('respects the i flag for case-insensitive matching', () => {
    expect(runPattern('FOO', 'gi', 'foo Foo').count).toBe(2);
    expect(runPattern('FOO', 'g', 'foo Foo').count).toBe(0);
  });

  it('respects the m flag for multiline anchors', () => {
    expect(runPattern('^\\w+', 'gm', 'ab\ncd\n\nef').matches.map((m) => m.text)).toEqual([
      'ab',
      'cd',
      'ef',
    ]);
    expect(runPattern('^\\w+', 'gm', 'ab\ncd\n\nef').count).toBe(3);
    // Without m, ^ only matches the start of the input
    expect(runPattern('^\\w+', 'g', 'ab\ncd').count).toBe(1);
  });

  it('works on empty input without matching', () => {
    const output = runPattern('a', 'g', '');
    expect(output.valid).toBe(true);
    expect(output.found).toBe(false);
  });

  it('caps huge match counts at a sane limit', () => {
    const big = 'a'.repeat(20000);
    const output = runPattern('a', 'g', big);
    expect(output.matches.length).toBe(10000);
  });

  it('handles unicode input and lookbehinds', () => {
    // Standalone 3-digit numbers only (negative lookbehind blocks longer runs)
    const output = runPattern('(?<!\\d)\\d{3}\\b', 'g', '1234 567 90');
    expect(output.matches.map((m) => m.text)).toEqual(['567']);
  });
});

describe('URL state serialization', () => {
  it('serializes the full state', () => {
    const s = state({ pattern: 'a+', flags: 'gi', input: 'hello', preset: 'email' });
    const serialized = serializeState(s);
    expect(JSON.parse(serialized)).toEqual({
      pattern: 'a+',
      flags: 'gi',
      input: 'hello',
      preset: 'email',
      matchView: 'matches',
      history: [],
    });
  });

  it('deserializes a valid payload', () => {
    const result = deserializeState({
      pattern: 'x{2}',
      flags: 'ig',
      input: 'xx',
      preset: '',
      matchView: 'groups',
      history: [{ text: 'run', createdAt: '2026-12-03T10:00:00.000Z' }],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.pattern).toBe('x{2}');
      expect(result.data.matchView).toBe('groups');
      expect(result.data.history).toHaveLength(1);
    }
  });

  it('repairs missing or invalid fields with defaults', () => {
    const result = deserializeState({ nope: true });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({ ...DEFAULT_STATE, history: [] });
    }
  });

  it('filters invalid flags and bad history entries', () => {
    const result = deserializeState({
      pattern: 'a',
      flags: 'gix!',
      input: '',
      preset: '',
      matchView: 'bogus',
      history: [{ text: 'ok', createdAt: '2026-12-03T10:00:00.000Z' }, { broken: true }],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.flags).toBe('gi');
      expect(result.data.matchView).toBe('matches');
      expect(result.data.history).toHaveLength(1);
    }
  });

  it('rejects non-object payloads', () => {
    expect(deserializeState(null).success).toBe(false);
    expect(deserializeState('str').success).toBe(false);
    expect(deserializeState([1]).success).toBe(false);
  });

  it('round-trips through a compressed share URL', () => {
    const s = state({
      pattern: '(?<y>\\d{4})-(?<m>\\d{2})-(?<d>\\d{2})',
      flags: 'g',
      input: 'Deployed on 2026-12-03.',
      preset: 'date',
      matchView: 'groups',
    });
    const url = new URL('https://regex-visualizer-and-tester.itsjust.tools/');
    const encoded = compressToEncodedURIComponent(serializeState(s));
    expect(encoded).toBeTruthy();
    expect(!/[?#]/.test(encoded)).toBe(true);
    url.searchParams.set('state', encoded);
    url.searchParams.set('tool', 'regex-visualizer-and-tester');

    const parsedUrl = new URL(url.toString());
    const restored = decompressFromEncodedURIComponent(parsedUrl.searchParams.get('state') ?? '');
    const deserialized = deserializeState(JSON.parse(restored));
    expect(deserialized.success).toBe(true);
    if (deserialized.success) {
      expect(deserialized.data.pattern).toBe(s.pattern);
      expect(deserialized.data.flags).toBe('g');
      expect(deserialized.data.input).toBe(s.input);
      expect(deserialized.data.preset).toBe('date');
      expect(deserialized.data.matchView).toBe('groups');
    }
  });

  it('detects corrupted URL state', () => {
    const restored = decompressFromEncodedURIComponent('!!!not-base64###');
    if (restored !== null) {
      // Decompression "succeeded" — whatever JSON.parse yields, deserialize must
      // reject non-object payloads (a bare string is not a valid tool state).
      let parsed: unknown;
      try {
        parsed = JSON.parse(restored);
      } catch {
        // Unparseable — also a safe corrupted path
        return;
      }
      expect(deserializeState(parsed).success).toBe(false);
    }
    // null means the input is not valid compressed data — safe either way
  });

  it('exposes a roundTrips helper', () => {
    expect(roundTrips(state())).toBe(true);
  });

  it('caps history length on import and withHistory', () => {
    const huge = Array.from({ length: MAX_HISTORY + 10 }, (_, i) => ({
      text: `run ${i}`,
      createdAt: new Date(2026, 0, i + 1).toISOString(),
    }));
    const result = deserializeState({
      pattern: 'a',
      flags: '',
      input: '',
      preset: '',
      history: huge,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.history).toHaveLength(MAX_HISTORY);
    }
    const withOne = withHistory(state(), 'run', new Date('2026-12-03T00:00:00Z'));
    expect(withOne.history).toHaveLength(1);
    expect(withOne.history[0]!.text).toBe('run');
  });

  it('keeps the tool definition contract consistent', () => {
    expect(regexVisualizerTool.id).toBe('regex-visualizer-and-tester');
    expect(regexVisualizerTool.initialState).toEqual(DEFAULT_STATE);
    const exporters =
      (regexVisualizerTool as { exporters?: Array<{ loader: ExporterLoader }> }).exporters ?? [];
    expect(exporters).toHaveLength(4);
    const first = exporters[0];
    expect(first).toBeDefined();
    if (!first) throw new Error('missing exporter');
    return expect(first.loader()).resolves.toBeTruthy();
  });

  it('validates state shape with isState', () => {
    expect(isState(DEFAULT_STATE)).toBe(true);
    expect(isState({ pattern: 1 })).toBe(false);
    expect(isState(null)).toBe(false);
  });
});

describe('annotateGroups', () => {
  it('numbers nested capture groups 1-based in open order', () => {
    expect(annotateGroups('a(b(c)d)e')).toBe('a(1b(2c)2d)1e');
  });

  it('does not number groups inside character classes', () => {
    expect(annotateGroups('[(a)]')).toBe('[(a)]');
  });

  it('ignores escaped parens', () => {
    expect(annotateGroups('\\((a)')).toBe('\\((1a)1');
  });

  it('handles unbalanced input gracefully', () => {
    expect(annotateGroups('(a(b')).toBe('(1a(2b');
  });
});

describe('tokenizeRegex', () => {
  it('tokenizes a typical pattern', () => {
    const tokens = tokenizeRegex('^(https?://)([a-z]+)\\d{2,4}');
    const types = tokens.map((t) => t.type);
    expect(types).toContain('anchor');
    expect(types).toContain('group-open');
    expect(types).toContain('class');
    expect(types).toContain('escape');
    expect(types).toContain('quantifier');
    // group indices are consistent
    const opens = tokens.filter((t) => t.type === 'group-open').map((t) => t.groupIndex);
    expect(opens).toEqual([1, 2]);
  });

  it('keeps braces with a count as one quantifier token', () => {
    const tokens = tokenizeRegex('a{3}b{1,5}c{,4}d');
    const quantifiers = tokens.filter((t) => t.type === 'quantifier').map((t) => t.text);
    expect(quantifiers).toEqual(['{3}', '{1,5}', '{,4}']);
  });

  it('treats a bare brace as literal', () => {
    const tokens = tokenizeRegex('a{');
    expect(tokens.filter((t) => t.type === 'quantifier')).toHaveLength(0);
  });

  it('tokenizes char classes with escapes as one token', () => {
    const tokens = tokenizeRegex('[a-z\\d_]+');
    const cls = tokens.find((t) => t.type === 'class');
    expect(cls?.text).toBe('[a-z\\d_]');
  });

  it('returns an empty list for an empty pattern', () => {
    expect(tokenizeRegex('')).toEqual([]);
  });
});

describe('summaryText and matchesToText', () => {
  it('summarizes a matching run', () => {
    const text = summaryText(state({ pattern: 'o+', flags: 'g', input: 'foo boo' }));
    expect(text).toContain('2 matches');
    expect(text).toContain('first at index 1');
  });

  it('summarizes a no-match run', () => {
    const text = summaryText(state({ pattern: 'z', flags: 'g', input: 'abc' }));
    expect(text).toContain('no match');
  });

  it('summarizes a pattern error', () => {
    const text = summaryText(state({ pattern: '(', flags: 'g', input: 'abc' }));
    expect(text).toContain('Pattern error');
  });

  it('truncates long patterns in the summary', () => {
    const long = 'a'.repeat(80);
    expect(summaryText(state({ pattern: long, flags: '', input: 'a' }))).toContain('…');
  });

  it('exports matches as copyable text with group values', () => {
    const text = matchesToText(
      state({ pattern: '(\\d+)-(\\w+)', flags: 'g', input: '1-abc 2-def' })
    );
    expect(text).toContain('2 match(es)');
    expect(text).toContain('[0:5] "1-abc"');
    expect(text).toContain('$1=1');
    expect(text).toContain('$2=abc');
    expect(text).toContain('$1=2');
  });

  it('includes named groups in the copy output', () => {
    const text = matchesToText(state({ pattern: '(?<n>\\d+)', flags: 'g', input: '42' }));
    expect(text).toContain('n=42');
  });

  it('shows no-match and error placeholders', () => {
    expect(matchesToText(state({ pattern: 'z', flags: '', input: 'a' }))).toBe('No matches.');
    expect(matchesToText(state({ pattern: '(', flags: '', input: 'a' }))).toContain(
      'Pattern error'
    );
  });
});

describe('presets', () => {
  it('every preset compiles and matches its sample input', () => {
    for (const preset of PRESETS) {
      const output = runPattern(preset.pattern, preset.flags, preset.input);
      expect(output.valid, `preset ${preset.id} must compile`).toBe(true);
      expect(output.found, `preset ${preset.id} must match its sample`).toBe(true);
    }
  });

  it('exposes the canonical flag set', () => {
    expect(VALID_FLAGS).toBe('dgimsuvy');
  });
});
