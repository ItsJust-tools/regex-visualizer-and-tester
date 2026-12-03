import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Toolbar } from '@/tool/components/Toolbar';
import { Canvas } from '@/tool/components/Canvas';
import { DEFAULT_STATE, type ToolState } from '@/tool/types';

const baseState: ToolState = {
  ...DEFAULT_STATE,
  pattern: 'o+',
  flags: 'g',
  input: 'foo boo',
  preset: '',
  matchView: 'matches',
};

function renderToolbar(
  props: Partial<{
    state: ToolState;
    onUndo?: () => void;
    onRedo?: () => void;
    canUndo?: boolean;
    canRedo?: boolean;
    onClear: () => void;
    onCopyMatches?: () => void;
    onFocusPattern?: () => void;
    onChange: (next: ToolState) => void;
  }> = {}
) {
  const defaults = {
    state: baseState,
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    canUndo: true,
    canRedo: true,
    onClear: vi.fn(),
    onCopyMatches: vi.fn(),
    onFocusPattern: vi.fn(),
    onChange: vi.fn(),
    ...props,
  };
  const utils = render(<Toolbar {...defaults} />);
  return { utils, defaults };
}

describe('keyboard shortcut handlers (real keydown on window)', () => {
  beforeEach(() => {
    // Make sure a previous test did not leave focus in an input.
    document.body.focus();
  });

  afterEach(() => {
    window.location.hash = '';
  });

  it('U triggers undo when undo is available', () => {
    const { defaults } = renderToolbar();
    fireEvent.keyDown(window, { key: 'u' });
    expect(defaults.onUndo).toHaveBeenCalledTimes(1);
  });

  it('U is a no-op when there is nothing to undo', () => {
    const { defaults } = renderToolbar({ canUndo: false });
    fireEvent.keyDown(window, { key: 'U' });
    expect(defaults.onUndo).not.toHaveBeenCalled();
  });

  it('R triggers redo when redo is available', () => {
    const { defaults } = renderToolbar();
    fireEvent.keyDown(window, { key: 'r' });
    expect(defaults.onRedo).toHaveBeenCalledTimes(1);
  });

  it('C copies matches', () => {
    const { defaults } = renderToolbar();
    fireEvent.keyDown(window, { key: 'c' });
    expect(defaults.onCopyMatches).toHaveBeenCalledTimes(1);
  });

  it('M and G switch the match view', () => {
    const { defaults } = renderToolbar({ state: { ...baseState, matchView: 'matches' } });
    fireEvent.keyDown(window, { key: 'g' });
    expect(defaults.onChange).toHaveBeenCalledWith({ ...baseState, matchView: 'groups' });
    fireEvent.keyDown(window, { key: 'M' });
    expect(defaults.onChange).toHaveBeenLastCalledWith({ ...baseState, matchView: 'matches' });
  });

  it('F focuses the pattern input', () => {
    const { defaults } = renderToolbar();
    fireEvent.keyDown(window, { key: 'f' });
    expect(defaults.onFocusPattern).toHaveBeenCalledTimes(1);
  });

  it('ignores shortcuts while typing in form fields', () => {
    const { defaults } = renderToolbar();
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    fireEvent.keyDown(input, { key: 'u' });
    fireEvent.keyDown(input, { key: 'c' });
    expect(defaults.onUndo).not.toHaveBeenCalled();
    expect(defaults.onCopyMatches).not.toHaveBeenCalled();
    input.remove();
  });

  it('ignores shortcuts with modifier keys so native combos work', () => {
    const { defaults } = renderToolbar();
    fireEvent.keyDown(window, { key: 'u', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'c', metaKey: true });
    expect(defaults.onUndo).not.toHaveBeenCalled();
    expect(defaults.onCopyMatches).not.toHaveBeenCalled();
  });

  it('unhandled keys do nothing', () => {
    const { defaults } = renderToolbar();
    fireEvent.keyDown(window, { key: 'x' });
    expect(defaults.onChange).not.toHaveBeenCalled();
    expect(defaults.onUndo).not.toHaveBeenCalled();
  });
});

describe('canvas UI state transitions', () => {
  it('toggles flag buttons and updates state', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Canvas state={baseState} onChange={onChange} />);
    const flagI = screen.getByTestId('flag-i');
    expect(flagI).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(flagI);
    expect(onChange).toHaveBeenCalledWith({ ...baseState, flags: 'gi' });
    // click again removes the flag
    onChange.mockClear();
    const updated = { ...baseState, flags: 'gi' };
    rerender(<Canvas state={updated} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('flag-i'));
    expect(onChange).toHaveBeenCalledWith({ ...updated, flags: 'g' });
  });

  it('clears the input text', () => {
    const onChange = vi.fn();
    render(<Canvas state={baseState} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('btn-clear-input'));
    expect(onChange).toHaveBeenCalledWith({ ...baseState, input: '', preset: '' });
  });

  it('saves a match run to history', () => {
    const onSaveHistory = vi.fn();
    render(<Canvas state={baseState} onChange={vi.fn()} onSaveHistory={onSaveHistory} />);
    fireEvent.click(screen.getByTestId('btn-save-history'));
    expect(onSaveHistory).toHaveBeenCalledTimes(1);
    expect(onSaveHistory.mock.calls[0]?.[0]).toContain('2 matches');
  });

  it('hides the save button when there is no match', () => {
    render(
      <Canvas state={{ ...baseState, pattern: 'z', flags: '', input: 'abc' }} onChange={vi.fn()} />
    );
    expect(screen.queryByTestId('btn-save-history')).not.toBeInTheDocument();
  });

  it('switches between matches and groups views with the toolbar', () => {
    const { defaults } = renderToolbar({ state: { ...baseState, pattern: '(a)(b?c)' } });
    fireEvent.click(screen.getByTestId('toolbar-view-groups'));
    expect(defaults.onChange).toHaveBeenCalledWith({
      ...baseState,
      pattern: '(a)(b?c)',
      matchView: 'groups',
    });
    render(
      <Canvas
        state={{ ...baseState, pattern: '(a)(b?c)', matchView: 'groups' }}
        onChange={vi.fn()}
      />
    );
    expect(screen.getByTestId('groups-panel')).toBeInTheDocument();
  });

  it('shows an empty groups table hint for patterns without groups', () => {
    render(
      <Canvas state={{ ...baseState, pattern: 'o+', matchView: 'groups' }} onChange={vi.fn()} />
    );
    expect(screen.getByTestId('groups-empty')).toBeInTheDocument();
  });

  it('renders the pattern breakdown tokens', () => {
    render(<Canvas state={{ ...baseState, pattern: '^(a+)(\\d{2})$' }} onChange={vi.fn()} />);
    expect(screen.getByTestId('breakdown-tokens')).toBeInTheDocument();
  });
});
