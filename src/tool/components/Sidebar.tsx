'use client';

import React from 'react';
import { PRESETS, type ToolState } from '../types';

interface SidebarProps {
  state: ToolState;
  onChange: (next: ToolState) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ state, onChange }) => {
  return (
    <div className="h-full space-y-6 overflow-y-auto p-4 text-sm" data-testid="regex-sidebar">
      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Sample presets</h3>
        <ul className="space-y-1" data-testid="sidebar-presets">
          {PRESETS.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...state,
                    preset: p.id,
                    pattern: p.pattern,
                    flags: p.flags,
                    input: p.input,
                  })
                }
                data-testid={`preset-${p.id}`}
                className="min-h-[44px] w-full rounded px-2 py-2 text-left text-xs text-gray-700 hover:bg-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                {p.label}
                <span className="mt-0.5 block break-all font-mono text-[10px] text-gray-500 dark:text-gray-400">
                  /{p.pattern}/{p.flags}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Flag reference</h3>
        <ul
          className="space-y-1 text-xs text-gray-600 dark:text-gray-300"
          data-testid="sidebar-flags"
        >
          <li>
            <code>g</code> — global, find all matches
          </li>
          <li>
            <code>i</code> — ignore case
          </li>
          <li>
            <code>m</code> — multiline: <code>^</code>/<code>$</code> per line
          </li>
          <li>
            <code>s</code> — dotAll: <code>.</code> matches newlines
          </li>
          <li>
            <code>u</code> — unicode
          </li>
          <li>
            <code>v</code> — unicodeSets
          </li>
          <li>
            <code>y</code> — sticky: match at lastIndex only
          </li>
          <li>
            <code>d</code> — hasIndices (exposed indices)
          </li>
        </ul>
      </div>

      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Match runs</h3>
        {state.history.length === 0 ? (
          <p
            className="text-xs text-gray-600 dark:text-gray-300"
            data-testid="sidebar-history-empty"
          >
            No runs saved yet. Use “Save to history” on the canvas.
          </p>
        ) : (
          <ul className="space-y-1" data-testid="sidebar-history">
            {state.history.map((entry) => (
              <li key={entry.createdAt}>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...state,
                      history: state.history.filter((h) => h.createdAt !== entry.createdAt),
                    })
                  }
                  className="min-h-[44px] w-full rounded px-2 py-2 text-left text-xs text-gray-700 hover:bg-gray-100 hover:line-through focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 dark:text-gray-300 dark:hover:bg-gray-800"
                  title="Click to remove from history"
                >
                  {entry.text}
                  <span className="mt-0.5 block text-[10px] text-gray-500 dark:text-gray-400">
                    {new Date(entry.createdAt).toLocaleString()}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Keyboard shortcuts</h3>
        <ul
          className="space-y-1 text-xs text-gray-600 dark:text-gray-300"
          data-testid="sidebar-shortcuts"
        >
          <li>
            <kbd>M</kbd> — Matches view
          </li>
          <li>
            <kbd>G</kbd> — Groups view
          </li>
          <li>
            <kbd>F</kbd> — Focus pattern input
          </li>
          <li>
            <kbd>C</kbd> — Copy matches
          </li>
          <li>
            <kbd>U</kbd> — Undo
          </li>
          <li>
            <kbd>R</kbd> — Redo
          </li>
        </ul>
        <p className="mt-1 text-[10px] text-gray-500 dark:text-gray-400">
          Shortcuts are inactive while you are typing in an input field.
        </p>
      </div>

      <div>
        <h3 className="mb-2 font-medium text-gray-900 dark:text-gray-100">Share</h3>
        <p className="text-xs text-gray-600 dark:text-gray-300">
          Use the toolbar share button to create a URL containing the current pattern, flags and
          input; open it to restore this session. Import/export works with{' '}
          <code>.itsjust.json</code>.
        </p>
      </div>
    </div>
  );
};
