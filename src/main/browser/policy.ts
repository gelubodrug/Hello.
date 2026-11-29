import type { AgentControl, BrowserTab, ViewBounds } from '../../shared/types';

const SCHEME = /^[a-z][a-z\d+.-]*:/i;
/** An address typed without its scheme: a name with a dot, a port, a path. */
const bareAddress = (value: string) => /^[\w.-]+(?::\d+)?(?:\/[^\s]*)?$/.test(value) && value.includes('.');
/** Names of the person's own network rather than of the web. */
const OWN_NETWORK = /(?:^|\.)(?:localhost|local|lan|home|corp|internal|intranet|test|example|invalid|arpa)$/;

/** The web search for words typed in the address bar. */
function searchURL(words: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(words)}`;
}

/** PURE. Edits between two short words (Levenshtein), stopping early past `most`. */
function distance(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = row;
  }
  return previous[b.length];
}

/**
 * "localhost", or a name that plainly means it (user, 27.11: „e evident ce
 * scrii”): one that holds it ("lolocalhost"), or, with a port after it, one
 * that is two keys from it ("locahost:3000"). Without a port a near word is a
 * word, and is searched.
 */
const meansLocalhost = (host: string, port: boolean) => host === 'localhost'
  || (!host.includes('.') && (host.includes('localhost') || (port && distance(host, 'localhost', 2) <= 2)));

/**
 * PURE. The address a person typed without a scheme, the way a browser reads
 * it, or null for words to search: a port alone ("3000", ":3000") is this
 * Mac; "localhost:3000" is a host and a port, not a scheme called
 * "localhost"; a machine of the person's own (localhost, an IP, a name of
 * their network, a name with a port) is reached over http, a name on the web
 * over https.
 */
export function typedAddress(value: string): string | null {
  const port = /^:?(\d{1,5})(\/\S*)?$/.exec(value);
  if (port && Number(port[1]) > 0 && Number(port[1]) < 65536) return `http://localhost:${port[1]}${port[2] ?? ''}`;
  const parts = /^([\w.-]+)(?::(\d{1,5}))?(\/\S*)?$/.exec(value);
  if (!parts) return null;
  const host = meansLocalhost(parts[1].toLowerCase(), parts[2] !== undefined) ? 'localhost' : parts[1];
  const named = host.includes('.') || host === 'localhost' || parts[2] !== undefined;
  if (!named) return null;
  const own = host === 'localhost' || /^[\d.]+$/.test(host) || OWN_NETWORK.test(host.toLowerCase()) || (!host.includes('.') && parts[2] !== undefined);
  return `${own ? 'http' : 'https'}://${host}${parts[2] !== undefined ? `:${parts[2]}` : ''}${parts[3] ?? ''}`;
}

export function browserURL(input: string): string {
  const value = input.trim();
  if (value === 'about:blank' || value === '') return 'about:blank';
  // A host and a port look like a scheme ("localhost:3000"), so what was typed is read as an address first.
  const typed = typedAddress(value);
  const candidate = typed ?? (SCHEME.test(value) ? value : searchURL(value));
  const url = new URL(candidate);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Use a web address beginning with https:// or http://.');
  }
  if (url.href.length > 8192) throw new Error('This address is too long.');
  return url.href;
}

/**
 * The search a typed address becomes when no site answers to its name, as in
 * any browser (user, 30.09: "smarbill.ro", a letter short of the site, ended
 * in an error). Only a bare name: an address typed with its scheme asks for
 * exactly that address. And only a name on the web: a port, an IP or a name
 * of the person's own network points at a machine of theirs, which a search
 * engine could not find and has no business hearing of.
 */
export function searchInstead(input: string): string | null {
  const value = input.trim();
  if (SCHEME.test(value) || !bareAddress(value)) return null;
  const host = value.split('/')[0].toLowerCase().replace(/\.$/, '');
  if (host.includes(':') || /^[\d.]+$/.test(host) || OWN_NETWORK.test(host)) return null;
  return searchURL(value);
}

export function checkAgentOwnership(tab: BrowserTab, conversationId: string): void {
  if (tab.conversationId !== conversationId) throw new Error('This tab belongs to a different chat.');
}

export function checkAgentAccess(tab: BrowserTab, conversationId: string, mutation = false): void {
  checkAgentOwnership(tab, conversationId);
  if (tab.control === 'off') throw new Error('Agent control is Off for this tab. Ask the user to enable it.');
  if (mutation && tab.control !== 'full') throw new Error('This tab is read only. Full control must be enabled by the user.');
}

export function isAgentControl(mode: unknown): mode is AgentControl {
  return mode === 'off' || mode === 'read' || mode === 'full';
}

export function safeBounds(bounds: ViewBounds, windowWidth: number, windowHeight: number): ViewBounds {
  if (!bounds || ![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)) {
    throw new Error('Invalid browser viewport.');
  }
  const x = Math.min(windowWidth, Math.max(0, Math.round(bounds.x)));
  // The native browser never owns app title/header chrome, even with bad renderer geometry.
  const y = Math.min(windowHeight, Math.max(48, Math.round(bounds.y)));
  return { x, y, width: Math.max(0, Math.min(windowWidth - x, Math.round(bounds.width))), height: Math.max(0, Math.min(windowHeight - y, Math.round(bounds.height))) };
}
