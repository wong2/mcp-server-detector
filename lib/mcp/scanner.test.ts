import { describe, expect, it } from 'vitest';
import { scanMcpServerCard } from './scanner';
import type { ScanTarget, ServerCard } from './types';

const target: ScanTarget = {
  pageUrl: 'https://example.com/app',
  pageOrigin: 'https://example.com',
  origin: 'https://example.com',
  endpoint: 'https://example.com/.well-known/mcp-server-card',
};

const validCard: ServerCard = {
  $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
  name: 'com.example/search',
  version: '1.0.0',
  description: 'Search example data.',
  title: 'Example Search',
  remotes: [
    {
      type: 'streamable-http',
      url: 'https://mcp.example.com/http',
      supportedProtocolVersions: ['2025-03-12', '2025-06-15'],
    },
  ],
};

describe('scanMcpServerCard', () => {
  it('returns found for a compliant server card', async () => {
    const result = await scanMcpServerCard(target, {
      fetcher: mockFetch(jsonResponse(validCard)),
      now: () => 1000,
    });

    expect(result.status).toBe('found');
    expect(result.serverCard?.name).toBe('com.example/search');
    expect(result.expiresAt).toBe(3601_000);
    expect(result.warnings).toEqual([]);
  });

  it('returns not-found for 404 responses', async () => {
    const result = await scanMcpServerCard(target, {
      fetcher: mockFetch(new Response('', { status: 404 })),
      now: () => 1000,
    });

    expect(result.status).toBe('not-found');
    expect(result.expiresAt).toBe(601_000);
  });

  it('warns on the wrong content type', async () => {
    const result = await scanMcpServerCard(target, {
      fetcher: mockFetch(jsonResponse(validCard, { contentType: 'text/plain' })),
    });

    expect(result.status).toBe('found-with-warnings');
    expect(result.warnings.some((warning) => warning.code === 'content-type')).toBe(true);
  });

  it('warns when CORS headers are missing', async () => {
    const result = await scanMcpServerCard(target, {
      fetcher: mockFetch(
        new Response(JSON.stringify(validCard), {
          status: 200,
          headers: {
            'content-type': 'application/json',
          },
        }),
      ),
    });

    expect(result.status).toBe('found-with-warnings');
    expect(result.warnings.filter((warning) => warning.code === 'cors')).toHaveLength(3);
  });

  it('returns invalid-json for malformed bodies', async () => {
    const result = await scanMcpServerCard(target, {
      fetcher: mockFetch(
        new Response('{ nope', {
          status: 200,
          headers: compliantHeaders(),
        }),
      ),
    });

    expect(result.status).toBe('invalid-json');
  });

  it('warns when required fields are missing', async () => {
    const result = await scanMcpServerCard(target, {
      fetcher: mockFetch(jsonResponse({ remotes: [{ type: 'sse', url: 'https://mcp.example.com/sse' }] })),
    });

    expect(result.status).toBe('found-with-warnings');
    expect(result.warnings.filter((warning) => warning.code === 'required-field')).toHaveLength(3);
  });

  it('returns timeout when the request exceeds the deadline', async () => {
    const result = await scanMcpServerCard(target, {
      fetcher: hangingFetch(),
      timeoutMs: 5,
    });

    expect(result.status).toBe('timeout');
  });
});

function jsonResponse(body: unknown, options: { contentType?: string } = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: compliantHeaders(options.contentType),
  });
}

function compliantHeaders(contentType = 'application/json'): HeadersInit {
  return {
    'content-type': contentType,
    'cache-control': 'public, max-age=3600',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET',
    'access-control-allow-headers': 'Content-Type',
  };
}

function mockFetch(response: Response): typeof fetch {
  return (() => Promise.resolve(response.clone())) as typeof fetch;
}

function hangingFetch(): typeof fetch {
  return ((_input: RequestInfo | URL, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'));
      });
    })) as typeof fetch;
}
