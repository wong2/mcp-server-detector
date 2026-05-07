import { describe, expect, it } from 'vitest';
import { parseServerCard } from './schema';
import type { ServerCard } from './types';

const validCard: ServerCard = {
  name: 'com.example/search',
  version: '1.0.0',
  description: 'Search example data.',
  websiteUrl: 'https://example.com',
  remotes: [
    {
      type: 'streamable-http',
      url: 'https://mcp.example.com/http',
    },
  ],
};

describe('parseServerCard', () => {
  it('rejects non-object discovery documents', () => {
    const result = parseServerCard('nope');

    expect(result.card).toBeUndefined();
    expect(result.warnings).toEqual([
      {
        code: 'schema',
        message: 'Discovery document must be a JSON object.',
      },
    ]);
  });

  it('accepts a valid card without warnings', () => {
    const result = parseServerCard(validCard);

    expect(result.card?.name).toBe('com.example/search');
    expect(result.warnings).toEqual([]);
  });

  it('warns when required fields are missing', () => {
    const result = parseServerCard({
      remotes: [{ type: 'streamable-http', url: 'https://mcp.example.com/http' }],
    });

    expect(result.warnings.filter((warning) => warning.code === 'required-field')).toHaveLength(3);
  });

  it('warns when remotes is not an array', () => {
    const result = parseServerCard({
      ...validCard,
      remotes: 'https://mcp.example.com/http',
    });

    expect(result.warnings).toContainEqual({
      code: 'remote',
      message: 'remotes must be an array when present.',
    });
  });

  it('warns when a remote URL is invalid', () => {
    const result = parseServerCard({
      ...validCard,
      remotes: [{ type: 'streamable-http', url: 'not a url' }],
    });

    expect(result.warnings).toContainEqual({
      code: 'remote',
      message: 'Remote #1 has an invalid URL.',
    });
  });

  it('removes non-HTTP website URLs before returning the card', () => {
    const result = parseServerCard({
      ...validCard,
      websiteUrl: 'javascript:alert(1)',
    });

    expect(result.card?.websiteUrl).toBeUndefined();
    expect(result.warnings).toContainEqual({
      code: 'schema',
      message: 'websiteUrl must be an HTTP(S) URL.',
    });
  });

  it('sanitizes known fields when schema validation fails', () => {
    const result = parseServerCard({
      ...validCard,
      description: { text: 'not renderable' },
      title: ['not renderable'],
      remotes: [{ type: 'streamable-http', url: 42 }],
    });

    expect(result.card?.description).toBeUndefined();
    expect(result.card?.title).toBeUndefined();
    expect(result.card?.remotes?.[0]).toEqual({
      type: 'streamable-http',
      url: '',
    });
    expect(result.warnings.some((warning) => warning.code === 'schema')).toBe(true);
    expect(result.warnings).toContainEqual({
      code: 'remote',
      message: 'Remote #1 is missing url.',
    });
  });
});
