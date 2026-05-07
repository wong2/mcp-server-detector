import { parseCacheMaxAgeMs, withExpiry } from './cache';
import { parseServerCard } from './schema';
import {
  MAX_RESPONSE_BYTES,
  REQUEST_TIMEOUT_MS,
  type ScannerOptions,
  type ScanResult,
  type ScanTarget,
  type ScanWarning,
} from './types';

export async function scanMcpServerCard(target: ScanTarget, options: ScannerOptions = {}): Promise<ScanResult> {
  const fetcher = options.fetcher ?? fetch;
  const now = options.now ?? Date.now;
  const fetchedAt = now();
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const maxResponseBytes = options.maxResponseBytes ?? MAX_RESPONSE_BYTES;
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetcher(target.endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      credentials: 'omit',
      signal: controller.signal,
    });

    const base = createBaseResult(target, fetchedAt, response);
    const cacheTtl = parseCacheMaxAgeMs(response.headers.get('cache-control'));

    if (response.status === 404 || response.status === 410) {
      return withExpiry(
        {
          ...base,
          status: 'not-found',
          errorMessage: `No server card found at ${target.endpoint}.`,
        },
        cacheTtl,
      );
    }

    if (!response.ok) {
      return withExpiry(
        {
          ...base,
          status: 'network-error',
          errorMessage: `Discovery endpoint returned HTTP ${response.status}.`,
        },
        cacheTtl,
      );
    }

    const warnings = [
      ...validateJsonContentType(response.headers.get('content-type')),
      ...validateCorsHeaders(response.headers),
    ];

    const body = await readResponseText(response, maxResponseBytes);
    if (body.tooLarge) {
      return withExpiry(
        {
          ...base,
          status: 'network-error',
          warnings: [
            ...warnings,
            {
              code: 'body-size',
              message: `Discovery document is larger than ${maxResponseBytes} bytes.`,
            },
          ],
          errorMessage: 'Discovery document is too large to inspect safely.',
        },
        cacheTtl,
      );
    }

    let json: unknown;
    try {
      json = JSON.parse(body.text);
    } catch {
      return withExpiry(
        {
          ...base,
          status: 'invalid-json',
          warnings,
          errorMessage: 'Discovery endpoint did not return valid JSON.',
        },
        cacheTtl,
      );
    }

    const parsed = parseServerCard(json);
    const allWarnings = [...warnings, ...parsed.warnings];

    return withExpiry(
      {
        ...base,
        status: allWarnings.length > 0 ? 'found-with-warnings' : 'found',
        serverCard: parsed.card,
        warnings: allWarnings,
      },
      cacheTtl,
    );
  } catch (error) {
    return withExpiry({
      ...createBaseResult(target, fetchedAt),
      status: timedOut ? 'timeout' : 'network-error',
      errorMessage: timedOut ? 'Discovery request timed out.' : getErrorMessage(error),
      warnings: [],
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

function createBaseResult(target: ScanTarget, fetchedAt: number, response?: Response): ScanResult {
  return {
    status: 'network-error',
    pageUrl: target.pageUrl,
    pageOrigin: target.pageOrigin,
    origin: target.origin,
    endpoint: target.endpoint,
    fetchedAt,
    httpStatus: response?.status,
    contentType: response?.headers.get('content-type'),
    warnings: [],
  };
}

function validateJsonContentType(contentType: string | null): ScanWarning[] {
  const normalized = contentType?.split(';', 1)[0]?.trim().toLowerCase();
  if (normalized === 'application/json') return [];

  return [
    {
      code: 'content-type',
      message: contentType
        ? `Content-Type should be application/json, got ${contentType}.`
        : 'Content-Type header is missing.',
    },
  ];
}

function validateCorsHeaders(headers: Headers): ScanWarning[] {
  const warnings: ScanWarning[] = [];
  const allowOrigin = headers.get('access-control-allow-origin');
  const allowMethods = headers.get('access-control-allow-methods');
  const allowHeaders = headers.get('access-control-allow-headers');

  if (allowOrigin !== '*') {
    warnings.push({
      code: 'cors',
      message: 'Access-Control-Allow-Origin should be * for browser-based discovery.',
    });
  }

  if (!containsHeaderToken(allowMethods, 'GET')) {
    warnings.push({
      code: 'cors',
      message: 'Access-Control-Allow-Methods should include GET.',
    });
  }

  if (!containsHeaderToken(allowHeaders, 'Content-Type')) {
    warnings.push({
      code: 'cors',
      message: 'Access-Control-Allow-Headers should include Content-Type.',
    });
  }

  return warnings;
}

async function readResponseText(response: Response, maxBytes: number): Promise<{ text: string; tooLarge: boolean }> {
  if (!response.body) {
    const text = await response.text();
    return {
      text,
      tooLarge: new TextEncoder().encode(text).byteLength > maxBytes,
    };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { text: '', tooLarge: true };
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const buffer = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return {
    text: new TextDecoder().decode(buffer),
    tooLarge: false,
  };
}

function containsHeaderToken(value: string | null, token: string): boolean {
  if (!value) return false;
  const normalizedToken = token.toLowerCase();
  return value
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .includes(normalizedToken);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Discovery request failed.';
}
