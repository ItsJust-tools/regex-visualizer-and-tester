'use client';

import React from 'react';
import {
  annotateGroups,
  runPattern,
  tokenizeRegex,
  summaryText,
  VALID_FLAGS,
  type RegexToken,
  type ToolState,
} from '../types';

interface CanvasProps {
  state: ToolState;
  onChange?: (state: ToolState) => void;
  onSaveHistory?: (text: string) => void;
  patternRef?: React.RefObject<HTMLInputElement | null>;
}

const inputClass =
  'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100';

const FLAG_TITLES: Record<string, string> = {
  d: 'hasIndices (d)',
  g: 'global (g) — find all matches',
  i: 'ignore case (i)',
  m: 'multiline (m) — ^ and $ match line starts/ends',
  s: 'dotAll (s) — . also matches line breaks',
  u: 'unicode (u)',
  v: 'unicodeSets (v)',
  y: 'sticky (y)',
};

function CopyButton({ value, label, testid }: { value: string; label: string; testid: string }) {
  const [copied, setCopied] = React.useState(false);
  const handleCopy = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable; ignore
    }
  }, [value]);
  return (
    <button
      type="button"
      onClick={handleCopy}
      data-testid={testid}
      className="min-h-[44px] min-w-[44px] rounded-md border border-gray-300 px-3 text-xs font-medium text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
      aria-label={label}
    >
      {copied ? 'Copied!' : label}
    </button>
  );
}

const TOKEN_STYLES: Record<RegexToken['type'], string> = {
  literal: 'text-gray-700 dark:text-gray-200',
  'group-open': 'font-semibold text-violet-700 dark:text-violet-300',
  'group-close': 'font-semibold text-violet-700 dark:text-violet-300',
  quantifier: 'text-amber-700 dark:text-amber-400',
  anchor: 'text-rose-600 dark:text-rose-400',
  class: 'text-sky-700 dark:text-sky-400',
  escape: 'text-emerald-700 dark:text-emerald-400',
};

function PatternBreakdown({ pattern }: { pattern: string }) {
  const tokens = React.useMemo(() => tokenizeRegex(pattern), [pattern]);
  if (tokens.length === 0) {
    return (
      <p className="text-xs text-gray-500 dark:text-gray-400" data-testid="breakdown-empty">
        Type a pattern to see its tokenized breakdown.
      </p>
    );
  }
  return (
    <div>
      <div
        className="flex flex-wrap gap-x-1 gap-y-2 font-mono text-sm leading-7"
        data-testid="breakdown-tokens"
      >
        {tokens.map((token, i) => (
          <span key={i} className={TOKEN_STYLES[token.type]}>
            {token.text}
          </span>
        ))}
      </div>
      <div
        className="mt-3 flex flex-wrap gap-2 text-[10px] text-gray-500 dark:text-gray-400"
        aria-hidden="true"
      >
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-violet-500" />
          groups
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-500" />
          quantifiers
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-rose-500" />
          anchors
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-sky-500" />
          char classes
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-500" />
          escapes
        </span>
      </div>
    </div>
  );
}

function HighlightedInput({
  input,
  matchRanges,
}: {
  input: string;
  matchRanges: { index: number; end: number }[];
}) {
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  matchRanges.forEach((range, i) => {
    if (range.index > cursor) {
      parts.push(<span key={`t-${i}`}>{input.slice(cursor, range.index)}</span>);
    }
    parts.push(
      <mark
        key={`m-${i}`}
        data-testid={`match-highlight-${i}`}
        className="rounded-sm bg-emerald-200 px-0.5 text-emerald-900 dark:bg-emerald-500/40 dark:text-emerald-100"
      >
        {input.slice(range.index, range.end)}
      </mark>
    );
    cursor = range.end;
  });
  if (cursor < input.length) {
    parts.push(<span key="t-end">{input.slice(cursor)}</span>);
  }
  return <>{parts}</>;
}

export const Canvas: React.FC<CanvasProps> = ({ state, onChange, onSaveHistory, patternRef }) => {
  const update = (patch: Partial<ToolState>) => onChange?.({ ...state, ...patch });
  const output = React.useMemo(
    () => runPattern(state.pattern, state.flags, state.input),
    [state.pattern, state.flags, state.input]
  );
  const matchRanges = React.useMemo(() => output.matches.slice(0, 500), [output]);

  const toggleFlag = (flag: string) => {
    const flags = state.flags.includes(flag)
      ? state.flags.replace(flag, '')
      : [...state.flags, flag].sort().join('');
    update({ flags });
  };

  const groupNames = React.useMemo(() => {
    if (output.matches.length === 0) return { numbered: [] as string[], named: [] as string[] };
    const first = output.matches[0];
    if (!first) return { numbered: [] as string[], named: [] as string[] };
    const numbered = Object.keys(first.groups)
      .filter((k) => /^\d+$/.test(k))
      .sort((a, b) => Number(a) - Number(b));
    const named = Object.keys(first.groups).filter((k) => !/^\d+$/.test(k));
    return { numbered, named };
  }, [output]);

  return (
    <div className="h-full w-full space-y-4 overflow-y-auto p-4" data-testid="regex-canvas">
      {/* Pattern + flags */}
      <div
        className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900"
        data-testid="pattern-panel"
      >
        <label
          htmlFor="regex-pattern"
          className="mb-1 block text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400"
        >
          Regular expression
        </label>
        <div className="flex items-stretch gap-1 font-mono text-sm" aria-hidden="true">
          <span className="self-center text-lg text-gray-600">/</span>
          <input
            id="regex-pattern"
            ref={patternRef}
            type="text"
            value={state.pattern}
            onChange={(e) => update({ pattern: e.target.value, preset: '' })}
            data-testid="input-pattern"
            spellCheck={false}
            autoComplete="off"
            aria-label="Regular expression pattern"
            className="min-h-[44px] flex-1 rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100"
          />
          <span className="self-center text-lg text-gray-600">/</span>
          <div className="flex items-stretch gap-1" role="group" aria-label="Regex flags">
            {VALID_FLAGS.split('').map((flag) => (
              <button
                key={flag}
                type="button"
                onClick={() => toggleFlag(flag)}
                aria-pressed={state.flags.includes(flag)}
                aria-label={FLAG_TITLES[flag]}
                title={FLAG_TITLES[flag]}
                data-testid={`flag-${flag}`}
                className={`min-h-[44px] min-w-[44px] rounded-md border px-2 font-mono text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                  state.flags.includes(flag)
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-gray-300 bg-gray-50 text-gray-600 hover:bg-gray-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
                }`}
              >
                {flag}
              </button>
            ))}
          </div>
        </div>
        {output.valid ? (
          <p
            className="mt-2 text-xs text-gray-500 dark:text-gray-400"
            data-testid="pattern-annotated"
          >
            <span className="font-mono">{annotateGroups(state.pattern)}</span>
            <span className="ml-2">
              (numbered groups: {groupNames.numbered.length}, named: {groupNames.named.length})
            </span>
          </p>
        ) : (
          <p
            className="mt-2 rounded-md bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-900/30 dark:text-red-300"
            data-testid="pattern-error"
            role="alert"
          >
            {output.error}
          </p>
        )}
      </div>

      {/* Input text */}
      <div
        className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900"
        data-testid="input-panel"
      >
        <div className="mb-1 flex items-center justify-between gap-2">
          <label
            htmlFor="regex-input"
            className="block text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400"
          >
            Test input ({state.input.length} chars)
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => update({ input: '' })}
              data-testid="btn-clear-input"
              className="min-h-[44px] rounded-md border border-gray-300 px-3 text-xs font-medium text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Clear input
            </button>
            <CopyButton value={state.input} label="Copy input" testid="btn-copy-input" />
          </div>
        </div>
        <textarea
          id="regex-input"
          value={state.input}
          onChange={(e) => update({ input: e.target.value, preset: '' })}
          data-testid="input-text"
          rows={5}
          aria-label="Input text to test the pattern against"
          className={`${inputClass} resize-y font-mono`}
        />
        {/* Live highlighted text */}
        <div className="mt-2">
          <h3 className="mb-1 text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Live highlight
          </h3>
          <div
            className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-gray-50 p-3 font-mono text-sm text-gray-800 dark:bg-gray-800/60 dark:text-gray-200"
            data-testid="highlight-view"
            aria-label="Input text with matches highlighted"
          >
            {output.valid && output.found ? (
              <HighlightedInput input={state.input} matchRanges={matchRanges} />
            ) : (
              <>{state.input || <span className="text-gray-400">No input text.</span>}</>
            )}
          </div>
        </div>
      </div>

      {/* Results */}
      <div
        className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900"
        data-testid="result-panel"
        role="status"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Results
          </h3>
          {output.valid && output.found ? (
            <button
              type="button"
              data-testid="btn-save-history"
              onClick={() => onSaveHistory?.(summaryText(state))}
              className="min-h-[44px] rounded-md border border-emerald-500 bg-emerald-50 px-3 text-xs font-medium text-emerald-800 hover:bg-emerald-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:bg-emerald-900/30 dark:text-emerald-200 dark:hover:bg-emerald-900/50"
            >
              Save to history
            </button>
          ) : null}
        </div>
        <p
          className={`mb-3 inline-block rounded-full px-3 py-1 text-xs font-medium ${
            !output.valid
              ? 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'
              : output.found
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'
          }`}
          data-testid="result-badge"
        >
          {!output.valid
            ? 'Pattern error'
            : output.found
              ? `${output.count} match${output.count === 1 ? '' : 'es'} — first at index ${output.firstMatchAt}`
              : 'No match found'}
        </p>

        {state.matchView === 'matches' ? (
          <div data-testid="matches-list-panel">
            {output.matches.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-gray-400" data-testid="matches-empty">
                {output.valid
                  ? 'Nothing to list — no matches in the current input.'
                  : 'Fix the pattern error above to see matches.'}
              </p>
            ) : (
              <ol className="max-h-72 space-y-1 overflow-y-auto" data-testid="matches-list">
                {output.matches.map((m, i) => (
                  <li
                    key={`${m.index}-${i}`}
                    className="flex flex-wrap items-baseline gap-x-3 rounded-md border border-gray-200 px-3 py-2 font-mono text-xs dark:border-gray-800"
                    data-testid={`match-row-${i}`}
                  >
                    <span className="text-gray-500 dark:text-gray-400">
                      [{m.index}–{m.end}]
                    </span>
                    <span className="break-all font-semibold text-emerald-700 dark:text-emerald-300">
                      {m.text.length > 120 ? `${m.text.slice(0, 117)}…` : m.text}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        ) : (
          <div data-testid="groups-panel">
            {groupNames.numbered.length === 0 && groupNames.named.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-gray-400" data-testid="groups-empty">
                This pattern has no capture groups (or no match yet).
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <caption className="sr-only">Capture groups per match</caption>
                  <thead>
                    <tr className="border-b border-gray-300 text-gray-500 dark:border-gray-700 dark:text-gray-400">
                      <th scope="col" className="px-2 py-1.5 font-medium">
                        Match
                      </th>
                      {groupNames.numbered.map((n) => (
                        <th key={n} scope="col" className="px-2 py-1.5 font-medium">
                          ${n}
                        </th>
                      ))}
                      {groupNames.named.map((n) => (
                        <th key={n} scope="col" className="px-2 py-1.5 font-medium">
                          {n}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody data-testid="groups-rows">
                    {output.matches.map((m, i) => (
                      <tr key={i} className="border-b border-gray-100 dark:border-gray-800">
                        <td className="px-2 py-1.5 text-gray-500 dark:text-gray-400">{i}</td>
                        {groupNames.numbered.map((n) => (
                          <td key={n} className="break-all px-2 py-1.5">
                            {m.groups[n] ?? <span className="text-gray-400">—</span>}
                          </td>
                        ))}
                        {groupNames.named.map((n) => (
                          <td key={n} className="break-all px-2 py-1.5">
                            {m.groups[n] ?? <span className="text-gray-400">—</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Syntax breakdown */}
      <div
        className="rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900"
        data-testid="breakdown-panel"
      >
        <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400">
          Pattern breakdown
        </h3>
        <PatternBreakdown pattern={state.pattern} />
      </div>

      <p className="text-center text-xs text-gray-600 dark:text-gray-400">
        Everything runs locally in your browser — patterns and text are never uploaded.
      </p>
    </div>
  );
};
