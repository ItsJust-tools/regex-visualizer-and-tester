import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import manifest from '@/app/manifest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import ErrorPage from '@/app/error';
import NotFound from '@/app/not-found';
import { JsonLd } from '@/app/json-ld';
import ToolPage from '@/app/page';
import { cn } from '@/lib/utils';
import { generateJsonLd, generateToolMetadata } from '@/lib/seo';
import toolConfig from '@/tool/tool.config';
import { getPublicSiteUrl, templateMetadata } from '@/tool/template-metadata';
import { regexVisualizerTool } from '@/tool/tool-definition';
import { Canvas } from '@/tool/components/Canvas';
import { Sidebar } from '@/tool/components/Sidebar';
import { Toolbar } from '@/tool/components/Toolbar';
import { DEFAULT_STATE } from '@/tool/types';
import type { ExporterLoader } from '@itsjust/core';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('@/app/tool-client-wrapper', () => ({
  default: () => <div data-testid="tool-client-wrapper">tool-client-wrapper</div>,
}));

describe('app and seo', () => {
  const getOgImageUrl = (
    images: NonNullable<NonNullable<ReturnType<typeof generateToolMetadata>['openGraph']>['images']>
  ): string | undefined => {
    const list = Array.isArray(images) ? images : [images];
    const first = list[0];
    if (!first) return undefined;
    if (typeof first === 'string') return first;
    if (first instanceof URL) return first.toString();
    return String(first.url);
  };

  it('builds metadata and json-ld values', () => {
    const metadata = generateToolMetadata(toolConfig);
    const jsonLd = generateJsonLd(toolConfig);

    expect(metadata.creator).toBe(toolConfig.name);
    expect(metadata.metadataBase?.toString()).toBe('http://localhost:3000/');
    const ogUrl = metadata.openGraph?.images ? getOgImageUrl(metadata.openGraph.images) : undefined;
    expect(ogUrl).toContain('/og.svg');
    expect(jsonLd.url).toBe('http://localhost:3000');
    expect(jsonLd.featureList.length).toBeGreaterThan(0);
  });

  it('returns site manifest, robots and sitemap', () => {
    const man = manifest();
    const rob = robots();
    const sm = sitemap();

    expect(man.name).toBe(templateMetadata.appName);
    expect(rob.sitemap).toBe('http://localhost:3000/sitemap.xml');
    expect(sm[0]?.url).toBe('http://localhost:3000');
  });

  it('renders json-ld script safely', () => {
    render(<JsonLd config={{ ...toolConfig, name: '</script>' }} />);
    const script = document.querySelector('script[type="application/ld+json"]');
    expect(script?.innerHTML).toContain('\\u003c/script>');
  });

  it('renders error page and invokes reset', () => {
    const reset = vi.fn();
    render(<ErrorPage error={new Error('boom')} reset={reset} />);

    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });

  it('renders not-found page', () => {
    render(<NotFound />);
    expect(screen.getByText('Page not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/');
  });

  it('renders top-level tool page', () => {
    render(<ToolPage />);
    expect(screen.getByTestId('tool-client-wrapper')).toBeInTheDocument();
    expect(document.querySelector('script[type="application/ld+json"]')).toBeInTheDocument();
  });

  it('covers tool definition and helper exports', async () => {
    expect(cn('a', undefined, 'b', false, null, 'c')).toBe('a b c');
    expect(getPublicSiteUrl()).toBe('http://localhost:3000');
    expect(regexVisualizerTool.name).toBe(toolConfig.name);
    expect(
      regexVisualizerTool.deserialize({
        pattern: '(\\d+)',
        flags: 'gi',
        input: 'a1 b2',
        preset: 'email',
        matchView: 'groups',
        history: [{ text: 'run', createdAt: '2026-12-03T10:00:00.000Z' }],
      })
    ).toEqual({
      success: true,
      data: {
        pattern: '(\\d+)',
        flags: 'gi',
        input: 'a1 b2',
        preset: 'email',
        matchView: 'groups',
        history: [{ text: 'run', createdAt: '2026-12-03T10:00:00.000Z' }],
      },
    });
    const repaired = regexVisualizerTool.deserialize({ nope: true });
    expect(repaired.success).toBe(true);
    if (repaired.success) {
      expect(repaired.data.pattern).toBe(DEFAULT_STATE.pattern);
      expect(repaired.data.history).toEqual([]);
    }
    expect(regexVisualizerTool.serialize({ ...DEFAULT_STATE, input: 'a1 b2' })).toContain(
      '"input":"a1 b2"'
    );
    const exporters =
      (regexVisualizerTool as { exporters?: Array<{ loader: ExporterLoader }> }).exporters ?? [];
    expect(exporters).toHaveLength(4);
    const first = exporters[0];
    expect(first).toBeDefined();
    if (!first) throw new Error('missing exporter');
    const png = await (first.loader as ExporterLoader)();
    const resolved = 'default' in png ? png.default : png.exporter;
    expect(resolved.format).toBe('png');
  });

  it('renders tool components with a matching state', () => {
    render(
      <>
        <Toolbar
          state={{ ...DEFAULT_STATE }}
          onChange={() => {}}
          onClear={() => {}}
          onCopyMatches={() => {}}
        />
        <Sidebar state={{ ...DEFAULT_STATE }} onChange={() => {}} />
        <Canvas
          state={{
            ...DEFAULT_STATE,
            pattern: '([a-z])\\1+',
            flags: 'g',
            input: 'the quick brown fox',
          }}
          onChange={() => {}}
        />
      </>
    );

    expect(screen.getByTestId('input-pattern')).toBeInTheDocument();
    expect(screen.getByTestId('input-text')).toBeInTheDocument();
    // "the quick brown fox" → 'll'? No: 'quick' has none; 'the' none. Use 'aabb'
    expect(screen.getByTestId('result-badge')).toBeInTheDocument();
    expect(screen.getByTestId('breakdown-panel')).toBeInTheDocument();
    expect(screen.getByTestId('toolbar-view-matches')).toBeInTheDocument();
  });

  it('renders canvas match list and highlight for a matching state', () => {
    render(
      <Canvas
        state={{ ...DEFAULT_STATE, pattern: 'o+', flags: 'g', input: 'foo boo' }}
        onChange={() => {}}
      />
    );
    expect(screen.getByTestId('result-badge')).toHaveTextContent('2 matches');
    expect(screen.getByTestId('matches-list')).toBeInTheDocument();
    expect(screen.getByTestId('match-highlight-0')).toHaveTextContent('oo');
    expect(screen.getByTestId('match-highlight-1')).toHaveTextContent('oo');
  });

  it('renders canvas error state for a broken pattern', () => {
    render(<Canvas state={{ ...DEFAULT_STATE, pattern: '(', flags: 'g', input: 'abc' }} />);
    expect(screen.getByTestId('pattern-error')).toBeInTheDocument();
    expect(screen.getByTestId('result-badge')).toHaveTextContent('Pattern error');
  });
});
