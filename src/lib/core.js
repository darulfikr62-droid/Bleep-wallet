export const BLEEP1_ADDRESS_RE = /^BLEEP1[0-9a-fA-F]{40}$/;
export const BLEEP2_ADDRESS_RE = /^BLEEP2[0-9a-fA-F]{40}$/;
export const BLEEP_ADDRESS_RE = /^(?:BLEEP1|BLEEP2)[0-9a-fA-F]{40}$/;
export const TX_HASH_RE = /^[0-9a-fA-F]{64}$/;

/** Compare source-reported chain identities without treating missing IDs as equal. */
export function getChainIdentityMismatch(scanChainId, nodeChainId) {
  if (typeof scanChainId !== 'string' || typeof nodeChainId !== 'string') return null;
  const scan = scanChainId.trim();
  const node = nodeChainId.trim();
  if (!scan || !node || scan.toLowerCase() === node.toLowerCase()) return null;
  return { scan, node };
}

/** BLEEP-v1 derives both versioned public address forms from 20-byte digests. */
export function isValidBleepAddress(value) {
  return typeof value === 'string' && BLEEP_ADDRESS_RE.test(value.trim());
}

/** The current BLEEPScan account API contract is BLEEP1-only. */
export function isValidBleepScanAddress(value) {
  return typeof value === 'string' && BLEEP1_ADDRESS_RE.test(value.trim());
}

export function isValidTransactionHash(value) {
  return typeof value === 'string' && TX_HASH_RE.test(value);
}

export function shorten(value, start = 10, end = 8) {
  if (typeof value !== 'string' || !value) return 'Unavailable';
  if (value.length <= start + end + 1) return value;
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

/** Format an integer amount in base units without floating-point conversion. */
export function formatBaseUnits(raw, decimals = 8, locale) {
  if (raw === null || raw === undefined || raw === '') return null;
  if (!/^-?\d+$/.test(String(raw))) return null;
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 36) return null;

  let units;
  try {
    units = BigInt(String(raw));
  } catch {
    return null;
  }

  const negative = units < 0n;
  const absolute = negative ? -units : units;
  const scale = 10n ** BigInt(decimals);
  const whole = absolute / scale;
  const remainder = absolute % scale;
  const wholeText = whole.toLocaleString(locale);
  const fractionText = decimals === 0
    ? ''
    : remainder.toString().padStart(decimals, '0').replace(/0+$/, '');
  const decimalSeparator = new Intl.NumberFormat(locale)
    .formatToParts(1.1)
    .find((part) => part.type === 'decimal')?.value ?? '.';

  return `${negative ? '−' : ''}${wholeText}${fractionText ? decimalSeparator + fractionText : ''}`;
}

/** Return a safe integer timestamp in milliseconds from common API formats. */
export function timestampMs(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string' && !/^\d+(?:\.\d+)?$/.test(value)) {
    const parsedDate = Date.parse(value);
    return Number.isFinite(parsedDate) && parsedDate > 0 ? parsedDate : null;
  }

  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  // BLEEPScan's transaction timestamps are unix seconds; indexed_at fields
  // are unix milliseconds. The threshold keeps both forms explicit.
  const millis = numeric < 100_000_000_000 ? numeric * 1000 : numeric;
  return Number.isSafeInteger(Math.floor(millis)) ? Math.floor(millis) : null;
}

export function formatDateTime(value, locale) {
  const millis = timestampMs(value);
  if (millis === null) return 'Observation time not supplied';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(millis);
}

export function formatRelativeTime(value, now = Date.now(), locale) {
  const millis = timestampMs(value);
  if (millis === null) return 'Time unavailable';
  const seconds = Math.round((millis - now) / 1000);
  const divisions = [
    ['year', 31_536_000],
    ['month', 2_592_000],
    ['day', 86_400],
    ['hour', 3_600],
    ['minute', 60],
    ['second', 1],
  ];
  const [unit, secondsInUnit] = divisions.find(([, size]) => Math.abs(seconds) >= size) ?? divisions.at(-1);
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(Math.round(seconds / secondsInUnit), unit);
}

export function getDirection(transaction, address) {
  if (!transaction || !address) return 'unknown';
  const sender = String(transaction.sender ?? '').toLowerCase();
  const receiver = String(transaction.receiver ?? '').toLowerCase();
  const current = address.toLowerCase();
  if (sender === current && receiver === current) return 'self';
  if (receiver === current) return 'in';
  if (sender === current) return 'out';
  return 'unknown';
}

function statusLine(receipt) {
  if (!receipt || typeof receipt !== 'object') return 'Receipt record returned without a status field.';
  const fields = [];
  for (const key of ['status', 'execution_status', 'confirmations', 'block_height']) {
    const value = receipt[key];
    if (value !== null && value !== undefined && value !== '') {
      fields.push(`${key}: ${String(value)}`);
    }
  }
  return fields.length ? fields.join(' · ') : 'Receipt record returned without status details.';
}

/**
 * Build the watch-only evidence timeline. Missing local events stay missing;
 * an explorer row is described as a report, never as independent verification.
 */
export function buildPassportEvidence({
  transaction,
  receipt = null,
  receiptFetchStatus = 'loaded',
  nodeStatus = null,
  sourceName = 'BLEEPScan',
}) {
  const blockHeight = transaction?.block_height;
  const hasBlock = blockHeight !== null
    && blockHeight !== undefined
    && Number.isFinite(Number(blockHeight))
    && Number(blockHeight) >= 0;
  const indexedAt = transaction?.indexed_at ?? null;
  const receiptObservedAt = receipt?.indexed_at ?? null;
  const localFixture = /fixture/i.test(sourceName);
  const scanSource = /BLEEPScan/i.test(sourceName);
  const indexerSource = localFixture ? sourceName : scanSource ? 'BLEEPScan indexer' : 'BLEEP-v1 node explorer';
  const receiptSource = localFixture ? sourceName : scanSource ? 'BLEEPScan transaction API' : 'BLEEP-v1 node receipt API';
  const reportedNodeStatus = typeof nodeStatus === 'string' ? nodeStatus : nodeStatus?.status;
  const normalizedNodeStatus = typeof reportedNodeStatus === 'string' ? reportedNodeStatus.toLowerCase() : '';
  const nodeStatusObserved = ['pending', 'finalized'].includes(normalizedNodeStatus);
  const nodeStatusMissing = normalizedNodeStatus === 'not_found';

  const evidence = [
    {
      id: 'local-signature',
      title: 'Signed on this device',
      state: 'not-observed',
      source: 'Local wallet',
      observedAt: null,
      verification: 'Not available to a watch-only account',
      description: 'This address is watch-only. The wallet did not sign this transaction and has no local signing record.',
    },
    {
      id: 'node-admission',
      title: reportedNodeStatus ? `BLEEP-v1 node status: ${reportedNodeStatus}` : 'Accepted by a node',
      state: nodeStatusObserved ? 'observed' : nodeStatusMissing || !reportedNodeStatus ? 'not-observed' : 'unavailable',
      source: reportedNodeStatus ? 'BLEEP-v1 node status endpoint' : 'Local wallet',
      observedAt: null,
      verification: reportedNodeStatus ? 'Node-reported · not independently checked' : 'Not observed',
      description: normalizedNodeStatus === 'pending'
        ? 'The node reports this hash in its pending pool at this observation. This does not show that this wallet signed or submitted it, or predict block inclusion.'
        : normalizedNodeStatus === 'finalized'
          ? `The node reports this hash finalized${nodeStatus?.block_height === null || nodeStatus?.block_height === undefined ? '' : ` in block #${Number(nodeStatus.block_height).toLocaleString()}`}. This is a node view, not independent verification or a local submission record.`
          : nodeStatusMissing
            ? 'The node reports no current pending or finalized record for this hash. That is not proof it never existed or was never submitted elsewhere.'
            : 'No local submission event or node status response is available, so this wallet cannot infer node admission.',
    },
    {
      id: 'indexed-inclusion',
      title: hasBlock ? `Indexed in block #${Number(blockHeight).toLocaleString()}` : 'Block inclusion not observed',
      state: hasBlock ? 'observed' : 'not-observed',
      source: indexerSource,
      observedAt: indexedAt,
      verification: hasBlock ? (localFixture ? 'Illustrative fixture · not checked' : 'Reported by explorer · not independently checked') : 'Not observed',
      description: hasBlock
        ? (localFixture
          ? 'The local demo fixture contains a transaction row with this block reference. It is not a network observation or independent block verification.'
          : 'The explorer returned a transaction row with this block height. This is an indexed report, not an independent block verification.')
        : 'No indexed block reference was supplied for this transaction.',
    },
  ];

  if (receiptFetchStatus === 'loading') {
    evidence.push({
      id: 'receipt',
      title: 'Receipt lookup in progress',
      state: 'pending',
      source: receiptSource,
      observedAt: null,
      verification: 'Not checked',
      description: 'The wallet is requesting transaction detail. No receipt outcome is inferred while the request is pending.',
    });
  } else if (receiptFetchStatus === 'error') {
    evidence.push({
      id: 'receipt',
      title: 'Receipt status unavailable',
      state: 'unavailable',
      source: receiptSource,
      observedAt: null,
      verification: 'Not checked',
      description: 'The transaction-detail request failed. The receipt state is unknown; this is not evidence of success or failure.',
    });
  } else if (receipt && typeof receipt === 'object') {
    evidence.push({
      id: 'receipt',
      title: localFixture ? 'Receipt in demo fixture' : 'Receipt reported by explorer',
      state: 'observed',
      source: receiptSource,
      observedAt: receiptObservedAt,
      verification: localFixture ? 'Illustrative fixture · not checked' : 'Reported · not independently checked',
      description: `${localFixture ? 'The local sample contains this raw record: ' : ''}${statusLine(receipt)}. ${localFixture ? 'No network receipt was fetched.' : 'Raw source fields are shown; no independent receipt verification was performed.'}`,
    });
  } else {
    evidence.push({
      id: 'receipt',
      title: localFixture ? 'No receipt in demo fixture' : 'Receipt not returned',
      state: 'unavailable',
      source: receiptSource,
      observedAt: null,
      verification: 'Not observed',
      description: `${localFixture ? 'The local fixture has no receipt record.' : 'The explorer response did not include a receipt.'} A missing receipt does not establish success or failure.`,
    });
  }

  return evidence;
}

/** Normalize an explorer site/API URL and require HTTPS except loopback dev. */
export function normalizeExplorerUrl(input, currentOrigin) {
  if (typeof input !== 'string' || !input.trim()) {
    throw new TypeError('Enter the BLEEPScan site URL.');
  }

  const trimmed = input.trim();
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    throw new TypeError('Enter a full site URL, such as https://scan.example.');
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new TypeError('Enter a valid absolute URL, such as https://scan.example.');
  }

  if (parsed.username || parsed.password) {
    throw new TypeError('Explorer URLs must not contain a username or password.');
  }
  if (parsed.search || parsed.hash) {
    throw new TypeError('Remove the query string and fragment from the explorer URL.');
  }

  const host = parsed.hostname.toLowerCase();
  const loopback = host === 'localhost'
    || host === '127.0.0.1'
    || host === '[::1]'
    || host === '::1';
  const currentIsLoopback = (() => {
    try {
      const currentHost = new URL(currentOrigin).hostname.toLowerCase();
      return currentHost === 'localhost' || currentHost === '127.0.0.1' || currentHost === '[::1]' || currentHost === '::1';
    } catch {
      return false;
    }
  })();

  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopback && currentIsLoopback)) {
    throw new TypeError('Use an HTTPS explorer URL. HTTP is allowed only for a local development server.');
  }

  let pathname = parsed.pathname.replace(/\/+$/, '');
  if (pathname.toLowerCase().endsWith('/api')) pathname = pathname.slice(0, -4).replace(/\/+$/, '');
  parsed.pathname = pathname || '/';
  parsed.search = '';
  parsed.hash = '';

  const siteUrl = parsed.href.replace(/\/$/, '');
  const apiUrl = `${siteUrl}/api`;
  return { siteUrl, apiUrl };
}

/** Validate an origin for the BLEEP-v1 GET-only REST surface. */
export function normalizeNodeUrl(input, currentOrigin) {
  if (typeof input !== 'string' || !input.trim()) {
    throw new TypeError('Enter the BLEEP node RPC origin.');
  }
  const trimmed = input.trim();
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    throw new TypeError('Enter a full node URL, such as https://rpc.example.');
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new TypeError('Enter a valid absolute node URL.');
  }
  if (parsed.username || parsed.password) {
    throw new TypeError('Node URLs must not contain a username or password.');
  }
  if (parsed.search || parsed.hash) {
    throw new TypeError('Remove the query string and fragment from the node URL.');
  }
  const host = parsed.hostname.toLowerCase();
  const isLoopback = (hostname) => hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
  let currentIsLoopback = false;
  try { currentIsLoopback = isLoopback(new URL(currentOrigin).hostname.toLowerCase()); } catch { /* not a local origin */ }
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback(host) && currentIsLoopback)) {
    throw new TypeError('Use an HTTPS node URL. HTTP is allowed only for a local development server.');
  }
  if (parsed.pathname !== '/') {
    throw new TypeError('Enter the node origin only, without an RPC path.');
  }
  parsed.pathname = '/';
  return parsed.origin;
}

export function isFreshEnoughToDisplay(value) {
  // Used only to decide whether a source timestamp is present. The app does
  // not invent a universal stale threshold for upstream BLEEPScan data.
  return timestampMs(value) !== null;
}
