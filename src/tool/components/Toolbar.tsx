'use client';

import React from 'react';
import { PRESETS, type ToolState } from '../types';

interface ToolbarProps {
  state: ToolState;
  onChange: (next: ToolState) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onClear: () => void;
  onCopyMatches?: () => void;
  onFocusPattern?: () => void;
}

const btnBase =
  'inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500';
const btnIdle =
  'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700';
const btnActive =
  'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:text-white';

export const Toolbar: React.FC<ToolbarProps> = ({
  state,
  onChange,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onClear,
  onCopyMatches,
  onFocusPattern,
}) => {
  const update = (patch: Partial<ToolState>) => onChange({ ...state, ...patch });

  // Real keyboard shortcuts: U undo, R redo, C copy matches, M matches view,
  // G groups view, F focus pattern input. Ignored while typing in form
  // fields so normal editing (and native Ctrl/⌘ combos) are unaffected.
  React.useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return;
        }
      }
      switch (event.key.toLowerCase()) {
        case 'u':
          if (canUndo && onUndo) {
            event.preventDefault();
            onUndo();
          }
          break;
        case 'r':
          if (canRedo && onRedo) {
            event.preventDefault();
            onRedo();
          }
          break;
        case 'c':
          if (onCopyMatches) {
            event.preventDefault();
            onCopyMatches();
          }
          break;
        case 'm':
          event.preventDefault();
          update({ matchView: 'matches' });
          break;
        case 'g':
          event.preventDefault();
          update({ matchView: 'groups' });
          break;
        case 'f':
          event.preventDefault();
          onFocusPattern?.();
          break;
        default:
          break;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [state, canUndo, canRedo, onUndo, onRedo, onCopyMatches, onFocusPattern, onChange]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Regex tool controls"
      >
        <button
          type="button"
          onClick={() => update({ matchView: 'matches' })}
          aria-pressed={state.matchView === 'matches'}
          data-testid="toolbar-view-matches"
          className={`${btnBase} ${state.matchView === 'matches' ? btnActive : btnIdle}`}
          title="Matches view (M)"
        >
          Matches <kbd className="text-[10px]">M</kbd>
        </button>
        <button
          type="button"
          onClick={() => update({ matchView: 'groups' })}
          aria-pressed={state.matchView === 'groups'}
          data-testid="toolbar-view-groups"
          className={`${btnBase} ${state.matchView === 'groups' ? btnActive : btnIdle}`}
          title="Groups view (G)"
        >
          Groups <kbd className="text-[10px]">G</kbd>
        </button>
        <button
          type="button"
          onClick={onFocusPattern}
          data-testid="btn-focus-pattern"
          className={`${btnBase} ${btnIdle}`}
          title="Focus pattern (F)"
        >
          Focus pattern <kbd className="text-[10px]">F</kbd>
        </button>
        <button
          type="button"
          onClick={onCopyMatches}
          data-testid="btn-copy-matches"
          className={`${btnBase} ${btnActive}`}
          title="Copy matches (C)"
        >
          Copy matches <kbd className="text-[10px]">C</kbd>
        </button>
        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          data-testid="btn-undo"
          className={`${btnBase} ${btnIdle} disabled:cursor-not-allowed disabled:opacity-40`}
          title="Undo (U)"
          aria-label="Undo"
        >
          ↶ Undo
        </button>
        <button
          type="button"
          onClick={onRedo}
          disabled={!canRedo}
          data-testid="btn-redo"
          className={`${btnBase} ${btnIdle} disabled:cursor-not-allowed disabled:opacity-40`}
          title="Redo (R)"
          aria-label="Redo"
        >
          ↷ Redo
        </button>
        <button
          type="button"
          onClick={onClear}
          data-testid="btn-clear"
          className={`${btnBase} ${btnIdle}`}
          title="Reset to sample preset"
          aria-label="Clear and reset to sample preset"
        >
          Clear
        </button>
        <label className="inline-flex items-center gap-2 text-xs text-gray-700 dark:text-gray-300">
          <span className="sr-only">Load sample preset</span>
          <select
            value={state.preset}
            onChange={(e) => {
              const preset = PRESETS.find((p) => p.id === e.target.value);
              if (preset) {
                update({
                  preset: preset.id,
                  pattern: preset.pattern,
                  flags: preset.flags,
                  input: preset.input,
                });
              }
            }}
            data-testid="toolbar-preset"
            className="min-h-[44px] rounded-md border border-gray-300 bg-white px-3 py-2 text-xs text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
          >
            <option value="">Sample presets…</option>
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
};
