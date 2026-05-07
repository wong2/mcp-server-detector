import {
  AlertTriangle,
  CheckCircle2,
  Clipboard,
  Clock3,
  Code2,
  ExternalLink,
  LoaderCircle,
  RefreshCw,
  SearchX,
  ShieldAlert,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { RemoteEndpoint, RuntimeMessage, ScanResult, ScanStatus } from '@/lib/mcp/types';
import './App.css';

function App() {
  const [result, setResult] = useState<ScanResult | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [copiedValue, setCopiedValue] = useState<string | undefined>();

  useEffect(() => {
    void loadScan('mcp:get-current-scan');
  }, []);

  const card = result?.serverCard;
  const statusView = useMemo(() => getStatusView(result?.status), [result?.status]);
  const websiteHref = getHttpUrl(card?.websiteUrl);
  const repositoryHref = getHttpUrl(card?.repository?.url);
  const usesUpgradedOrigin = Boolean(
    result?.pageOrigin && result.origin && result.pageOrigin !== result.origin,
  );

  async function loadScan(type: RuntimeMessage['type']) {
    setIsLoading(true);
    setError(undefined);

    try {
      const response = (await browser.runtime.sendMessage({ type } satisfies RuntimeMessage)) as ScanResult;
      setResult(response);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Unable to scan the active tab.');
    } finally {
      setIsLoading(false);
    }
  }

  async function copyValue(value: string) {
    await navigator.clipboard.writeText(value);
    setCopiedValue(value);
    window.setTimeout(() => setCopiedValue(undefined), 1400);
  }

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <p className="eyebrow">MCP Discovery</p>
          <h1>Server Card</h1>
        </div>
        <button
          className="refresh-button"
          type="button"
          onClick={() => void loadScan('mcp:refresh-current-scan')}
          disabled={isLoading}
        >
          <RefreshCw aria-hidden size={14} className={isLoading ? 'spin' : undefined} />
          Refresh
        </button>
      </header>

      <section className={`status-band status-${statusView.tone}`}>
        <statusView.Icon aria-hidden size={18} />
        <div>
          <h2>{isLoading ? 'Scanning' : statusView.label}</h2>
          <p>{isLoading ? 'Checking the well-known endpoint.' : statusView.description}</p>
        </div>
      </section>

      {error ? <p className="inline-error">{error}</p> : null}

      {result?.endpoint ? (
        <section className="endpoint-row">
          <div>
            <span>Endpoint</span>
            <code>{result.endpoint}</code>
          </div>
          <IconButton
            label={copiedValue === result.endpoint ? 'Copied endpoint' : 'Copy endpoint'}
            onClick={() => void copyValue(result.endpoint!)}
          />
        </section>
      ) : null}

      {card ? (
        <section className="card-summary">
          <div className="title-row">
            <div>
              <p className="eyebrow">MCP Server</p>
              <h3>{card.title || card.name || 'Untitled server'}</h3>
            </div>
            {websiteHref || repositoryHref ? (
              <div className="title-actions">
                {websiteHref ? (
                  <a className="external-link" href={websiteHref} target="_blank" rel="noreferrer" title="Open website">
                    <ExternalLink aria-hidden size={14} />
                  </a>
                ) : null}
                {repositoryHref ? (
                  <a
                    className="external-link"
                    href={repositoryHref}
                    target="_blank"
                    rel="noreferrer"
                    title="Open repository"
                  >
                    <Code2 aria-hidden size={14} />
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>

          {card.description ? <p className="description">{card.description}</p> : null}

          <dl className="metadata-grid">
            <div>
              <dt>Name</dt>
              <dd>{card.name || 'Missing'}</dd>
            </div>
            <div>
              <dt>Version</dt>
              <dd>{card.version || 'Missing'}</dd>
            </div>
            <div>
              <dt>Fetched</dt>
              <dd>{formatTime(result.fetchedAt)}</dd>
            </div>
            <div>
              <dt>Cache</dt>
              <dd>{result.fromCache ? 'Hit' : 'Fresh'}</dd>
            </div>
          </dl>

          {card.remotes?.length ? (
            <div className="server-remotes">
              <div className="section-heading">
                <h3>Remotes</h3>
                <span>{card.remotes.length}</span>
              </div>
              <div className="remote-list">
                {card.remotes.map((remote, index) => (
                  <RemoteRow
                    key={`${remote.type}-${remote.url}-${index}`}
                    remote={remote}
                    copiedValue={copiedValue}
                    onCopy={copyValue}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {result?.warnings.length ? (
        <section className="section">
          <div className="section-heading">
            <h3>Warnings</h3>
            <span>{result.warnings.length}</span>
          </div>
          <ul className="warning-list">
            {result.warnings.map((warning, index) => (
              <li key={`${warning.code}-${index}`}>
                <AlertTriangle aria-hidden size={15} />
                <span>{warning.message}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {result?.errorMessage && result.status !== 'found' && result.status !== 'found-with-warnings' ? (
        <p className="muted-message">{result.errorMessage}</p>
      ) : null}

      {usesUpgradedOrigin ? (
        <p className="muted-message">
          Discovery used HTTPS for {result?.pageOrigin}.
        </p>
      ) : null}
    </main>
  );
}

interface RemoteRowProps {
  remote: RemoteEndpoint;
  copiedValue?: string;
  onCopy: (value: string) => Promise<void>;
}

function RemoteRow({ remote, copiedValue, onCopy }: RemoteRowProps) {
  return (
    <article className="remote-row">
      <div className="remote-main">
        <div className="remote-copy-row">
          <span className="pill">{remote.type || 'unknown'}</span>
          {remote.url ? (
            <IconButton
              label={copiedValue === remote.url ? 'Copied remote URL' : 'Copy remote URL'}
              onClick={() => void onCopy(remote.url)}
            />
          ) : null}
        </div>
        <code>{remote.url || 'Missing URL'}</code>
      </div>
    </article>
  );
}

interface IconButtonProps {
  label: string;
  onClick: () => void;
}

function IconButton({ label, onClick }: IconButtonProps) {
  return (
    <button className="icon-button" type="button" aria-label={label} title={label} onClick={onClick}>
      <Clipboard aria-hidden size={15} />
    </button>
  );
}

interface StatusView {
  label: string;
  description: string;
  tone: 'ok' | 'warning' | 'neutral' | 'error';
  Icon: LucideIcon;
}

function getStatusView(status: ScanStatus | undefined): StatusView {
  switch (status) {
    case 'found':
      return {
        label: 'Found',
        description: 'This site exposes a primary MCP Server Card.',
        tone: 'ok',
        Icon: CheckCircle2,
      };
    case 'found-with-warnings':
      return {
        label: 'Found with warnings',
        description: 'The card is readable, with draft compliance issues.',
        tone: 'warning',
        Icon: ShieldAlert,
      };
    case 'not-found':
      return {
        label: 'Not found',
        description: 'No primary Server Card was found for this origin.',
        tone: 'neutral',
        Icon: SearchX,
      };
    case 'invalid-json':
      return {
        label: 'Invalid JSON',
        description: 'The endpoint responded, but the body is not JSON.',
        tone: 'error',
        Icon: AlertTriangle,
      };
    case 'timeout':
      return {
        label: 'Timed out',
        description: 'The discovery endpoint did not respond in time.',
        tone: 'error',
        Icon: Clock3,
      };
    case 'network-error':
      return {
        label: 'Network error',
        description: 'The discovery request could not be completed.',
        tone: 'error',
        Icon: WifiOff,
      };
    case 'unsupported':
      return {
        label: 'Unsupported page',
        description: 'This page cannot be scanned for web discovery metadata.',
        tone: 'neutral',
        Icon: SearchX,
      };
    default:
      return {
        label: 'Scanning',
        description: 'Checking the well-known endpoint.',
        tone: 'neutral',
        Icon: LoaderCircle,
      };
  }
}

function formatTime(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(timestamp);
}

function getHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;

  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export default App;
