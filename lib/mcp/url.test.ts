import { describe, expect, it } from 'vitest';
import { getScanTarget, isScanTarget } from './url';
import type { ScanResult } from './types';

describe('getScanTarget', () => {
  it('uses the current HTTPS origin', () => {
    const target = getScanTarget('https://example.com/docs/page?x=1');

    expect(isScanTarget(target)).toBe(true);
    if (!isScanTarget(target)) return;
    expect(target.origin).toBe('https://example.com');
    expect(target.endpoint).toBe('https://example.com/.well-known/mcp-server-card');
  });

  it('upgrades non-local HTTP pages to HTTPS discovery', () => {
    const target = getScanTarget('http://example.com/path');

    expect(isScanTarget(target)).toBe(true);
    if (!isScanTarget(target)) return;
    expect(target.origin).toBe('https://example.com');
    expect(target.endpoint).toBe('https://example.com/.well-known/mcp-server-card');
  });

  it('keeps HTTP for local development hosts', () => {
    const target = getScanTarget('http://localhost:5173/app');

    expect(isScanTarget(target)).toBe(true);
    if (!isScanTarget(target)) return;
    expect(target.origin).toBe('http://localhost:5173');
    expect(target.endpoint).toBe('http://localhost:5173/.well-known/mcp-server-card');
  });

  it('skips unsupported schemes', () => {
    const target = getScanTarget('chrome://extensions');

    expect(isScanTarget(target)).toBe(false);
    expect((target as ScanResult).status).toBe('unsupported');
  });
});
