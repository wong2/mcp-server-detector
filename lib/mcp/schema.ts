import { z } from 'zod';
import type { ScanWarning, ServerCard, ServerCardIcon } from './types';

const HeaderRequirementSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    isRequired: z.boolean().optional(),
    isSecret: z.boolean().optional(),
    default: z.string().optional(),
    choices: z.array(z.string()).optional(),
  })
  .passthrough();

const RemoteEndpointSchema = z
  .object({
    type: z.string().min(1),
    url: z.string().min(1),
    supportedProtocolVersions: z.array(z.string()).optional(),
    headers: z.array(HeaderRequirementSchema).optional(),
  })
  .passthrough();

const ServerCardSchema = z
  .object({
    $schema: z.string().optional(),
    name: z.string().optional(),
    version: z.string().optional(),
    description: z.string().optional(),
    title: z.string().optional(),
    websiteUrl: z.string().optional(),
    repository: z.record(z.string(), z.unknown()).optional(),
    icons: z.array(z.record(z.string(), z.unknown())).optional(),
    remotes: z.array(RemoteEndpointSchema).optional(),
    _meta: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

export function parseServerCard(value: unknown): { card?: ServerCard; warnings: ScanWarning[] } {
  const warnings: ScanWarning[] = [];

  if (!isPlainObject(value)) {
    return {
      warnings: [
        {
          code: 'schema',
          message: 'Discovery document must be a JSON object.',
        },
      ],
    };
  }

  const parsed = ServerCardSchema.safeParse(value);
  const card = (parsed.success ? parsed.data : sanitizeServerCard(value)) as ServerCard;

  if (!parsed.success) {
    warnings.push({
      code: 'schema',
      message: 'Discovery document has fields that do not match the draft server card shape.',
    });
  }

  if (card.websiteUrl && !isHttpUrl(card.websiteUrl)) {
    delete card.websiteUrl;
    warnings.push({
      code: 'schema',
      message: 'websiteUrl must be an HTTP(S) URL.',
    });
  }

  for (const field of ['name', 'version', 'description'] as const) {
    if (!hasNonEmptyString(card[field])) {
      warnings.push({
        code: 'required-field',
        message: `Missing required field: ${field}.`,
      });
    }
  }

  const remotes = value.remotes;
  if (remotes !== undefined && !Array.isArray(remotes)) {
    warnings.push({
      code: 'remote',
      message: 'remotes must be an array when present.',
    });
    return { card, warnings };
  }

  if (!remotes || remotes.length === 0) {
    warnings.push({
      code: 'remote',
      message: 'No remote MCP transport endpoints are advertised.',
    });
    return { card, warnings };
  }

  remotes.forEach((remote, index) => {
    if (!isPlainObject(remote)) {
      warnings.push({
        code: 'remote',
        message: `Remote #${index + 1} must be an object.`,
      });
      return;
    }

    if (!hasNonEmptyString(remote.type)) {
      warnings.push({
        code: 'remote',
        message: `Remote #${index + 1} is missing type.`,
      });
    }

    if (!hasNonEmptyString(remote.url)) {
      warnings.push({
        code: 'remote',
        message: `Remote #${index + 1} is missing url.`,
      });
      return;
    }

    try {
      new URL(remote.url);
    } catch {
      warnings.push({
        code: 'remote',
        message: `Remote #${index + 1} has an invalid URL.`,
      });
    }
  });

  return { card, warnings };
}

function sanitizeServerCard(value: Record<string, unknown>): ServerCard {
  const card: ServerCard = {};

  copyStringField(value, card, '$schema');
  copyStringField(value, card, 'name');
  copyStringField(value, card, 'version');
  copyStringField(value, card, 'description');
  copyStringField(value, card, 'title');
  copyStringField(value, card, 'websiteUrl');

  if (isPlainObject(value.repository)) {
    card.repository = { ...value.repository };
  }

  if (Array.isArray(value.icons)) {
    const icons = value.icons
      .filter(isPlainObject)
      .map(sanitizeIcon)
      .filter((icon): icon is ServerCardIcon => Boolean(icon));

    if (icons.length > 0) {
      card.icons = icons;
    }
  }

  if (Array.isArray(value.remotes)) {
    card.remotes = value.remotes.filter(isPlainObject).map(sanitizeRemoteEndpoint);
  }

  if (isPlainObject(value._meta)) {
    card._meta = { ...value._meta };
  }

  return card;
}

function sanitizeIcon(value: Record<string, unknown>): ServerCardIcon | undefined {
  if (typeof value.src !== 'string') return undefined;

  const icon: ServerCardIcon = {
    src: value.src,
  };

  if (Array.isArray(value.sizes)) {
    icon.sizes = value.sizes.filter((size): size is string => typeof size === 'string');
  }

  if (typeof value.mimeType === 'string') {
    icon.mimeType = value.mimeType;
  }

  if (typeof value.theme === 'string') {
    icon.theme = value.theme;
  }

  return icon;
}

function sanitizeRemoteEndpoint(value: Record<string, unknown>) {
  const remote = {
    type: typeof value.type === 'string' ? value.type : '',
    url: typeof value.url === 'string' ? value.url : '',
  };

  if (Array.isArray(value.supportedProtocolVersions)) {
    return {
      ...remote,
      supportedProtocolVersions: value.supportedProtocolVersions.filter(
        (version): version is string => typeof version === 'string',
      ),
    };
  }

  return remote;
}

function copyStringField(
  source: Record<string, unknown>,
  target: ServerCard,
  field: '$schema' | 'name' | 'version' | 'description' | 'title' | 'websiteUrl',
): void {
  if (typeof source[field] === 'string') {
    target[field] = source[field];
  }
}

function hasNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
