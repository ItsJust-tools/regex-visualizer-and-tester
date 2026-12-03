import type { Tool, DeserializeResult } from '@itsjust/core';
import toolConfig from './tool.config';
import {
  DEFAULT_STATE,
  MAX_HISTORY,
  VALID_FLAGS,
  type HistoryEntry,
  type MatchView,
  type ToolState,
} from './types';

const VALID_VIEWS: MatchView[] = ['matches', 'groups'];

/** Serialize tool state into a compact JSON string for share/import. */
export function serializeState(state: ToolState): string {
  return JSON.stringify({
    pattern: state.pattern,
    flags: state.flags,
    input: state.input,
    preset: state.preset,
    matchView: state.matchView,
    history: state.history,
  });
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function validFlags(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_STATE.flags;
  return [...new Set(value.toLowerCase().split(''))]
    .filter((f) => VALID_FLAGS.includes(f))
    .sort()
    .join('');
}

function validHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is HistoryEntry =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as HistoryEntry).text === 'string' &&
        typeof (entry as HistoryEntry).createdAt === 'string'
    )
    .slice(0, MAX_HISTORY);
}

/** Validate and recover tool state from an arbitrary payload. */
export function deserializeState(data: unknown): DeserializeResult<ToolState> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return {
      success: false,
      error: 'Invalid data format: expected regex visualizer state object',
    };
  }
  const v = data as Record<string, unknown>;
  const matchView: MatchView = VALID_VIEWS.includes(v.matchView as MatchView)
    ? (v.matchView as MatchView)
    : DEFAULT_STATE.matchView;
  const state: ToolState = {
    pattern: stringOr(v.pattern, DEFAULT_STATE.pattern),
    flags: validFlags(v.flags),
    input: stringOr(v.input, DEFAULT_STATE.input),
    preset: stringOr(v.preset, DEFAULT_STATE.preset),
    matchView,
    history: validHistory(v.history),
  };
  return { success: true, data: state };
}

/** Append a history entry to state, capped at MAX_HISTORY, newest first. */
export function withHistory(state: ToolState, text: string, now = new Date()): ToolState {
  const entry: HistoryEntry = { text, createdAt: now.toISOString() };
  return { ...state, history: [entry, ...state.history].slice(0, MAX_HISTORY) };
}

/** True when a serialized string round-trips back to the same state. */
export function roundTrips(state: ToolState): boolean {
  try {
    const restored = deserializeState(JSON.parse(serializeState(state)));
    return restored.success && JSON.stringify(restored.data) === JSON.stringify(state);
  } catch {
    return false;
  }
}

export const regexVisualizerTool: Tool<ToolState> = {
  id: toolConfig.id,
  name: toolConfig.name,
  version: toolConfig.version,
  config: toolConfig,
  initialState: { ...DEFAULT_STATE },
  serialize: serializeState,
  deserialize: deserializeState,
  exporters: [
    { format: 'png', loader: () => import('./exporters/png') },
    { format: 'jpeg', loader: () => import('./exporters/jpeg') },
    { format: 'webp', loader: () => import('./exporters/webp') },
    { format: 'pdf', loader: () => import('./exporters/pdf') },
  ],
};
