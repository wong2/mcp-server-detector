import { describe, expect, it } from 'vitest';
import { getBadgeState } from './badge';
import type { ScanResult } from './types';

function result(status: ScanResult['status']): ScanResult {
  return {
    status,
    fetchedAt: Date.now(),
    warnings: [],
  };
}

describe('getBadgeState', () => {
  it('shows MCP for valid cards', () => {
    expect(getBadgeState(result('found')).text).toBe('MCP');
  });

  it('shows a warning marker for cards with issues', () => {
    expect(getBadgeState(result('found-with-warnings')).text).toBe('!');
  });

  it('clears the badge for negative and unsupported results', () => {
    expect(getBadgeState(result('not-found')).text).toBe('');
    expect(getBadgeState(result('unsupported')).text).toBe('');
  });
});
