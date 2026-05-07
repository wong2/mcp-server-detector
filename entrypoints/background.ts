import { getBadgeState } from '@/lib/mcp/badge';
import { readCachedScan, writeCachedScan } from '@/lib/mcp/cache';
import { scanMcpServerCard } from '@/lib/mcp/scanner';
import type { RuntimeMessage, ScanResult, ScanTarget } from '@/lib/mcp/types';
import { createUnsupportedResult, getScanTarget, isScanTarget } from '@/lib/mcp/url';

const inFlightScans = new Map<string, Promise<ScanResult>>();
const lastScannedUrlByTab = new Map<number, string>();

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    void scanActiveTab();
  });

  browser.runtime.onStartup.addListener(() => {
    void scanActiveTab();
  });

  browser.tabs.onActivated.addListener(({ tabId }) => {
    void scanTab(tabId);
  });

  browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' || changeInfo.url) {
      void scanTabIfUrlChanged(tabId, tab);
    }
  });

  browser.tabs.onRemoved.addListener((tabId) => {
    lastScannedUrlByTab.delete(tabId);
  });

  browser.runtime.onMessage.addListener((message: RuntimeMessage) => {
    if (!isRuntimeMessage(message)) return undefined;

    if (message.type === 'mcp:refresh-current-scan') {
      return scanActiveTab({ force: true });
    }

    return scanActiveTab();
  });
});

async function scanActiveTab(options: { force?: boolean } = {}): Promise<ScanResult> {
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });

  if (!tab?.id) {
    return createUnsupportedResult(undefined, 'No active tab is available.');
  }

  return scanTab(tab.id, tab, options);
}

async function scanTab(
  tabId: number,
  tab?: Browser.tabs.Tab,
  options: { force?: boolean } = {},
): Promise<ScanResult> {
  const currentTab = tab ?? (await browser.tabs.get(tabId));

  if (!currentTab.url) {
    const result = createUnsupportedResult(undefined, 'Current tab URL is not available.');
    await updateBadge(tabId, result);
    return result;
  }

  const targetOrResult = getScanTarget(currentTab.url);
  if (!isScanTarget(targetOrResult)) {
    await updateBadge(tabId, targetOrResult);
    return targetOrResult;
  }

  if (!options.force) {
    const cached = await readCachedScan(targetOrResult.origin);
    if (cached) {
      const cachedForTab = {
        ...cached,
        pageUrl: targetOrResult.pageUrl,
        pageOrigin: targetOrResult.pageOrigin,
      };
      await updateBadge(tabId, cachedForTab);
      return cachedForTab;
    }
  }

  const result = await scanTarget(targetOrResult);
  await writeCachedScan(result);
  await updateBadge(tabId, result);
  return result;
}

async function scanTabIfUrlChanged(tabId: number, tab?: Browser.tabs.Tab): Promise<ScanResult | undefined> {
  const currentTab = tab ?? (await browser.tabs.get(tabId));
  if (!currentTab.url) return undefined;

  if (lastScannedUrlByTab.get(tabId) === currentTab.url) {
    return undefined;
  }

  lastScannedUrlByTab.set(tabId, currentTab.url);
  return scanTab(tabId, currentTab);
}

async function scanTarget(target: ScanTarget): Promise<ScanResult> {
  const existing = inFlightScans.get(target.endpoint);
  if (existing) return existing;

  const next = scanMcpServerCard(target).finally(() => {
    inFlightScans.delete(target.endpoint);
  });
  inFlightScans.set(target.endpoint, next);
  return next;
}

async function updateBadge(tabId: number, result: ScanResult): Promise<void> {
  const badge = getBadgeState(result);
  await browser.action.setBadgeText({ tabId, text: badge.text });
  await browser.action.setTitle({ tabId, title: badge.title });

  if (badge.color) {
    await browser.action.setBadgeBackgroundColor({ tabId, color: badge.color });
  }
}

function isRuntimeMessage(message: unknown): message is RuntimeMessage {
  if (!message || typeof message !== 'object') return false;
  const type = (message as { type?: unknown }).type;
  return type === 'mcp:get-current-scan' || type === 'mcp:refresh-current-scan';
}
