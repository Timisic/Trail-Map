export interface MinimalTab {
  id?: number;
  url?: string;
  active?: boolean;
  windowId?: number;
}

export function optionsUrl(baseUrl: string, sessionId?: string): string {
  return `${baseUrl}${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ""}`;
}

export function findExistingOptionsTab(tabs: MinimalTab[], baseUrl: string): MinimalTab | undefined {
  return tabs.find((tab) => Boolean(tab.id && tab.url && sameOptionsPage(tab.url, baseUrl)));
}

export function sameDeepSeekConversationTab(tabUrl: string, targetUrl: string): boolean {
  if (tabUrl === targetUrl) return true;
  return comparableDeepSeekUrl(tabUrl) === comparableDeepSeekUrl(targetUrl);
}

function sameOptionsPage(value: string, baseUrl: string): boolean {
  try {
    const url = new URL(value);
    const base = new URL(baseUrl);
    return url.origin === base.origin && url.pathname === base.pathname;
  } catch {
    return false;
  }
}

function comparableDeepSeekUrl(value: string): string {
  try {
    const url = new URL(value);
    const canonicalPath = canonicalDeepSeekConversationPath(url.pathname);
    return canonicalPath ? `${url.origin}${canonicalPath}` : `${url.origin}${url.pathname}${url.search}`;
  } catch {
    return value;
  }
}

function canonicalDeepSeekConversationPath(pathname: string): string | undefined {
  const match = pathname.match(/\/(?:a\/)?chat\/s\/([^/?#]+)/i);
  return match ? `/chat/s/${match[1]}` : undefined;
}
