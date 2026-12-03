import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import ToolClient from '@/app/tool-client';
import ToolClientWrapper from '@/app/tool-client-wrapper';
import { serializeState } from '@/tool/tool-definition';
import { DEFAULT_STATE, type ToolState } from '@/tool/types';
import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string';

const writeTextMock = vi.fn().mockResolvedValue(undefined);
const mockToast = vi.fn();

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('next/dynamic', () => ({
  default: () => () => <div data-testid="dynamic-tool-client">dynamic-tool-client</div>,
}));

vi.mock('@/tool', () => ({
  toolConfig: {
    id: 'regex-visualizer-and-tester',
    name: 'Regex Visualizer & Tester',
    version: '1.0.0',
    features: { sidebar: true },
    theme: { brand: 'Regex Visualizer & Tester' },
  },
  templateBaseVersion: '1.4.0',
  Canvas: ({ state }: { state: ToolState }) => (
    <div data-testid="mock-canvas">canvas:{state.matchView}</div>
  ),
  Toolbar: ({ onCopyMatches }: { onCopyMatches?: () => void }) => (
    <div>
      toolbar
      <button type="button" onClick={onCopyMatches}>
        trigger-copy
      </button>
    </div>
  ),
  Sidebar: () => <div>sidebar</div>,
  matchesToText: (state: ToolState) => `${state.pattern} / ${state.flags} — copy text`,
}));

vi.mock('@itsjust/core', () => ({
  ToolShell: ({ toolbar, sidebar, canvas, statusBar }: Record<string, unknown>) => (
    <div>
      <div>{toolbar as ReactNode}</div>
      <div>{sidebar as ReactNode}</div>
      <div>{canvas as ReactNode}</div>
      <div>{statusBar as ReactNode}</div>
    </div>
  ),
  ImportExport: ({ onShare }: { onShare?: () => void }) => (
    <button type="button" onClick={onShare}>
      trigger-share
    </button>
  ),
  useTool: () => {
    let dataRef: ToolState = { ...DEFAULT_STATE };
    return {
      state: {
        get data() {
          return dataRef;
        },
        setData: (next: ToolState | ((prev: ToolState) => ToolState)) => {
          dataRef = typeof next === 'function' ? next(dataRef) : next;
        },
        isDirty: false,
        lastSaved: 'just now',
        canUndo: false,
        canRedo: false,
        undo: vi.fn(),
        redo: vi.fn(),
      },
      toast: mockToast,
      supportedFormats: ['json'],
      handleExport: vi.fn(),
      importFromFile: vi.fn(),
      isImporting: false,
      isExporting: false,
      toolbarActions: { canUndo: false, canRedo: false, onUndo: vi.fn(), onRedo: vi.fn() },
    };
  },
}));

function shareEncodedState(state: ToolState = { ...DEFAULT_STATE, pattern: 'o+' }): string {
  const encoded = compressToEncodedURIComponent(serializeState(state));
  if (!encoded) throw new Error('failed to compress');
  return encoded;
}

describe('app client and help page', () => {
  beforeEach(() => {
    mockToast.mockReset();
    writeTextMock.mockClear();
    Object.defineProperty(navigator, 'clipboard', {
      writable: true,
      value: { writeText: writeTextMock },
    });
    Object.defineProperty(navigator, 'share', { writable: true, value: undefined });
    window.history.replaceState(null, '', 'http://localhost:3000/');
  });

  it('renders dynamic tool client wrapper', () => {
    render(<ToolClientWrapper />);
    expect(screen.getByTestId('dynamic-tool-client')).toBeInTheDocument();
  });

  it('renders the tool shell with toolbar, sidebar, canvas and status bar', () => {
    render(<ToolClient />);
    expect(screen.getByText('toolbar')).toBeInTheDocument();
    expect(screen.getByText('sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('mock-canvas')).toHaveTextContent('canvas:matches');
    expect(screen.getByTestId('status-summary')).toBeInTheDocument();
  });

  it('loads shared URL state on mount', async () => {
    window.history.replaceState(
      null,
      '',
      `http://localhost:3000/?state=${encodeURIComponent(shareEncodedState())}`
    );
    render(<ToolClient />);
    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith('Loaded state from shared URL', 'success');
    });
  });

  it('shares a URL with the current state encoded', async () => {
    render(<ToolClient />);
    fireEvent.click(screen.getByText('trigger-share'));
    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith('Share URL copied to clipboard', 'success');
    });
    const written = writeTextMock.mock.calls[0]?.[0] as string;
    const url = new URL(written);
    const encoded = url.searchParams.get('state');
    expect(encoded).toBeTruthy();
    const restored = decompressFromEncodedURIComponent(encoded ?? '');
    expect(restored).toContain('pattern');
    expect(url.searchParams.get('tool')).toBe('regex-visualizer-and-tester');
  });

  it('copies matches via the toolbar copy button', async () => {
    render(<ToolClient />);
    fireEvent.click(screen.getByText('trigger-copy'));
    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith('Matches copied to clipboard', 'success');
    });
    expect(writeTextMock).toHaveBeenCalledWith('([a-z])\\1+ / g — copy text');
  });
});
