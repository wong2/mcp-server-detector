export const WELL_KNOWN_PATH = '/.well-known/mcp-server-card';
export const DEFAULT_SUCCESS_TTL_MS = 60 * 60 * 1000;
export const DEFAULT_FAILURE_TTL_MS = 10 * 60 * 1000;
export const REQUEST_TIMEOUT_MS = 3000;
export const MAX_RESPONSE_BYTES = 256 * 1024;

export type ScanStatus =
  | 'found'
  | 'found-with-warnings'
  | 'not-found'
  | 'invalid-json'
  | 'network-error'
  | 'timeout'
  | 'unsupported';

export interface HeaderRequirement {
  name: string;
  description?: string;
  isRequired?: boolean;
  isSecret?: boolean;
  default?: string;
  choices?: string[];
  [key: string]: unknown;
}

export interface RemoteEndpoint {
  type: string;
  url: string;
  supportedProtocolVersions?: string[];
  headers?: HeaderRequirement[];
  [key: string]: unknown;
}

export interface ServerCardIcon {
  src: string;
  sizes?: string[];
  mimeType?: string;
  theme?: string;
  [key: string]: unknown;
}

export interface ServerCardRepository {
  url?: string;
  source?: string;
  subfolder?: string;
  [key: string]: unknown;
}

export interface ServerCard {
  $schema?: string;
  name?: string;
  version?: string;
  description?: string;
  title?: string;
  websiteUrl?: string;
  repository?: ServerCardRepository;
  icons?: ServerCardIcon[];
  remotes?: RemoteEndpoint[];
  _meta?: Record<string, unknown>;
  [key: string]: unknown;
}

export type WarningCode =
  | 'content-type'
  | 'cors'
  | 'required-field'
  | 'remote'
  | 'schema'
  | 'body-size';

export interface ScanWarning {
  code: WarningCode;
  message: string;
}

export interface ScanTarget {
  pageUrl: string;
  pageOrigin: string;
  origin: string;
  endpoint: string;
}

export interface ScanResult {
  status: ScanStatus;
  pageUrl?: string;
  pageOrigin?: string;
  origin?: string;
  endpoint?: string;
  fetchedAt: number;
  expiresAt?: number;
  httpStatus?: number;
  contentType?: string | null;
  serverCard?: ServerCard;
  warnings: ScanWarning[];
  errorMessage?: string;
  fromCache?: boolean;
  cacheTtlMs?: number;
}

export interface CachedScanRecord {
  result: ScanResult;
}

export interface ScannerOptions {
  fetcher?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
  maxResponseBytes?: number;
}

export type RuntimeMessage =
  | { type: 'mcp:get-current-scan' }
  | { type: 'mcp:refresh-current-scan' };
