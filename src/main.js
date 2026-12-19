import {
  buildPassportEvidence,
  formatBaseUnits,
  formatDateTime,
  formatRelativeTime,
  getChainIdentityMismatch,
  getDirection,
  isValidBleepAddress,
  isValidBleepScanAddress,
  isValidTransactionHash,
  normalizeExplorerUrl,
  normalizeNodeUrl,
  shorten,
} from './lib/core.js';
import { BleepScanClient } from './lib/explorer.js';
import { BleepNodeClient } from './lib/node.js';
import {
  DEMO_ADDRESS,
  demoNetwork,
  demoReceipts,
  getDemoAccount,
  getDemoTransactions,
} from './data/demo.js';

const STORAGE = {
  addresses: 'bleep-wallet.watch-addresses.v1',
  selected: 'bleep-wallet.selected-address.v1',
  explorer: 'bleep-wallet.explorer-site.v1',
  node: 'bleep-wallet.node-origin.v1',
  hideBalance: 'bleep-wallet.hide-balance.v1',
};
const VIEWS = ['overview', 'activity', 'accounts', 'blocks', 'transactions', 'validators', 'assets', 'interchain', 'contracts', 'network', 'search', 'settings'];
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

const iconMarkup = {
  overview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.4" y="3.4" width="7.2" height="7.2" rx="1.8"/><rect x="13.4" y="3.4" width="7.2" height="7.2" rx="1.8"/><rect x="3.4" y="13.4" width="7.2" height="7.2" rx="1.8"/><rect x="13.4" y="13.4" width="7.2" height="7.2" rx="1.8"/></svg>',
  activity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h4l2.1-6 4.1 12 2.2-6H21"/><path d="M4 4h1M19 20h1" opacity=".5"/></svg>',
  accounts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="14" rx="2.4"/><path d="M3.5 9h17M7 14h4"/><circle cx="17" cy="14" r=".8" fill="currentColor" stroke="none"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1a1.8 1.8 0 0 1-2.5 2.5l-.1-.1a1.8 1.8 0 0 0-3 .9v.2a1.8 1.8 0 0 1-3.6 0v-.2a1.8 1.8 0 0 0-3-.9l-.1.1a1.8 1.8 0 0 1-2.5-2.5l.1-.1a1.8 1.8 0 0 0-.9-3H3.7a1.8 1.8 0 0 1 0-3.6h.2a1.8 1.8 0 0 0 .9-3l-.1-.1a1.8 1.8 0 0 1 2.5-2.5l.1.1a1.8 1.8 0 0 0 3-.9v-.2a1.8 1.8 0 0 1 3.6 0v.2a1.8 1.8 0 0 0 3 .9l.1-.1a1.8 1.8 0 0 1 2.5 2.5l-.1.1a1.8 1.8 0 0 0 .9 3h.2a1.8 1.8 0 0 1 0 3.6h-.2a1.8 1.8 0 0 0-.9 3Z" transform="translate(0 1) scale(.92)"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 19 6v5.1c0 4.5-2.9 7.8-7 9.9-4.1-2.1-7-5.4-7-9.9V6l7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  'arrow-right': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.7 9A7 7 0 0 1 18 6.8L20 12M4 12l2 5.2A7 7 0 0 0 18.3 15"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H19a1 1 0 0 1 1 1v14H6a3 3 0 0 1-3-3V7a.5.5 0 0 1 .5-.5Z"/><path d="M3.5 8H20v5h-4a2 2 0 1 1 0-4h4"/><circle cx="16" cy="11.5" r=".7" fill="currentColor" stroke="none"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.6"/></svg>',
  'eye-off': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m3 3 18 18M10.6 6.2A9.6 9.6 0 0 1 12 6c6.2 0 9.5 6 9.5 6a16 16 0 0 1-3.1 3.7M6.2 6.7C3.8 8.1 2.5 12 2.5 12s3.3 6 9.5 6c1.1 0 2.1-.2 3-.5"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m21 3-7.2 18-3.9-7.9L2 9.2 21 3Z"/><path d="M21 3 9.9 13.1"/></svg>',
  receive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v13M6.5 10.5 12 16l5.5-5.5"/><path d="M4 17v3h16v-3"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4.4 4.4L19 7"/></svg>',
  'arrow-up-right': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M7 7h10v10"/></svg>',
  'arrow-down-left': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 7 7 17M17 17H7V7"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  block: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.6 8-4.6M12 12v9"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  hash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m9 3-2 18M17 3l-2 18M4 9h17M3 15h17"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  address: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-4.3 7-11a7 7 0 0 0-14 0c0 6.7 7 11 7 11Z"/><circle cx="12" cy="10" r="2.2"/></svg>',
  warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10.4 4.8 2.9 18a1.4 1.4 0 0 0 1.2 2.1h15.8a1.4 1.4 0 0 0 1.2-2.1L13.6 4.8a1.8 1.8 0 0 0-3.2 0Z"/><path d="M12 9v4M12 16.5h.01"/></svg>',
  database: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3 2 0 3.9-.3 5.3-.9"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.5 12h17M12 3c2.2 2.4 3.4 5.4 3.4 9S14.2 18.6 12 21c-2.2-2.4-3.4-5.4-3.4-9S9.8 5.4 12 3Z"/></svg>',
  server: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="7" rx="2"/><rect x="4" y="14" width="16" height="7" rx="2"/><path d="M8 6.5h.01M8 17.5h.01M12 6.5h5M12 17.5h5"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 13h11l1-13M9 7V4h6v3"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16M14 6l6 6-6 6"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10" width="15" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>',
};

function fillIcons(root = document) {
  for (const node of $$('[data-icon]', root)) {
    const svg = iconMarkup[node.dataset.icon];
    if (svg) node.innerHTML = svg;
  }
}

function safeStorageGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeStorageSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
function safeStorageRemove(key) {
  try { localStorage.removeItem(key); } catch { /* private browsing can block storage */ }
}

function loadSavedAccounts() {
  const saved = safeStorageGet(STORAGE.addresses);
  if (saved === null) return [{ address: DEMO_ADDRESS, label: 'Preview account', type: 'watch-only' }];
  try {
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && isValidBleepAddress(item.address))
      .map((item, index) => ({
        address: item.address,
        label: typeof item.label === 'string' && item.label.trim() ? item.label.trim().slice(0, 32) : `Watched address ${index + 1}`,
        type: 'watch-only',
      }));
  } catch {
    return [];
  }
}

const savedAccounts = loadSavedAccounts();
const savedSelected = safeStorageGet(STORAGE.selected);
const state = {
  view: VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview',
  accounts: savedAccounts,
  selectedAddress: savedAccounts.some((account) => account.address === savedSelected) ? savedSelected : (savedAccounts[0]?.address ?? null),
  explorerUrl: safeStorageGet(STORAGE.explorer) || '',
  nodeUrl: safeStorageGet(STORAGE.node) || '',
  explorerDraft: '',
  nodeDraft: '',
  runtime: { proxyConfigured: false, explorerSiteUrl: '', nodeProxyConfigured: false },
  mode: 'initial',
  network: null,
  scan: { errors: {}, stale: {} },
  nodeData: { errors: {}, stale: {} },
  dataByAddress: new Map(),
  lastError: null,
  isRefreshing: false,
  lastRefreshAt: null,
  hideBalance: safeStorageGet(STORAGE.hideBalance) === 'true',
  filter: 'all',
  validatorFilter: 'all',
  interchainFilter: 'all',
  patBalances: {},
  patBalanceAddress: null,
  patBalanceLoading: false,
  patBalanceError: null,
  pendingConfirmation: null,
  passport: null,
  detail: null,
  searchQuery: '',
  searchResult: null,
  searchError: null,
  searchLoading: false,
  pagination: {
    blocks: { cursor: null, canMore: false, loading: false, source: '' },
    transactions: { cursor: null, canMore: false, loading: false, source: '' },
    interchain: { cursor: null, canMore: false, loading: false, source: '' },
  },
};

let refreshVersion = 0;
let toastTimer;
let liveFeed = null;
let liveRefreshTimer = null;
let patBalanceVersion = 0;

function persistAccounts() {
  safeStorageSet(STORAGE.addresses, JSON.stringify(state.accounts.map(({ address, label }) => ({ address, label }))));
  if (state.selectedAddress) safeStorageSet(STORAGE.selected, state.selectedAddress);
  else safeStorageRemove(STORAGE.selected);
}

function removeUnchosenPreviewAddress() {
  if (safeStorageGet(STORAGE.addresses) === null
    && state.accounts.length === 1
    && state.accounts[0].address === DEMO_ADDRESS) {
    state.accounts = [];
    state.selectedAddress = null;
    persistAccounts();
  }
}

function currentNetwork() {
  if (state.network) return state.network;
  if (state.mode === 'demo') return demoNetwork;
  if (state.nodeData.health) {
    return {
      name: 'BLEEP node',
      chain_id: state.nodeData.health.chain_id || '',
      upstream: { bleep: 'node-reported' },
      token: { symbol: 'BLEEP', name: 'BLEEP', decimals: 8, maxSupplyMicro: null },
      indexers: [],
    };
  }
  return null;
}

function sourceChainMismatch() {
  return getChainIdentityMismatch(
    state.scan.network?.chain_id,
    state.nodeData.health?.chain_id,
  );
}

function tokenSymbol() {
  const symbol = currentNetwork()?.token?.symbol;
  return typeof symbol === 'string' && symbol.trim() ? symbol.trim() : 'BLEEP';
}

function isExplorerConfigured() {
  return Boolean(state.explorerUrl || state.runtime.proxyConfigured);
}

function isNodeConfigured() {
  return Boolean(state.nodeUrl || state.runtime.nodeProxyConfigured);
}

function isAnySourceConfigured() {
  return isExplorerConfigured() || isNodeConfigured();
}

function activeData() {
  if (!state.selectedAddress) return null;
  if (state.mode === 'demo' && !isAnySourceConfigured()) {
    return {
      account: getDemoAccount(state.selectedAddress),
      transactions: getDemoTransactions(state.selectedAddress),
      liveBalance: false,
      upstream: 'local fixture',
      source: 'Demo fixture',
      refreshedAt: null,
    };
  }
  return state.dataByAddress.get(state.selectedAddress) ?? null;
}

function clientForCurrentSource() {
  const base = state.explorerUrl || (state.runtime.proxyConfigured ? location.origin : '');
  if (!base) return null;
  return new BleepScanClient(base, { currentOrigin: location.origin });
}

function clientForCurrentNode() {
  const useProxy = state.runtime.nodeProxyConfigured && (!state.nodeUrl || state.nodeUrl === location.origin);
  const base = useProxy ? location.origin : state.nodeUrl;
  if (!base) return null;
  return new BleepNodeClient(base, {
    currentOrigin: location.origin,
    basePath: useProxy ? '/node' : '',
  });
}

function externalSiteUrl() {
  if (state.explorerUrl) return state.explorerUrl;
  if (state.runtime.explorerSiteUrl) return state.runtime.explorerSiteUrl;
  return '';
}

function explorerPage(path) {
  const site = externalSiteUrl();
  if (!site) return '';
  try {
    const base = site.endsWith('/') ? site : `${site}/`;
    return new URL(path.replace(/^\/+/, ''), base).href;
  } catch {
    return '';
  }
}

function formatInteger(value) {
  if (value === null || value === undefined || value === '') return 'Unavailable';
  if (typeof value === 'bigint') return value.toLocaleString();
  if (typeof value === 'string' && /^\d+$/.test(value)) {
    try { return BigInt(value).toLocaleString(); } catch { return value; }
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.trunc(numeric).toLocaleString() : 'Unavailable';
}

function formatPercentBasisPoints(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return 'Unavailable';
  return `${(Number(value) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
}

function formatAmount(raw, decimals = currentNetwork()?.token?.decimals ?? 8) {
  return formatBaseUnits(raw, decimals) ?? 'Unavailable';
}

function hasIndexedAccount(account) {
  return Boolean(account && (
    account.first_seen_height !== null && account.first_seen_height !== undefined
    || account.last_seen_height !== null && account.last_seen_height !== undefined
    || account.block_height !== null && account.block_height !== undefined
  ));
}

function balancePresentation(data) {
  const mismatch = sourceChainMismatch();
  if (mismatch && data?.balanceSource === 'BLEEP-v1 node account state') {
    if (data.scanAccount) {
      data = { ...data, account: data.scanAccount, balanceSource: 'BLEEPScan account API', nodeAccount: null, liveBalance: false, source: 'BLEEPScan account API' };
    } else {
      return { value: 'Unavailable', unit: '', caption: `Node account values excluded because chain IDs differ (${mismatch.node} vs ${mismatch.scan}).` };
    }
  }
  if (!data || !data.account || data.account.balance === null || data.account.balance === undefined || data.account.balance === '') {
    return { value: 'Unavailable', unit: '', caption: 'No numeric balance was returned for this address.' };
  }
  const network = currentNetwork();
  const decimals = Number.isInteger(network?.token?.decimals) ? network.token.decimals : 8;
  const value = formatBaseUnits(data.account.balance, decimals);
  if (value === null) return { value: 'Unavailable', unit: '', caption: 'The source did not provide a valid integer amount.' };
  const unit = typeof network?.token?.symbol === 'string' && network.token.symbol.trim() ? network.token.symbol.trim() : 'BLEEP';
  if (state.mode === 'demo') return { value, unit, caption: 'Illustrative local fixture · not a real account balance' };
  if (data.stale) return { value, unit, caption: `Stale cached response · last successful lookup ${formatRelativeTime(data.refreshedAt)} · ${data.source || 'source unknown'}` };
  const nodeIsDisplayed = data.balanceSource === 'BLEEP-v1 node account state';
  if (nodeIsDisplayed && data.nodeAccount && data.scanAccount
    && data.nodeAccount.balance !== null && data.nodeAccount.balance !== undefined
    && data.scanAccount.balance !== null && data.scanAccount.balance !== undefined
    && String(data.nodeAccount.balance) !== String(data.scanAccount.balance)) {
    return { value, unit, caption: 'BLEEP-v1 node-reported state · differs from the BLEEPScan account value' };
  }
  if (nodeIsDisplayed) return { value, unit, caption: 'BLEEP-v1 node read · source-reported, not independently verified' };
  if (data.liveBalance) return { value, unit, caption: `Node-reported balance via BLEEPScan · ${data.upstream || 'upstream mode unknown'}` };
  return { value, unit, caption: 'BLEEPScan indexed account value · may lag the node' };
}

function sourceBadge(name, type = 'scan') {
  const cls = type === 'node' ? 'source-badge--node' : type === 'demo' ? 'source-badge--demo' : type === 'error' ? 'source-badge--error' : 'source-badge--scan';
  return `<span class="source-badge ${cls}">${escapeHtml(name)}</span>`;
}

function setNetworkBadgeText() {
  const network = currentNetwork();
  const statusDot = $('#topbar-status-dot');
  const sidebarDot = $('#sidebar-status-dot');
  const topLabel = $('#topbar-network-status');
  const chainLabel = $('#topbar-chain-id');
  const sidebarLabel = $('#sidebar-network-label');
  const sidebarName = $('#sidebar-network-name');
  const sidebarMeta = $('#sidebar-network-meta');
  for (const node of [statusDot, sidebarDot]) node.className = 'status-dot';

  if (state.mode === 'demo') {
    statusDot.classList.add('status-dot--demo');
    sidebarDot.classList.add('status-dot--demo');
    topLabel.textContent = 'Local preview';
    chainLabel.textContent = 'Fixtures · no network queried';
    sidebarLabel.textContent = 'LOCAL PREVIEW';
    sidebarName.textContent = 'Illustrative fixtures';
    sidebarMeta.textContent = 'No explorer or node connected';
  } else if (state.mode === 'connecting' || state.mode === 'initial') {
    statusDot.classList.add('status-dot--loading');
    sidebarDot.classList.add('status-dot--loading');
    topLabel.textContent = 'Checking sources…';
    chainLabel.textContent = network?.chain_id ? `Chain ${network.chain_id}` : 'Read-only source check';
    sidebarLabel.textContent = 'CONNECTING';
    sidebarName.textContent = network?.name || (isExplorerConfigured() ? 'BLEEPScan + node' : 'BLEEP-v1 node');
    sidebarMeta.textContent = 'Public GET requests only';
  } else if (state.mode === 'error') {
    statusDot.classList.add('status-dot--error');
    sidebarDot.classList.add('status-dot--error');
    topLabel.textContent = 'Sources unavailable';
    chainLabel.textContent = network?.chain_id ? `Last reported · ${network.chain_id}` : 'No source response';
    sidebarLabel.textContent = 'SOURCE UNAVAILABLE';
    sidebarName.textContent = network?.name || 'Configured data source';
    sidebarMeta.textContent = 'No live status inferred';
  } else {
    const scanMode = state.scan.network?.upstream?.bleep;
    const nodeStatus = state.nodeData.health?.status;
    const mismatch = sourceChainMismatch();
    const type = mismatch ? 'status-dot--error' : scanMode === 'live' || nodeStatus === 'ok' ? 'status-dot--live' : 'status-dot--demo';
    statusDot.classList.add(type);
    sidebarDot.classList.add(type);
    topLabel.textContent = mismatch ? 'Chain identity mismatch' : state.scan.network
      ? (scanMode === 'live' ? 'BLEEPScan · live reported' : scanMode === 'sim' ? 'BLEEPScan · simulator' : 'BLEEPScan · mode unknown')
      : nodeStatus ? `BLEEP node · ${nodeStatus} reported` : 'Read-only sources connected';
    chainLabel.textContent = [network?.name, network?.chain_id ? `chain ${network.chain_id}` : ''].filter(Boolean).join(' · ') || 'Network identity unavailable';
    sidebarLabel.textContent = mismatch ? 'CHAIN ID MISMATCH' : scanMode === 'sim' ? 'SIMULATOR · REPORTED' : scanMode === 'live' ? 'CONNECTED · REPORTED' : 'READ-ONLY SOURCES';
    sidebarName.textContent = network?.name || 'BLEEP node';
    sidebarMeta.textContent = mismatch ? `Scan ${mismatch.scan} · Node ${mismatch.node}` : network?.chain_id ? `Chain ${network.chain_id}` : 'Chain identity unavailable';
  }
}

function renderNotice() {
  const notice = $('#global-notice');
  const staleResources = [
    ...Object.keys(state.scan.stale || {}).map((key) => `BLEEPScan ${key}`),
    ...Object.keys(state.nodeData.stale || {}).map((key) => `BLEEP-v1 ${key}`),
  ];
  const staleHint = staleResources.length
    ? ` Cached prior responses remain visible as stale for ${staleResources.map(escapeHtml).join(', ')}.` : '';
  const mismatch = sourceChainMismatch();
  if (state.mode === 'demo') {
    notice.className = 'global-notice global-notice--warning';
    notice.innerHTML = '<span class="global-notice-icon" data-icon="info" aria-hidden="true"></span><span><strong>Local preview.</strong> The address balance and activity are illustrative fixtures. Connect BLEEPScan and/or a BLEEP-v1 node in Settings to load repository-backed data. This interface remains watch-only.</span>';
    notice.hidden = false;
    fillIcons(notice);
    return;
  }
  if (state.mode === 'connecting' || state.mode === 'initial') {
    notice.className = 'global-notice global-notice--info';
    notice.innerHTML = '<span class="global-notice-icon" data-icon="globe" aria-hidden="true"></span><span><strong>Checking configured read-only sources.</strong> Only public GET endpoints are called. No keys, recovery material, wallet credentials or signed transactions are sent.</span>';
    notice.hidden = false;
    fillIcons(notice);
    return;
  }
  if (state.mode === 'error') {
    notice.className = 'global-notice global-notice--error';
    notice.innerHTML = `<span class="global-notice-icon" data-icon="warning" aria-hidden="true"></span><span><strong>Configured data sources are unavailable.</strong> ${escapeHtml(state.lastError || 'No source returned data.')} No current network status is inferred.${staleHint} Check Settings or refresh.</span>`;
    notice.hidden = false;
    fillIcons(notice);
    return;
  }
  const mode = state.scan.network?.upstream?.bleep;
  const partialFailures = [Object.keys(state.scan.errors || {}).length, Object.keys(state.nodeData.errors || {}).length].some(Boolean);
  if (mismatch) {
    notice.className = 'global-notice global-notice--warning';
    notice.innerHTML = `<span class="global-notice-icon" data-icon="warning" aria-hidden="true"></span><span><strong>Configured sources report different chain IDs.</strong> BLEEPScan reports ${escapeHtml(mismatch.scan)}; BLEEP-v1 reports ${escapeHtml(mismatch.node)}. These records may refer to different networks and should not be combined.${mode === 'sim' ? ' BLEEPScan also reports simulator mode.' : ''}${staleHint}${partialFailures ? ' Some endpoints failed; see page-level errors.' : ''}</span>`;
  } else if (mode === 'sim') {
    notice.className = 'global-notice global-notice--warning';
    notice.innerHTML = `<span class="global-notice-icon" data-icon="info" aria-hidden="true"></span><span><strong>BLEEPScan reports simulator data.</strong> The indexed chain and any cross-network fixtures are non-production. Treat all displayed values as source-reported, not independently verified.${staleHint}${partialFailures ? ' Some endpoints also failed; see each page for source-specific errors.' : ''}</span>`;
  } else if (partialFailures) {
    notice.className = 'global-notice global-notice--info';
    notice.innerHTML = `<span class="global-notice-icon" data-icon="info" aria-hidden="true"></span><span><strong>Read-only connection active with partial data.</strong> Some endpoints did not respond. See the source-specific errors on each page; missing fields remain unavailable.${staleHint}</span>`;
  } else {
    notice.className = 'global-notice global-notice--info';
    notice.innerHTML = '<span class="global-notice-icon" data-icon="shield" aria-hidden="true"></span><span><strong>Connected to configured read-only sources.</strong> BLEEPScan indexes are explorer reports; BLEEP-v1 node responses are node reports. Neither is independently verified by this wallet.</span>';
  }
  notice.hidden = false;
  fillIcons(notice);
}

function pageIntro({ eyebrow, title, subtitle, actions = '' }) {
  return `<section class="page-intro"><div class="page-intro-copy"><div class="eyebrow">${escapeHtml(eyebrow)}</div><h1 class="page-title">${escapeHtml(title)}</h1><p class="page-subtitle">${escapeHtml(subtitle)}</p></div><div class="page-intro-actions">${actions}</div></section>`;
}

function accountSelect() {
  if (!state.accounts.length) return '';
  const options = state.accounts.map((account) => `<option value="${escapeHtml(account.address)}"${account.address === state.selectedAddress ? ' selected' : ''}>${escapeHtml(account.label)} · ${escapeHtml(shorten(account.address, 9, 7))}</option>`).join('');
  return `<label class="select-wrap"><span class="select-label">ACTIVE ADDRESS · WATCH ONLY</span><select id="account-select" aria-label="Select watched address">${options}</select></label>`;
}

function iconStat(icon, label, value, note) {
  return `<article class="network-stat"><div class="network-stat-head"><span>${escapeHtml(label)}</span><span class="network-stat-icon" data-icon="${icon}" aria-hidden="true"></span></div><strong title="${escapeHtml(value)}">${escapeHtml(value)}</strong><small>${escapeHtml(note)}</small></article>`;
}

function scanRows(resource, key) {
  const scanValue = state.scan[resource];
  const nodeValue = state.nodeData[resource];
  const rowsKey = key || resource;
  const scanRowsValue = Array.isArray(scanValue?.[rowsKey]) ? scanValue[rowsKey] : null;
  const nodeRowsValue = Array.isArray(nodeValue?.[rowsKey]) ? nodeValue[rowsKey] : null;
  if (sourceChainMismatch()) return { rows: scanRowsValue || [], source: scanValue ? 'BLEEPScan' : '' };
  if (scanRowsValue?.length) return { rows: scanRowsValue, source: 'BLEEPScan' };
  if (nodeRowsValue?.length) return { rows: nodeRowsValue, source: 'BLEEP-v1 node' };
  if (scanRowsValue) return { rows: scanRowsValue, source: 'BLEEPScan' };
  if (nodeRowsValue) return { rows: nodeRowsValue, source: 'BLEEP-v1 node' };
  return { rows: [], source: '' };
}

function latestHeight() {
  const scanHeight = state.scan.stats?.latest_height ?? state.scan.network?.latest_indexed_height;
  const nodeHeight = state.nodeData.health?.height;
  if (scanHeight !== null && scanHeight !== undefined) return scanHeight;
  if (sourceChainMismatch()) return null;
  return nodeHeight ?? null;
}

function getGlobalTransactions() {
  const scan = state.scan.transactions;
  const node = state.nodeData.transactions;
  if (sourceChainMismatch()) return { rows: scan?.transactions || [], source: scan ? 'BLEEPScan' : '' };
  if (scan?.transactions?.length) return { rows: scan.transactions, source: 'BLEEPScan' };
  if (node?.transactions?.length) return { rows: node.transactions, source: 'BLEEP-v1 node' };
  if (scan?.transactions) return { rows: scan.transactions, source: 'BLEEPScan' };
  if (node?.transactions) return { rows: node.transactions, source: 'BLEEP-v1 node' };
  if (state.mode === 'demo') return { rows: getDemoTransactions(DEMO_ADDRESS), source: 'Local fixture' };
  return { rows: [], source: '' };
}

function renderOverview() {
  const network = currentNetwork();
  const stats = state.scan.stats || {};
  const nodeHealth = state.nodeData.health || {};
  const validatorData = scanRows('validators', 'validators');
  const activeValidators = state.scan.validators?.active_count
    ?? (!sourceChainMismatch() && state.nodeData.validators?.validators
      ? state.nodeData.validators.validators.filter((item) => item.can_participate === true || item.can_participate === 1).length : null);
  const txCount = stats.total_transactions ?? null;
  const addressCount = stats.total_accounts ?? null;
  const supplyToken = state.scan.tokens?.tokens?.find((token) => token.type === 'native') ?? state.scan.tokens?.tokens?.[0];
  const circulation = supplyToken?.circulating_supply
    ?? (!sourceChainMismatch() ? state.nodeData.supply?.circulating_supply : null) ?? null;
  const totalTxText = txCount === null ? 'Unavailable' : formatInteger(txCount);
  const totalAccountsText = addressCount === null ? 'Unavailable' : formatInteger(addressCount);
  const activeValidatorsText = activeValidators === null ? 'Unavailable' : formatInteger(activeValidators);
  const circulatingText = circulation === null ? 'Unavailable' : `${formatAmount(circulation, network?.token?.decimals ?? 8)} ${network?.token?.symbol || 'BLEEP'}`;
  const heightText = latestHeight() === null ? 'Unavailable' : `#${formatInteger(latestHeight())}`;
  const blockRows = scanRows('blocks', 'blocks').rows.slice(0, 5);
  const txRows = getGlobalTransactions().rows.slice(0, 5);
  const selectedAccount = state.accounts.find((item) => item.address === state.selectedAddress);
  const wallet = selectedAccount ? renderWalletCard(selectedAccount) : `<section class="data-panel"><div class="data-panel-head"><div class="data-panel-title"><h2>Watch a public address</h2><p>No address selected · no wallet keys are used</p></div>${sourceBadge('WATCH ONLY', 'demo')}</div><div class="data-empty"><div><strong>Monitor an address without custody</strong><p>Add a BLEEP1 or BLEEP2 public address. BLEEPScan currently indexes BLEEP1 accounts; BLEEP2 balance and history use the node RPC when configured.</p><button class="button button-primary" type="button" data-action="open-watch-dialog"><span data-icon="plus" aria-hidden="true"></span> Watch address</button></div></div></section>`;
  const avgBlockTime = stats.avg_block_time_ms === null || stats.avg_block_time_ms === undefined
    ? 'Unavailable'
    : `${(Number(stats.avg_block_time_ms) / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })}s`;
  const transactionsLastHour = stats.transactions_last_hour === null || stats.transactions_last_hour === undefined ? 'Unavailable' : formatInteger(stats.transactions_last_hour);
  const mismatch = sourceChainMismatch();
  const sourceNote = mismatch ? `Chain ID mismatch · BLEEPScan ${mismatch.scan} vs BLEEP-v1 ${mismatch.node}` : state.scan.network?.upstream?.bleep === 'sim'
    ? 'Simulator · as reported by BLEEPScan'
    : state.scan.network?.upstream?.bleep === 'live'
      ? 'Upstream mode reported by BLEEPScan · not independently checked'
      : state.nodeData.health ? 'Node response · not independently checked' : 'No network source configured';
  const networkLink = '<a class="text-link" href="#network">Network health <span data-icon="arrow-right" aria-hidden="true"></span></a>';

  return `${pageIntro({
    eyebrow: 'NETWORK & WATCH-ONLY ACCOUNT',
    title: 'A clearer view of BLEEP.',
    subtitle: 'Explore indexed chain data, compare source reports and monitor public addresses. This wallet does not create keys or authorize transactions.',
    actions: accountSelect(),
  })}
    <section class="network-hero" aria-label="Connected network overview">
      <div class="network-hero-copy"><div class="eyebrow">${escapeHtml(network?.name || 'BLEEP network · identity not confirmed')}</div><h2>${network?.chain_id ? `Chain ${escapeHtml(network.chain_id)}` : 'Read-only network overview'}</h2><p>${escapeHtml(sourceNote)}. Account, block and transaction reports retain the provenance supplied by each repository API.</p>
        <div class="network-hero-meta"><span class="network-pill"><span class="status-dot ${mismatch ? 'status-dot--error' : state.mode === 'error' ? 'status-dot--error' : state.mode === 'connecting' ? 'status-dot--loading' : state.scan.network?.upstream?.bleep === 'live' ? 'status-dot--live' : 'status-dot--demo'}"></span><strong>${escapeHtml(mismatch ? 'Chain identity mismatch' : state.mode === 'demo' ? 'Local fixture' : state.mode === 'error' ? 'Source unavailable' : state.mode === 'connecting' ? 'Connecting' : state.scan.network?.upstream?.bleep ? `BLEEPScan · ${state.scan.network.upstream.bleep}` : 'Node / explorer read')}</strong></span>${network?.token?.symbol ? `<span class="network-pill">Asset <strong>${escapeHtml(network.token.symbol)} · ${escapeHtml(String(network.token.decimals))} decimals</strong></span>` : ''}${network?.chain_id ? `<span class="network-pill">Chain ID <strong>${escapeHtml(network.chain_id)}</strong></span>` : ''}</div>
      </div><div class="network-hero-tip" aria-hidden="true"><span data-icon="globe"></span></div>
    </section>
    <section class="network-stat-grid" aria-label="Network statistics">
      ${iconStat('block', 'Latest reported height', heightText, state.scan.network ? 'BLEEPScan indexed height · node shown separately on Health' : 'Node height only when available')}
      ${iconStat('receipt', 'Indexed transactions', totalTxText, state.scan.stats ? `${transactionsLastHour} returned for the last hour` : 'Requires BLEEPScan statistics')}
      ${iconStat('accounts', 'Indexed accounts', totalAccountsText, state.scan.stats ? 'BLEEPScan account index' : 'Account count not supplied')}
      ${iconStat('shield', 'Active validators', activeValidatorsText, state.scan.validators ? `${validatorData.source || 'Source'} validator snapshot` : 'Source count unavailable')}
    </section>
    <section class="explorer-grid" aria-label="Wallet and network details">
      ${wallet}
      <article class="data-panel"><div class="data-panel-head"><div class="data-panel-title"><h2>Supply & chain signals</h2><p>Amounts in exact base units · source-reported only</p></div>${sourceChainMismatch() ? sourceBadge('Chain identity mismatch · node excluded', 'error') : state.nodeData.supply ? sourceBadge('BLEEP-v1 node', 'node') : state.scan.tokens ? sourceBadge('BLEEPScan', 'scan') : sourceBadge('Unavailable', 'error')}</div><div class="data-panel-body"><div class="settings-list settings-list--tight"><li><span>Circulating supply</span><strong>${escapeHtml(circulatingText)}</strong></li><li><span>Maximum supply</span><strong>${supplyToken?.max_supply !== null && supplyToken?.max_supply !== undefined ? `${escapeHtml(formatAmount(supplyToken.max_supply, network?.token?.decimals ?? 8))} ${escapeHtml(network?.token?.symbol || 'BLEEP')}` : network?.token?.maxSupplyMicro !== null && network?.token?.maxSupplyMicro !== undefined ? `${escapeHtml(formatAmount(network.token.maxSupplyMicro, network?.token?.decimals ?? 8))} ${escapeHtml(network.token.symbol || 'BLEEP')}` : 'Unavailable'}</strong></li><li><span>Average block time</span><strong>${escapeHtml(avgBlockTime)}</strong></li><li><span>Current base fee</span><strong>${!sourceChainMismatch() && (state.nodeData.fee?.current_base_fee ?? state.nodeData.supply?.current_base_fee) !== null && (state.nodeData.fee?.current_base_fee ?? state.nodeData.supply?.current_base_fee) !== undefined ? `${escapeHtml(formatAmount(state.nodeData.fee?.current_base_fee ?? state.nodeData.supply?.current_base_fee, network?.token?.decimals ?? 8))} ${escapeHtml(network?.token?.symbol || 'BLEEP')}` : 'Unavailable'}</strong></li><li><span>Interchain completion count</span><strong>${stats.interchain_completed !== null && stats.interchain_completed !== undefined ? `${formatInteger(stats.interchain_completed)} / ${formatInteger(stats.interchain_total)}` : 'Unavailable'}</strong></li></div></div></article>
    </section>
    <section class="explorer-grid explorer-grid--equal" aria-label="Latest chain activity">
      ${renderBlocksPanel(blockRows, 'Latest blocks', 'overview')}
      ${renderTransactionsPanel(txRows, 'Latest transactions', 'overview')}
    </section>
    <div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>${escapeHtml(state.lastRefreshAt ? `Read-only sources refreshed ${formatRelativeTime(state.lastRefreshAt)}.` : 'No source refresh has completed yet.')} ${networkLink} A numeric zero is shown only when returned by an API; missing values remain unavailable.</span></div>`;
}

function renderWalletCard(account) {
  const data = activeData();
  const balance = balancePresentation(data);
  const known = hasIndexedAccount(data?.account);
  const txCount = known && data?.account?.tx_count !== null && data?.account?.tx_count !== undefined ? formatInteger(data.account.tx_count) : 'Unavailable';
  const balanceValue = state.hideBalance ? '••••••' : escapeHtml(balance.value);
  const unit = state.hideBalance ? '' : escapeHtml(balance.unit);
  const mismatch = sourceChainMismatch();
  const displayedBalanceSource = mismatch && data?.balanceSource === 'BLEEP-v1 node account state'
    ? (data.scanAccount ? 'BLEEPScan account API' : null)
    : data?.balanceSource;
  const nodeBalanceDisplayed = displayedBalanceSource === 'BLEEP-v1 node account state';
  const discrepancy = !mismatch && data?.nodeAccount && data?.scanAccount
    && data.nodeAccount.balance !== null && data.nodeAccount.balance !== undefined
    && data.scanAccount.balance !== null && data.scanAccount.balance !== undefined
    && String(data.nodeAccount.balance) !== String(data.scanAccount.balance);
  return `<article class="balance-card">
    <div class="balance-card-top"><div class="balance-label"><span data-icon="wallet" aria-hidden="true"></span> WATCHED BALANCE</div><div class="balance-card-controls"><span class="balance-source-chip"><span class="status-dot ${nodeBalanceDisplayed ? 'status-dot--live' : 'status-dot--demo'}"></span>${escapeHtml(nodeBalanceDisplayed ? 'Node read' : data?.liveBalance ? 'Node via Scan' : balance.value !== 'Unavailable' ? 'Indexed' : 'Unavailable')}</span><button class="balance-eye" type="button" data-action="toggle-balance" aria-label="${state.hideBalance ? 'Show' : 'Hide'} balance" title="${state.hideBalance ? 'Show' : 'Hide'} balance"><span data-icon="${state.hideBalance ? 'eye' : 'eye-off'}" aria-hidden="true"></span></button></div></div>
    <div><div class="balance-amount-row"><div class="balance-amount" title="${escapeHtml(balance.value)}">${balanceValue}</div>${unit ? `<span class="balance-unit">${unit}</span>` : ''}</div><p class="balance-caption">${escapeHtml(balance.caption)}</p>
      ${mismatch ? `<div class="passport-caution passport-caution--top"><span data-icon="warning" aria-hidden="true"></span><span>Chain identity mismatch: BLEEPScan ${escapeHtml(mismatch.scan)} vs BLEEP-v1 ${escapeHtml(mismatch.node)}. Node account values are excluded from this balance view.</span></div>` : discrepancy ? '<div class="passport-caution passport-caution--top"><span data-icon="warning" aria-hidden="true"></span><span>Sources disagree. Node: <strong>' + escapeHtml(formatAmount(data.nodeAccount.balance)) + '</strong> · BLEEPScan: <strong>' + escapeHtml(formatAmount(data.scanAccount.balance)) + '</strong>. Both are shown as reports; neither was selected as independently verified.</span></div>' : ''}
      <div class="balance-divider"></div><div class="balance-card-bottom"><div class="balance-account-info"><span>SELECTED ADDRESS · ${escapeHtml(account.label)}</span><strong title="${escapeHtml(account.address)}">${escapeHtml(shorten(account.address, 12, 10))}</strong><div class="balance-account-address"><code>${escapeHtml(account.address.startsWith('BLEEP2') ? 'BLEEP-v1 version 2 account' : 'Public BLEEP account')}</code><button class="inline-copy" type="button" data-action="copy-address" data-address="${escapeHtml(account.address)}" aria-label="Copy selected address"><span data-icon="copy" aria-hidden="true"></span></button></div></div><span class="watch-only-tag"><span data-icon="eye" aria-hidden="true"></span> WATCH ONLY</span></div>
    </div>
  </article>
  <article class="quick-actions-card"><div><div class="card-heading"><div><h2>Address tools</h2><div class="subheading">Public-address tools only</div></div><span class="watch-only-tag"><span data-icon="shield" aria-hidden="true"></span> SAFE VIEW</span></div>
    <div class="action-stack"><button class="action-button" type="button" data-action="open-receive" data-address="${escapeHtml(account.address)}"><span class="action-icon"><span data-icon="receive" aria-hidden="true"></span></span><span class="action-copy"><strong>View address</strong><small>Copy public account details</small></span><span class="action-arrow" data-icon="arrow-right" aria-hidden="true"></span></button><button class="action-button" type="button" disabled aria-describedby="send-disabled-note"><span class="action-icon action-icon--disabled"><span data-icon="send" aria-hidden="true"></span></span><span class="action-copy"><strong>Send BLEEP</strong><small>Disabled in watch-only phase</small></span><span class="action-arrow" data-icon="lock" aria-hidden="true"></span></button></div>
    <p id="send-disabled-note" class="watch-only-note"><strong>Sending is not wired.</strong> BLEEP-v1 requires authenticated, locally signed transactions. This build has no key handling, signing, login or submit path.</p>
  </div><div class="source-status-row source-status-row--top"><span class="source-logo">#</span><div class="source-copy"><strong>${escapeHtml(txCount)} indexed transactions</strong><small>${escapeHtml(data?.source || 'No account response')}</small></div><span class="source-status-label">${escapeHtml(data?.account?.last_seen_height ?? data?.account?.block_height) || 'UNKNOWN'}</span></div></article>`;
}

function panelHeader(title, subtitle, action = '') {
  return `<div class="data-panel-head"><div class="data-panel-title"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p></div>${action}</div>`;
}

function renderBlocksPanel(rows, title = 'Blocks', variant = 'page') {
  const source = scanRows('blocks', 'blocks').source;
  const content = rows.length
    ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Height</th><th>Block hash</th><th>Transactions</th><th>Proposer</th><th>Time</th></tr></thead><tbody>${rows.map((block) => `<tr><td><button class="table-link" type="button" data-action="open-block" data-height="${escapeHtml(block.height)}">#${escapeHtml(formatInteger(block.height))}</button></td><td><button class="table-link" type="button" data-action="open-block" data-height="${escapeHtml(block.height)}"><code title="${escapeHtml(block.hash)}">${escapeHtml(shorten(block.hash, 8, 6))}</code></button></td><td>${escapeHtml(formatInteger(block.tx_count ?? block.transactions?.length))}</td><td><code title="${escapeHtml(block.proposer || '')}">${escapeHtml(shorten(block.proposer || '', 7, 5))}</code></td><td>${escapeHtml(formatRelativeTime(block.timestamp))}</td></tr>`).join('')}</tbody></table></div>`
    : `<div class="data-empty"><div><strong>${state.mode === 'connecting' ? 'Loading block data' : state.mode === 'demo' ? 'No network block fixture' : state.scan.errors.blocks || state.nodeData.errors.blocks ? 'Block data unavailable' : 'No blocks returned'}</strong><p>${state.mode === 'demo' ? 'Connect BLEEPScan or a BLEEP-v1 node to inspect repository-backed block data.' : state.scan.errors.blocks || state.nodeData.errors.blocks ? escapeHtml(state.scan.errors.blocks || state.nodeData.errors.blocks) : 'An empty response is not proof that the chain has no blocks.'}</p></div></div>`;
  const more = variant === 'page' && state.pagination.blocks.canMore
    ? `<div class="load-more-row"><button class="button button-quiet" type="button" data-action="load-more" data-list="blocks"${state.pagination.blocks.loading ? ' disabled' : ''}>${state.pagination.blocks.loading ? '<span class="spinner" aria-hidden="true"></span> Loading…' : 'Load more blocks'}</button></div>` : '';
  return `<article class="data-panel">${panelHeader(title, source ? `Source · ${source} · indexed block records` : 'Repository-backed block data', variant === 'overview' ? '<a class="text-link" href="#blocks">View all <span data-icon="arrow-right" aria-hidden="true"></span></a>' : sourceBadge(source || 'No source', source === 'BLEEP-v1 node' ? 'node' : source ? 'scan' : 'error'))}<div class="data-panel-body">${content}${more}</div></article>`;
}

function renderTransactionsPanel(rows, title = 'Transactions', variant = 'page') {
  const source = getGlobalTransactions().source;
  const decimals = currentNetwork()?.token?.decimals ?? 8;
  const content = rows.length
    ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Transaction</th><th>From</th><th>To</th><th>Amount</th><th>Block</th><th>Time</th></tr></thead><tbody>${rows.map((tx) => `<tr><td><button class="table-link" type="button" data-action="open-passport" data-hash="${escapeHtml(tx.hash)}"><code title="${escapeHtml(tx.hash)}">${escapeHtml(shorten(tx.hash, 8, 6))}</code></button></td><td><code title="${escapeHtml(tx.sender)}">${escapeHtml(shorten(tx.sender, 7, 5))}</code></td><td><code title="${escapeHtml(tx.receiver)}">${escapeHtml(shorten(tx.receiver, 7, 5))}</code></td><td class="table-amount">${escapeHtml(formatAmount(tx.amount, decimals))} ${escapeHtml(tokenSymbol())}</td><td>${tx.block_height !== null && tx.block_height !== undefined ? `#${escapeHtml(formatInteger(tx.block_height))}` : 'Unknown'}</td><td>${escapeHtml(formatRelativeTime(tx.timestamp))}</td></tr>`).join('')}</tbody></table></div>`
    : `<div class="data-empty"><div><strong>${state.mode === 'connecting' ? 'Loading transactions' : state.mode === 'demo' ? 'No global transaction fixture' : state.scan.errors.transactions || state.nodeData.errors.transactions ? 'Transaction data unavailable' : 'No transactions returned'}</strong><p>${state.mode === 'demo' ? 'Connect a source to load global network activity. Local wallet fixtures do not represent network data.' : state.scan.errors.transactions || state.nodeData.errors.transactions ? escapeHtml(state.scan.errors.transactions || state.nodeData.errors.transactions) : 'The connected source returned no rows for this request.'}</p></div></div>`;
  const more = variant === 'page' && state.pagination.transactions.canMore
    ? `<div class="load-more-row"><button class="button button-quiet" type="button" data-action="load-more" data-list="transactions"${state.pagination.transactions.loading ? ' disabled' : ''}>${state.pagination.transactions.loading ? '<span class="spinner" aria-hidden="true"></span> Loading…' : 'Load more transactions'}</button></div>` : '';
  return `<article class="data-panel">${panelHeader(title, source ? `Source · ${source} · transaction index` : 'Repository-backed transaction data', variant === 'overview' ? '<a class="text-link" href="#transactions">View all <span data-icon="arrow-right" aria-hidden="true"></span></a>' : sourceBadge(source || 'No source', source === 'BLEEP-v1 node' ? 'node' : source ? 'scan' : 'error'))}<div class="data-panel-body">${content}${more}</div></article>`;
}

function renderActivity() {
  const account = state.accounts.find((item) => item.address === state.selectedAddress);
  if (!account) return renderNoAccounts();
  const data = activeData();
  const transactions = [...(data?.transactions ?? [])].sort((a, b) => Number(b.timestamp ?? 0) - Number(a.timestamp ?? 0));
  const filtered = transactions.filter((transaction) => {
    const direction = getDirection(transaction, account.address);
    if (state.filter === 'incoming') return direction === 'in';
    if (state.filter === 'outgoing') return direction === 'out';
    return true;
  });
  const countText = !data ? (state.mode === 'connecting' ? 'Loading source data' : state.mode === 'error' ? 'Data unavailable' : 'No source data')
    : state.mode === 'demo' ? `${filtered.length} illustrative records` : `${filtered.length} rows · ${data.transactionsSource || 'history source unavailable'}${data.stale ? ' · stale cached data' : ''}`;
  const rows = filtered.map((transaction) => {
    const direction = getDirection(transaction, account.address);
    const counterparty = direction === 'in' ? transaction.sender : direction === 'out' ? transaction.receiver : transaction.sender;
    const amount = formatAmount(transaction.amount);
    const sign = direction === 'in' ? '+' : direction === 'out' ? '−' : '';
    const title = direction === 'in' ? 'Received BLEEP' : direction === 'out' ? 'Sent BLEEP' : direction === 'self' ? 'Self transfer' : 'Transaction';
    const iconName = direction === 'in' ? 'arrow-down-left' : direction === 'out' ? 'arrow-up-right' : 'hash';
    const evidenceLabel = transaction.block_height !== null && transaction.block_height !== undefined ? (state.mode === 'demo' ? 'Sample block reference' : (data.transactionsSource || 'Indexed by source')) : 'Block unknown';
    const evidenceClass = transaction.block_height !== null && transaction.block_height !== undefined ? '' : 'evidence-pill--unknown';
    return `<button class="activity-list-row" type="button" data-action="open-passport" data-hash="${escapeHtml(transaction.hash)}" aria-label="Open transaction passport for ${escapeHtml(title)} ${escapeHtml(amount)} ${escapeHtml(tokenSymbol())}">
      <span class="activity-type"><span class="tx-type-icon tx-type-icon--${direction === 'in' || direction === 'out' ? direction : 'unknown'}"><span data-icon="${iconName}" aria-hidden="true"></span></span><span class="activity-type-copy"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(formatRelativeTime(transaction.timestamp))}</small></span></span>
      <span class="activity-cell"><code title="${escapeHtml(transaction.hash)}">${escapeHtml(shorten(transaction.hash, 9, 7))}</code><small>Transaction hash</small></span>
      <span class="activity-cell"><code title="${escapeHtml(counterparty || '')}">${escapeHtml(shorten(counterparty || '', 9, 7))}</code><small>${direction === 'in' ? 'Sender' : direction === 'out' ? 'Recipient' : 'Counterparty'}</small></span>
      <span class="activity-amount ${direction === 'in' ? 'activity-amount--in' : direction === 'out' ? 'activity-amount--out' : ''}">${sign}${escapeHtml(amount)} ${escapeHtml(tokenSymbol())}</span>
      <span class="evidence-pill ${evidenceClass}"><span data-icon="${transaction.block_height !== null && transaction.block_height !== undefined ? 'block' : 'info'}" aria-hidden="true"></span>${escapeHtml(evidenceLabel)}</span>
    </button>`;
  }).join('');
  const error = state.scan.errors.accountTransactions || (sourceChainMismatch() ? null : state.nodeData.errors.accountTransactions);
  return `${pageIntro({ eyebrow: 'PUBLIC ADDRESS HISTORY', title: 'Activity, with context.', subtitle: `Source-reported activity for ${account.label}. A row is an index or node observation, not a claim of finality.`, actions: accountSelect() })}
    <section class="page-toolbar" aria-label="Activity filters"><div class="filter-group" role="group" aria-label="Filter activity"><button class="filter-button" type="button" data-action="set-filter" data-filter="all" aria-pressed="${state.filter === 'all'}">All</button><button class="filter-button" type="button" data-action="set-filter" data-filter="incoming" aria-pressed="${state.filter === 'incoming'}">Incoming</button><button class="filter-button" type="button" data-action="set-filter" data-filter="outgoing" aria-pressed="${state.filter === 'outgoing'}">Outgoing</button></div><span class="activity-count">${escapeHtml(countText)}</span></section>
    <section class="activity-list-panel" aria-label="Transaction activity">${filtered.length ? `<div class="activity-list-head" aria-hidden="true"><span>Activity</span><span>Transaction</span><span>Counterparty</span><span>Amount</span><span>Evidence source</span></div>${rows}` : `<div class="empty-state"><div><span class="empty-state-icon" data-icon="activity" aria-hidden="true"></span><h3>${!data ? (state.mode === 'connecting' ? 'Loading activity' : 'Activity unavailable') : state.filter === 'all' ? 'No activity returned' : `No ${escapeHtml(state.filter)} activity returned`}</h3><p>${error ? escapeHtml(error) : !data ? 'No account history was loaded, so this wallet cannot make a claim about the address activity.' : state.mode === 'demo' ? 'The local fixture is illustrative and does not query a network.' : 'The source returned no matching rows. That is not proof that no such transactions exist.'}</p></div></div>`}</section>
    <div class="activity-footer-note"><span data-icon="info" aria-hidden="true"></span><span><strong>Evidence note.</strong> BLEEPScan rows are indexed reports. BLEEP-v1 node views are node reports. Local signing, node admission and receipt verification are separate facts; open a passport to see what is and is not observed.</span></div>`;
}

function renderAccounts() {
  if (!state.accounts.length) return renderNoAccounts();
  const mismatch = sourceChainMismatch();
  const cards = state.accounts.map((account) => {
    const selected = account.address === state.selectedAddress;
    const data = state.mode === 'demo' && !isAnySourceConfigured() ? { account: getDemoAccount(account.address) } : state.dataByAddress.get(account.address);
    const balance = balancePresentation(data);
    const displayBalance = balance.value === 'Unavailable' ? 'Unavailable' : `${balance.value} ${balance.unit}`;
    const recordSource = data?.source || (state.mode === 'demo' ? 'Local fixture' : 'No current source response');
    return `<article class="address-card ${selected ? 'is-selected' : ''}">
      <div class="address-card-head"><div class="address-identity"><span class="address-token-mark">B</span><div class="address-title"><strong>${escapeHtml(account.label)}</strong><small>${selected ? 'Currently selected' : 'Saved on this device'} · watch only</small></div></div><span class="address-state"><span data-icon="eye" aria-hidden="true"></span> WATCH ONLY</span></div>
      <div class="address-full"><code title="${escapeHtml(account.address)}">${escapeHtml(account.address)}</code><button class="inline-copy" type="button" data-action="copy-address" data-address="${escapeHtml(account.address)}" aria-label="Copy ${escapeHtml(account.label)}"><span data-icon="copy" aria-hidden="true"></span></button></div>
      <div class="address-card-balance"><div><span>Reported balance</span><strong>${escapeHtml(displayBalance)}</strong></div><small>${escapeHtml(recordSource)}</small></div>
      ${mismatch ? `<div class="passport-caution"><span data-icon="warning" aria-hidden="true"></span><span>BLEEPScan reports chain ${escapeHtml(mismatch.scan)}; the node reports ${escapeHtml(mismatch.node)}. Node account values are not applied to this view.</span></div>` : data?.nodeAccount && data?.scanAccount && String(data.nodeAccount.balance) !== String(data.scanAccount.balance) ? '<div class="passport-caution"><span data-icon="warning" aria-hidden="true"></span><span>Node and indexer balance values differ. Both are shown as source reports.</span></div>' : ''}
      <div class="address-card-actions">${selected ? '<button class="button button-quiet" type="button" disabled><span data-icon="check" aria-hidden="true"></span> Selected</button>' : `<button class="button button-quiet" type="button" data-action="select-address" data-address="${escapeHtml(account.address)}">Select address</button>`}<button class="button button-quiet" type="button" data-action="open-receive" data-address="${escapeHtml(account.address)}"><span data-icon="address" aria-hidden="true"></span> Details</button><button class="button button-quiet" type="button" data-action="remove-address" data-address="${escapeHtml(account.address)}" aria-label="Remove ${escapeHtml(account.label)}"><span data-icon="trash" aria-hidden="true"></span></button></div>
    </article>`;
  }).join('');
  return `${pageIntro({ eyebrow: 'LOCAL ADDRESS BOOK', title: 'Your watched addresses.', subtitle: 'Public BLEEP1 and BLEEP2 addresses only. Adding one never grants this app control over funds.', actions: '<button class="button button-primary" type="button" data-action="open-watch-dialog"><span data-icon="plus" aria-hidden="true"></span> Watch address</button>' })}
    <section class="address-grid" aria-label="Watched addresses">${cards}</section><div class="activity-footer-note"><span data-icon="shield" aria-hidden="true"></span><span>Addresses and labels are stored in browser local storage. They are public and unencrypted. BLEEPScan account indexing currently supports BLEEP1; BLEEP2 requires a BLEEP-v1 node endpoint.</span></div>`;
}

function renderBlocks() {
  const page = scanRows('blocks', 'blocks');
  return `${pageIntro({ eyebrow: 'CANONICAL CHAIN DATA', title: 'Blocks, by height.', subtitle: 'BLEEPScan indexed blocks and BLEEP-v1 node reads are compared only when reported chain identities match. Hashes and timestamps remain source-reported.', actions: '<button class="button button-quiet" type="button" data-action="refresh"><span data-icon="refresh" aria-hidden="true"></span> Refresh</button>' })}
    ${renderBlocksPanel(page.rows, 'Recent blocks', 'page')}
    <div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>Block inclusion is displayed only when the source supplied a block record. This wallet does not independently validate consensus, canonicality or signatures.</span></div>`;
}

function renderTransactions() {
  const result = getGlobalTransactions();
  return `${pageIntro({ eyebrow: 'CHAIN ACTIVITY', title: 'Transactions, source by source.', subtitle: 'Global transaction rows from BLEEPScan or BLEEP-v1 are selected by source. Node fallback is suppressed when reported chain identities differ; missing receipt fields stay unknown.', actions: '<button class="button button-quiet" type="button" data-action="refresh"><span data-icon="refresh" aria-hidden="true"></span> Refresh</button>' })}
    ${renderTransactionsPanel(result.rows, 'Recent transactions', 'page')}
    <div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>BLEEP-v1 returns confirmed explorer transaction records from its current chain view. BLEEPScan returns indexed records; either response can lag or disagree with another source.</span></div>`;
}

function renderValidators() {
  const result = scanRows('validators', 'validators');
  const rows = [...result.rows].sort((a, b) => {
    try { return BigInt(String(b.stake ?? 0)) > BigInt(String(a.stake ?? 0)) ? 1 : -1; } catch { return 0; }
  });
  const activeCount = state.scan.validators?.active_count
    ?? (!sourceChainMismatch() && state.nodeData.validators?.validators
      ? state.nodeData.validators.validators.filter((validator) => validator.can_participate === true || validator.can_participate === 1).length : null);
  const totalStake = state.scan.validators?.total_stake
    ?? (!sourceChainMismatch() ? state.nodeData.validators?.total_stake : null) ?? null;
  const sourceName = result.source || (isNodeConfigured() ? 'BLEEP-v1 node' : 'BLEEPScan');
  const cards = rows.map((validator) => {
    const active = validator.can_participate === true || validator.can_participate === 1;
    return `<article class="entity-card"><div class="entity-card-head"><span class="entity-avatar" data-icon="shield" aria-hidden="true"></span><div class="entity-card-title"><strong title="${escapeHtml(validator.id)}">${escapeHtml(shorten(validator.id, 12, 10))}</strong><small>${escapeHtml(validator.status || 'Status not supplied')} · ${active ? 'participation reported' : 'not reported as participating'}</small></div><button class="button button-quiet" type="button" data-action="open-validator" data-validator="${escapeHtml(validator.id)}">Details</button></div><div class="entity-metrics"><div><span>Stake</span><strong>${escapeHtml(formatAmount(validator.stake))} BLEEP</strong></div><div><span>Reputation</span><strong>${validator.reputation === null || validator.reputation === undefined ? 'Unavailable' : escapeHtml(String(validator.reputation))}</strong></div><div><span>Joined epoch</span><strong>${validator.joined_epoch === null || validator.joined_epoch === undefined ? 'Unavailable' : escapeHtml(formatInteger(validator.joined_epoch))}</strong></div></div></article>`;
  }).join('');
  return `${pageIntro({ eyebrow: 'PROOF-OF-STAKE SNAPSHOT', title: 'Validators & stake.', subtitle: 'Current validator fields supplied by the explorer index or node registry. Node fallback is suppressed if reported chain identities differ.', actions: '<button class="button button-quiet" type="button" data-action="refresh"><span data-icon="refresh" aria-hidden="true"></span> Refresh</button>' })}
    <section class="network-stat-grid">${iconStat('shield', 'Validator records', rows.length ? formatInteger(rows.length) : result.source ? '0 returned' : 'Unavailable', `Source · ${sourceName}`)}${iconStat('check', 'Active count', activeCount === null ? 'Unavailable' : formatInteger(activeCount), 'Active predicate as returned by source')}${iconStat('wallet', 'Total reported stake', totalStake === null ? 'Unavailable' : `${formatAmount(totalStake)} BLEEP`, 'Integer base units · 8 decimals')}${iconStat('clock', 'Node report', state.nodeData.health?.status || 'Unavailable', state.nodeData.health ? `Height ${formatInteger(state.nodeData.health.height)}` : 'Node health not configured')}</section>
    ${rows.length ? `<section class="validator-grid u-mt-14">${cards}</section>` : `<div class="data-panel u-mt-14"><div class="data-empty"><div><strong>${state.mode === 'demo' ? 'No validator fixture loaded' : 'Validator records unavailable'}</strong><p>${escapeHtml(state.scan.errors.validators || state.nodeData.errors.validators || 'Connect BLEEPScan or a BLEEP-v1 node. Empty, unavailable and zero are kept distinct.')}</p></div></div></div>`}
    <div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>BLEEP-v1's validator explorer route returns active registry records; BLEEPScan stores an indexed snapshot. Do not read absence from either as proof that no validator exists.</span></div>`;
}

function loadPatBalancesForSelectedAddress() {
  const address = state.selectedAddress;
  const tokens = state.nodeData.patTokens?.tokens || [];
  if (!address || !isValidBleepScanAddress(address) || !isNodeConfigured() || !tokens.length) return;
  const key = `${address}:${tokens.map((token) => token.symbol).join(',')}`;
  if (state.patBalanceAddress === key
    && (state.patBalanceLoading || Object.keys(state.patBalances).length > 0 || state.patBalanceError)) return;
  const client = (() => { try { return clientForCurrentNode(); } catch { return null; } })();
  if (!client) return;
  const version = ++patBalanceVersion;
  state.patBalanceAddress = key;
  state.patBalanceLoading = true;
  state.patBalanceError = null;
  state.patBalances = {};
  Promise.all(tokens.map(async (token) => {
    try { return [token.symbol, { address, value: await client.getPatBalance(token.symbol, address) }]; }
    catch (error) { return [token.symbol, { address, error: error instanceof Error ? error.message : 'PAT balance unavailable.' }]; }
  })).then((entries) => {
    if (version !== patBalanceVersion || state.selectedAddress !== address) return;
    state.patBalances = Object.fromEntries(entries);
    state.patBalanceLoading = false;
    state.patBalanceError = entries.every(([, item]) => item.error)
      ? 'The node did not return a PAT balance for any listed token.' : null;
    render();
  }).catch((error) => {
    if (version !== patBalanceVersion) return;
    state.patBalanceLoading = false;
    state.patBalanceError = error instanceof Error ? error.message : 'PAT balances unavailable.';
    render();
  });
}

function renderAssets() {
  loadPatBalancesForSelectedAddress();
  const nativeTokens = state.scan.tokens?.tokens || [];
  const patTokens = state.nodeData.patTokens?.tokens || [];
  const network = currentNetwork();
  const nativeCards = nativeTokens.map((token) => `<article class="entity-card asset-card asset-card--native"><div class="entity-card-head"><span class="asset-symbol">${escapeHtml(String(token.symbol || 'B').slice(0, 4))}</span><div class="entity-card-title"><strong>${escapeHtml(token.name || token.symbol || 'Native asset')}</strong><small>${escapeHtml(token.type || 'native')} · ${escapeHtml(token.network || network?.name || 'Network not supplied')}</small></div>${sourceBadge('BLEEPScan', 'scan')}</div><div class="entity-metrics"><div><span>Symbol · decimals</span><strong>${escapeHtml(token.symbol || 'BLEEP')} · ${escapeHtml(String(token.decimals ?? 'Unavailable'))}</strong></div><div><span>Circulating supply</span><strong>${token.circulating_supply === null || token.circulating_supply === undefined ? 'Unavailable' : `${escapeHtml(formatAmount(token.circulating_supply, token.decimals ?? 8))} ${escapeHtml(token.symbol || 'BLEEP')}`}</strong></div><div><span>Maximum supply</span><strong>${token.max_supply === null || token.max_supply === undefined ? 'Unavailable' : `${escapeHtml(formatAmount(token.max_supply, token.decimals ?? 8))} ${escapeHtml(token.symbol || 'BLEEP')}`}</strong></div><div><span>Classification</span><strong>Native token metadata</strong></div></div><div class="address-card-actions"><button class="button button-quiet" type="button" data-action="open-token" data-symbol="${escapeHtml(token.symbol || 'BLEEP')}" data-token-type="native">View source detail</button></div></article>`).join('');
  const patCards = patTokens.map((token) => {
    const record = state.patBalances[token.symbol];
    const balanceAvailable = record?.address === state.selectedAddress && record.value;
    const balanceLabel = balanceAvailable
      ? `${formatAmount(record.value.balance, token.decimals ?? 0)} ${token.symbol}`
      : state.patBalanceLoading && state.selectedAddress?.startsWith('BLEEP1') ? 'Loading…'
        : state.selectedAddress?.startsWith('BLEEP2') ? 'Not supported for BLEEP2'
          : record?.error || 'Unavailable';
    return `<article class="entity-card asset-card"><div class="entity-card-head"><span class="asset-symbol asset-symbol--node">${escapeHtml(String(token.symbol || 'PAT').slice(0, 4))}</span><div class="entity-card-title"><strong>${escapeHtml(token.name || token.symbol)}</strong><small>PAT registry · node snapshot</small></div>${sourceBadge('BLEEP-v1 node', 'node')}</div><div class="entity-metrics"><div><span>Symbol · decimals</span><strong>${escapeHtml(token.symbol)} · ${escapeHtml(String(token.decimals ?? 'Unavailable'))}</strong></div><div><span>Current supply</span><strong>${token.current_supply === null || token.current_supply === undefined ? 'Unavailable' : escapeHtml(formatAmount(token.current_supply, token.decimals ?? 0))}</strong></div><div><span>Supply cap</span><strong>${token.supply_cap === null || token.supply_cap === undefined ? 'Unavailable' : escapeHtml(formatAmount(token.supply_cap, token.decimals ?? 0))}</strong></div><div><span>State</span><strong>${token.frozen === true ? 'Frozen · reported' : token.frozen === false ? 'Not frozen · reported' : 'Unavailable'}</strong></div><div><span>Selected watch-address balance</span><strong>${escapeHtml(balanceLabel)}</strong></div></div><div class="address-card-actions"><button class="button button-quiet" type="button" data-action="open-token" data-symbol="${escapeHtml(token.symbol)}" data-token-type="pat">View source detail</button></div></article>`;
  }).join('');
  const hasPatEndpoint = Boolean(state.nodeData.patTokens);
  const supply = state.nodeData.supply;
  const feeValue = state.nodeData.fee?.current_base_fee ?? supply?.current_base_fee;
  const baseFee = feeValue === null || feeValue === undefined ? null : {
    current_base_fee: feeValue,
    last_epoch: state.nodeData.fee?.last_epoch ?? supply?.last_epoch,
  };
  const epoch = state.nodeData.epoch;
  const nativeCirculation = supply?.circulating_supply ?? nativeTokens[0]?.circulating_supply ?? null;
  return `${pageIntro({ eyebrow: 'TOKEN REGISTRY & ECONOMICS', title: 'Assets & supply.', subtitle: 'BLEEPScan publishes native token metadata and supply snapshots; BLEEP-v1 exposes current economics and a read-only PAT registry route. No asset actions are enabled.', actions: '<button class="button button-quiet" type="button" data-action="refresh"><span data-icon="refresh" aria-hidden="true"></span> Refresh</button>' })}
    <section class="network-stat-grid">${iconStat('database', 'Native circulating supply', nativeCirculation === null || nativeCirculation === undefined ? 'Unavailable' : `${formatAmount(nativeCirculation)} BLEEP`, supply ? 'BLEEP-v1 economics runtime' : state.scan.tokens ? 'BLEEPScan token response' : 'No supply response')}${iconStat('wallet', 'Total minted', supply ? `${formatAmount(supply.total_minted)} BLEEP` : 'Unavailable', 'Node economics response')}${iconStat('activity', 'Total burned', supply ? `${formatAmount(supply.total_burned)} BLEEP` : 'Unavailable', 'Node economics response')}${iconStat('receipt', 'Current base fee', baseFee ? `${formatAmount(baseFee.current_base_fee)} BLEEP` : 'Unavailable', baseFee ? `Epoch ${formatInteger(baseFee.last_epoch)}` : 'Node fee route unavailable')}</section>
    ${epoch ? `<section class="data-panel u-mt-14">${panelHeader(`Epoch ${formatInteger(epoch.epoch)} economics`, 'BLEEP-v1 runtime response · integer base units', sourceBadge('BLEEP-v1 node', 'node'))}<div class="data-panel-body"><ul class="settings-list settings-list--source"><li><span>New base fee</span><strong>${escapeHtml(formatAmount(epoch.new_base_fee))} BLEEP</strong></li><li><span>Total emitted</span><strong>${escapeHtml(formatAmount(epoch.total_emitted))} BLEEP</strong></li><li><span>Total burned</span><strong>${escapeHtml(formatAmount(epoch.total_burned))} BLEEP</strong></li><li><span>Circulating supply</span><strong>${escapeHtml(formatAmount(epoch.circulating_supply))} BLEEP</strong></li><li><span>Reward records · supply state hash</span><strong>${escapeHtml(formatInteger(epoch.reward_count))} · <code>${escapeHtml(epoch.supply_state_hash ? shorten(epoch.supply_state_hash, 10, 8) : 'Unavailable')}</code></strong></li><li><span>BLEEP / USD observation</span><strong>${escapeHtml(epoch.bleep_usd_price ?? 'Unavailable')}</strong></li></ul></div></section>` : ''}
    ${state.selectedAddress?.startsWith('BLEEP2') && patTokens.length ? `<div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>The current BLEEP-v1 PAT balance route decodes BLEEP1 addresses only; balances were not requested for this BLEEP2 address. Token registry and supply details remain available.</span></div>` : state.patBalanceError ? `<div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>${escapeHtml(state.patBalanceError)} Token metadata remains available; balances are not inferred.</span></div>` : ''}
    <div class="explorer-grid explorer-grid--equal u-mt-14"><section class="data-panel">${panelHeader('Native asset', 'BLEEP token configuration and explorer supply snapshot', sourceBadge(state.scan.tokens ? 'BLEEPScan' : 'Unavailable', state.scan.tokens ? 'scan' : 'error'))}<div class="data-panel-body">${nativeCards || `<div class="data-empty"><div><strong>Native token details unavailable</strong><p>${escapeHtml(state.scan.errors.tokens || 'No BLEEPScan token response. The node economics endpoint does not return complete native token metadata.')}</p></div></div>`}</div></section>
    <section class="data-panel">${panelHeader('Programmable asset tokens', 'Read-only PATRegistry snapshot from BLEEP-v1', sourceBadge(hasPatEndpoint ? 'BLEEP-v1 node' : 'Not configured', hasPatEndpoint ? 'node' : 'error'))}<div class="data-panel-body">${patCards || `<div class="data-empty"><div><strong>${hasPatEndpoint ? 'No PAT entries returned' : 'PAT registry not available'}</strong><p>${escapeHtml(state.nodeData.errors.patTokens || 'BLEEP-v1 may return HTTP 503 when PATRegistry is not mounted. An unavailable registry is not an empty or zero-supply token list.')}</p></div></div>`}</div></section></div>
    <div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>BLEEP-v1 microBLEEP economics use eight decimal places. PAT response values use each token's own decimals. All displayed values are exact integer-unit formatting; prices, holders and historical transfer counts are not supplied here.</span></div>`;
}

function interchainStatusClass(status) {
  const value = String(status || '').toLowerCase();
  if (value === 'completed') return 'pill--ok';
  if (value === 'failed' || value === 'expired') return 'pill--bad';
  if (value === 'verified' || value === 'relayed' || value === 'confirmed') return 'pill--blue';
  return 'pill--warn';
}

function renderInterchain() {
  const scanMessages = state.scan.interchain?.messages || [];
  const nodeIntents = state.nodeData.pendingIntents?.intents || [];
  const scanAvailable = Boolean(state.scan.interchain);
  const nodeAvailable = Boolean(state.nodeData.pendingIntents);
  const scanRows = scanMessages.map((row) => ({ ...row, _source: 'BLEEPScan', _kind: 'indexed' }));
  const scanIds = new Set(scanRows.map((row) => String(row.intent_id || '').replace(/^0x/i, '').toLowerCase()));
  const nodeRows = nodeIntents
    .filter((row) => !scanIds.has(String(row.intent_id || '').replace(/^0x/i, '').toLowerCase()))
    .map((row) => ({ ...row, _source: 'BLEEP-v1 node', _kind: 'pending' }));
  const rows = [...scanRows, ...nodeRows];
  const source = [scanAvailable ? 'BLEEPScan lifecycle index' : '', nodeAvailable ? 'BLEEP-v1 pending pool' : ''].filter(Boolean).join(' + ');
  const filtered = rows.filter((row) => {
    if (state.interchainFilter === 'all') return true;
    const status = String(row.status || (row._kind === 'pending' ? 'pending' : 'unknown')).toLowerCase();
    return status === state.interchainFilter;
  });
  const rowHtml = filtered.map((row) => {
    const id = row.intent_id;
    const rawStatus = row.status || (row._kind === 'pending' ? 'pending' : 'unknown');
    const status = row.status || (row._kind === 'pending' ? 'Pending at node' : 'Status not supplied');
    const sourceNetwork = row.source_network || row.source_chain || 'Source not supplied';
    const destNetwork = row.dest_network || row.dest_chain || 'Destination not supplied';
    const rawAmount = row.amount ?? row.source_amount;
    const amount = rawAmount === null || rawAmount === undefined ? 'Unavailable' : `${formatAmount(rawAmount)} BLEEP`;
    const time = row.updated_at ?? row.created_at;
    const timeText = time !== null && time !== undefined ? formatRelativeTime(time) : 'Observation time unavailable';
    return `<button class="interchain-row" type="button" data-action="open-interchain" data-id="${escapeHtml(String(id || '').replace(/^0x/i, ''))}"><span class="interchain-id"><strong title="${escapeHtml(id || '')}">${escapeHtml(shorten(String(id || ''), 10, 8))}</strong><small>${escapeHtml(row._source)} · ${escapeHtml(timeText)}</small></span><span class="interchain-route"><span>${escapeHtml(sourceNetwork)}</span><span data-icon="arrow" aria-hidden="true"></span><span>${escapeHtml(destNetwork)}</span></span><span class="interchain-amount">${escapeHtml(amount)}</span><span class="pill ${interchainStatusClass(rawStatus)}">${escapeHtml(status)}</span></button>`;
  }).join('');
  const note = scanAvailable
    ? 'BLEEPScan correlates indexed source lifecycle and destination-side events. `completed` is source-reported under its documented receipt rules; the node pending pool is shown separately and does not prove destination completion.'
    : 'The BLEEP-v1 endpoint exposes pending-pool intents only. It does not establish destination observation, bridge completion or a final lifecycle state.';
  const error = firstError(state.scan.errors.interchain, state.nodeData.errors.pendingIntents);
  return `${pageIntro({ eyebrow: 'BLEEP CONNECT · READ ONLY', title: 'Interchain, stage by stage.', subtitle: 'Observe lifecycle records without initiating a bridge action. Source progress, destination evidence and unknown states remain distinct.', actions: '<button class="button button-quiet" type="button" data-action="refresh"><span data-icon="refresh" aria-hidden="true"></span> Refresh</button>' })}
    <section class="page-toolbar"><div class="filter-group" role="group" aria-label="Filter interchain messages"><button class="filter-button" type="button" data-action="set-interchain-filter" data-filter="all" aria-pressed="${state.interchainFilter === 'all'}">All</button><button class="filter-button" type="button" data-action="set-interchain-filter" data-filter="pending" aria-pressed="${state.interchainFilter === 'pending'}">Pending</button><button class="filter-button" type="button" data-action="set-interchain-filter" data-filter="completed" aria-pressed="${state.interchainFilter === 'completed'}">Completed</button><button class="filter-button" type="button" data-action="set-interchain-filter" data-filter="failed" aria-pressed="${state.interchainFilter === 'failed'}">Failed</button></div><span class="activity-count">${rows.length ? `${filtered.length} records · ${source}` : source ? `0 records returned · ${source}` : 'No interchain records'}</span></section>
    <section class="data-panel">${panelHeader('Cross-network messages', 'BLEEPScan lifecycle correlation and BLEEP-v1 pending intents remain separate source reports', sourceBadge(source || 'Unavailable', scanAvailable ? 'scan' : nodeAvailable ? 'node' : 'error'))}<div class="data-panel-body">${rowHtml || `<div class="data-empty"><div><strong>${state.mode === 'connecting' ? 'Loading interchain records' : state.mode === 'demo' ? 'No interchain fixture loaded' : error ? 'Interchain data unavailable' : 'No matching records returned'}</strong><p>${escapeHtml(error || 'An empty response is not proof of no prior cross-chain activity. BLEEPScan lifecycle history and node pending-pool records are queried independently.')}</p></div></div>`}${scanAvailable && state.pagination.interchain.canMore ? `<div class="load-more-row"><button class="button button-quiet" type="button" data-action="load-more" data-list="interchain"${state.pagination.interchain.loading ? ' disabled' : ''}>${state.pagination.interchain.loading ? '<span class="spinner" aria-hidden="true"></span> Loading…' : 'Load more BLEEPScan records'}</button></div>` : ''}</div></section>
    <div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>${note}</span></div>`;
}

function renderContracts() {
  const payload = state.scan.contracts;
  const contracts = payload?.contracts || [];
  const observed = payload?.observed || [];
  const cards = contracts.map((contract, index) => `<article class="entity-card asset-card"><div class="entity-card-head"><span class="asset-symbol asset-symbol--node"><span data-icon="database" aria-hidden="true"></span></span><div class="entity-card-title"><strong>${escapeHtml(contract.name || 'Observed contract')}</strong><small>${escapeHtml(contract.network || 'Network not supplied')} · chain ${escapeHtml(contract.chain_id ?? 'unavailable')}</small></div>${sourceBadge(contract.source || 'BLEEPScan', 'scan')}</div><div class="entity-metrics"><div><span>Purpose</span><strong>${escapeHtml(contract.purpose || 'Unavailable')}</strong></div><div><span>Contract address</span><strong><code title="${escapeHtml(contract.address || '')}">${escapeHtml(contract.address ? shorten(contract.address, 12, 10) : 'Not configured or observed')}</code></strong></div><div><span>Event signatures</span><strong>${formatInteger(contract.events?.length || 0)}</strong></div><div><span>Observed events</span><strong>${observed.find((item) => item.address === contract.address) ? formatInteger(observed.find((item) => item.address === contract.address).event_count) : 'Unavailable'}</strong></div></div><div class="address-card-actions"><button class="button button-quiet" type="button" data-action="open-contract" data-index="${index}">View contract detail</button></div></article>`).join('');
  const observedHeights = observed.map((item) => Number(item.last_block)).filter(Number.isFinite);
  const latestObservedHeight = observedHeights.length ? Math.max(...observedHeights) : null;
  const observedRows = observed.map((item) => `<tr><td><code title="${escapeHtml(item.address || '')}">${escapeHtml(item.address ? shorten(item.address, 12, 10) : 'Unavailable')}</code></td><td>${escapeHtml(formatInteger(item.event_count))}</td><td>${item.last_block === null || item.last_block === undefined ? 'Unavailable' : `#${escapeHtml(formatInteger(item.last_block))}`}</td></tr>`).join('');
  return `${pageIntro({ eyebrow: 'BLEEP CONNECT CONTRACT DIRECTORY', title: 'Contracts & event sources.', subtitle: 'BLEEPScan reports configured or observed contract metadata and indexed event counts. An address marked observed is not independently verified as a deployment.', actions: '<button class="button button-quiet" type="button" data-action="refresh"><span data-icon="refresh" aria-hidden="true"></span> Refresh</button>' })}
    <section class="network-stat-grid">${iconStat('database', 'Configured contract records', payload ? formatInteger(contracts.length) : 'Unavailable', 'BLEEPScan API response')}${iconStat('activity', 'Observed event sources', payload ? formatInteger(observed.length) : 'Unavailable', 'Indexed contract event groups')}${iconStat('block', 'Last observed block', latestObservedHeight === null ? 'Unavailable' : `#${formatInteger(latestObservedHeight)}`, 'Maximum supplied event block')}${iconStat('globe', 'Destination network mode', state.scan.network?.upstream?.sepolia || 'Unavailable', state.scan.network?.upstream?.sepolia_chain_id ? `Chain ${state.scan.network.upstream.sepolia_chain_id}` : 'Chain identity not supplied')}</section>
    ${cards ? `<section class="asset-grid u-mt-14">${cards}</section>` : `<section class="data-panel u-mt-14"><div class="data-empty"><div><strong>${state.mode === 'demo' ? 'Contracts are not included in local fixtures' : 'Contract data unavailable'}</strong><p>${escapeHtml(state.scan.errors.contracts || (isExplorerConfigured() ? 'BLEEPScan returned no contract records.' : 'Connect BLEEPScan to load its contract directory.'))}</p></div></div></section>`}
    <section class="data-panel u-mt-14">${panelHeader('Observed contract event sources', 'Addresses grouped from BLEEPScan indexed event data', sourceBadge(payload ? 'BLEEPScan' : 'Unavailable', payload ? 'scan' : 'error'))}<div class="data-panel-body">${observedRows ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Contract address</th><th>Indexed events</th><th>Last indexed block</th></tr></thead><tbody>${observedRows}</tbody></table></div>` : `<div class="data-empty"><div><strong>No observed contract groups</strong><p>${escapeHtml(payload?.note || 'No event-source records were returned. This is not proof that no contracts are deployed.')}</p></div></div>`}</div></section>
    <div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>${escapeHtml(payload?.note || 'BLEEPScan contract data is a configuration/indexer report. This read-only wallet does not call contracts or initiate cross-chain actions.')}</span></div>`;
}

function renderNetwork() {
  const node = state.nodeData.health;
  const scan = state.scan.health;
  const nodeTipAge = node?.tip_age_secs;
  const nodeStatus = node?.status;
  const indexers = scan?.indexers || state.scan.network?.indexers || [];
  const indexerRows = indexers.map((indexer) => {
    const error = indexer.last_error;
    const success = indexer.last_success_at;
    return `<tr><td><strong>${escapeHtml(indexer.name || 'Indexer')}</strong></td><td>${success === null || success === undefined ? 'Not supplied' : escapeHtml(formatDateTime(success))}</td><td>${escapeHtml(indexer.consecutive_failures === undefined ? 'Unavailable' : formatInteger(indexer.consecutive_failures))}</td><td>${error ? `<span class="pill pill--bad">Error reported</span>` : `<span class="pill pill--ok">No error reported</span>`}</td><td title="${escapeHtml(error || '')}">${error ? escapeHtml(shorten(error, 18, 12)) : '—'}</td></tr>`;
  }).join('');
  const healthOverview = `<section class="network-stat-grid">${iconStat('server', 'Node status', nodeStatus ? `${nodeStatus} · reported` : 'Unavailable', node?.version ? `Version ${node.version}` : 'Node health response not loaded')}${iconStat('block', 'Node height', node?.height === null || node?.height === undefined ? 'Unavailable' : `#${formatInteger(node.height)}`, node?.chain_id ? `Chain ${node.chain_id}` : 'Chain ID unavailable')}${iconStat('globe', 'Healthy peers', node?.peer_count_live === null || node?.peer_count_live === undefined ? node?.peers === null || node?.peers === undefined ? 'Unavailable' : formatInteger(node.peers) : formatInteger(node.peer_count_live), node?.peer_count_live === undefined ? 'Peer count from health route' : 'Live healthy peers · node report')}${iconStat('clock', 'Tip age', nodeTipAge === null || nodeTipAge === undefined ? 'Unavailable' : `${formatInteger(nodeTipAge)}s`, 'Node-reported block age')}</section>`;
  return `${pageIntro({ eyebrow: 'SOURCE HEALTH & FRESHNESS', title: 'Network health, clearly labeled.', subtitle: 'BLEEP-v1 node health and BLEEPScan indexer health are separate reports. Unavailable fields are not treated as zero or as evidence of failure.', actions: '<button class="button button-quiet" type="button" data-action="refresh"><span data-icon="refresh" aria-hidden="true"></span> Refresh all</button>' })}
    ${healthOverview}
    <section class="explorer-grid explorer-grid--equal u-mt-14"><article class="data-panel">${panelHeader('BLEEP-v1 node', node ? `Source response · ${formatDateTime(Date.now())}` : 'No node health response', sourceBadge(node ? 'Node RPC' : 'Unavailable', node ? 'node' : 'error'))}<div class="data-panel-body">${node ? `<ul class="settings-list settings-list--source"><li><span>Status</span><strong>${escapeHtml(node.status)} · node-reported</strong></li><li><span>Chain identity</span><strong>${escapeHtml(node.chain_id || 'Unavailable')}</strong></li><li><span>Tip hash</span><strong><code>${escapeHtml(node.tip_hash ? shorten(node.tip_hash, 12, 10) : 'Unavailable')}</code></strong></li><li><span>Peer count · pending pool</span><strong>${node.peer_count_live === null || node.peer_count_live === undefined ? 'Unavailable' : formatInteger(node.peer_count_live)} · ${node.pool_pending_count === null || node.pool_pending_count === undefined ? 'Unavailable' : formatInteger(node.pool_pending_count)}</strong></li><li><span>Chain lag · stalled seconds</span><strong>${node.chain_lag_blocks === null || node.chain_lag_blocks === undefined ? 'Unavailable' : formatInteger(node.chain_lag_blocks)} · ${node.chain_stalled_seconds === null || node.chain_stalled_seconds === undefined ? 'Unavailable' : formatInteger(node.chain_stalled_seconds)}</strong></li><li><span>Consensus view · verify queue</span><strong>${node.consensus_view === null || node.consensus_view === undefined ? 'Unavailable' : formatInteger(node.consensus_view)} · ${node.verify_queue_depth === null || node.verify_queue_depth === undefined ? 'Unavailable' : formatInteger(node.verify_queue_depth)}</strong></li><li><span>Uptime · reported version</span><strong>${node.uptime_secs === null || node.uptime_secs === undefined ? 'Unavailable' : `${formatInteger(node.uptime_secs)}s`} · ${escapeHtml(node.version || 'Unavailable')}</strong></li></ul>${node.degraded_reason || node.last_error ? `<div class="passport-caution passport-caution--source"><span data-icon="warning" aria-hidden="true"></span><span>${escapeHtml(node.degraded_reason || node.last_error)}</span></div>` : ''}` : `<div class="data-empty"><div><strong>Node health unavailable</strong><p>${escapeHtml(state.nodeData.errors.health || (isNodeConfigured() ? 'The configured node did not return health data.' : 'Configure BLEEP_NODE_RPC_ORIGIN in Settings or on the host.'))}</p></div></div>`}</div></article>
    <article class="data-panel">${panelHeader('BLEEPScan indexers', scan ? `Database ${scan.db || 'not supplied'} · height ${formatInteger(scan.latest_indexed_height)}` : 'No explorer health response', sourceBadge(scan ? 'Explorer API' : 'Unavailable', scan ? 'scan' : 'error'))}<div class="data-panel-body">${indexerRows ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Indexer</th><th>Last success</th><th>Failures</th><th>Status</th><th>Last error</th></tr></thead><tbody>${indexerRows}</tbody></table></div>` : `<div class="data-empty"><div><strong>Indexer health unavailable</strong><p>${escapeHtml(state.scan.errors.health || (isExplorerConfigured() ? 'BLEEPScan did not return indexer states.' : 'Configure a BLEEPScan API endpoint in Settings or on the host.'))}</p></div></div>`}<ul class="settings-list settings-list--source"><li><span>BLEEP upstream mode</span><strong>${escapeHtml(state.scan.network?.upstream?.bleep || 'Unavailable')}</strong></li><li><span>Sepolia mode · chain ID</span><strong>${escapeHtml(state.scan.network?.upstream?.sepolia || 'Unavailable')} · ${state.scan.network?.upstream?.sepolia_chain_id ?? 'Unavailable'}</strong></li><li><span>Indexer height</span><strong>${state.scan.network?.latest_indexed_height === null || state.scan.network?.latest_indexed_height === undefined ? 'Unavailable' : formatInteger(state.scan.network.latest_indexed_height)}</strong></li><li><span>Explorer API status</span><strong>${scan?.status ? escapeHtml(scan.status) : 'Unavailable'}</strong></li></ul></div></article></section>
    <div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>Health and freshness are reports from the endpoints, not independent availability checks by the wallet. A recent API response does not prove an index is current or the network is live.</span></div>`;
}

function renderSearch() {
  const result = state.searchResult;
  const typeLabels = { block: 'Block', transaction: 'Transaction', address: 'Address', interchain: 'Interchain record', sepolia_tx: 'Destination-chain transaction', hash: 'Hash', unknown: 'Unknown item' };
  const found = result?.found;
  const action = result?.type === 'block' ? 'open-search-result'
    : result?.type === 'transaction' ? 'open-search-result'
      : result?.type === 'interchain' ? 'open-search-result'
        : result?.type === 'address' && isValidBleepAddress(state.searchQuery) ? 'watch-search-address'
          : '';
  return `${pageIntro({ eyebrow: 'GLOBAL LOOKUP', title: 'Search network data.', subtitle: 'Search a block height, transaction hash, interchain ID or public address. BLEEPScan performs indexed classification; node-only search checks exact block/transaction/address endpoints.', actions: '' })}
    <section class="data-panel">${panelHeader('Search result', state.searchQuery ? `Query · ${state.searchQuery}` : 'Use the search box above', result?.source ? sourceBadge(result.source, result.source.includes('node') ? 'node' : 'scan') : '')}<div class="data-panel-body">${state.searchLoading ? '<div class="loading-state"><span class="spinner" aria-hidden="true"></span>Searching read-only sources…</div>' : state.searchError ? `<div class="data-empty"><div><strong>Search unavailable</strong><p>${escapeHtml(state.searchError)}</p></div></div>` : result ? `<div class="search-result"><span class="search-result-icon" data-icon="${result.type === 'block' ? 'block' : result.type === 'address' ? 'address' : result.type === 'interchain' ? 'arrow' : 'hash'}" aria-hidden="true"></span><div class="search-result-copy"><strong>${found ? `${escapeHtml(typeLabels[result.type] || 'Record')} found` : `${escapeHtml(typeLabels[result.type] || 'Record')} not found in this source`}</strong><p>${escapeHtml(result.message || (found ? `The source classified this value as a ${typeLabels[result.type]?.toLowerCase() || 'record'}. Open the record to inspect the returned fields.` : 'No matching record was returned. This search result does not establish that the item never existed.'))}</p><code title="${escapeHtml(state.searchQuery)}">${escapeHtml(state.searchQuery)}</code></div>${action && found ? `<button class="button button-primary" type="button" data-action="${action}">Open result</button>` : ''}</div>${result.target ? `<div class="list-note"><span data-icon="info" aria-hidden="true"></span><span>BLEEPScan target: <code>${escapeHtml(result.target)}</code>. The app keeps navigation within the read-only surfaces.</span></div>` : ''}` : `<div class="data-empty"><div><strong>Search by height, hash or public address</strong><p>No query has been submitted. Search does not require a key or wallet login.</p></div></div>`}</div></section>`;
}

function renderSettings() {
  const scanDirect = Boolean(state.explorerUrl);
  const scanProxy = !scanDirect && state.runtime.proxyConfigured;
  const nodeDirect = Boolean(state.nodeUrl && state.nodeUrl !== location.origin);
  const nodeProxy = !nodeDirect && state.runtime.nodeProxyConfigured;
  const connectionStatus = state.mode === 'connected' ? 'At least one configured read endpoint responded'
    : state.mode === 'connecting' ? 'Checking configured endpoints…'
      : state.mode === 'error' ? `Unavailable · ${state.lastError || 'request failed'}`
        : 'Local preview · no endpoint queried';
  const connectionClass = state.mode === 'connected' ? 'connection-state--good' : state.mode === 'error' ? 'connection-state--bad' : '';
  const scanEndpoint = scanDirect ? state.explorerUrl : scanProxy ? (state.runtime.explorerSiteUrl || 'Configured on app host · same-origin GET proxy') : 'Not configured';
  const nodeEndpoint = nodeDirect ? state.nodeUrl : nodeProxy ? 'Configured on app host · same-origin GET proxy' : 'Not configured';
  const scanInputLabel = scanProxy && !scanDirect ? 'Optional direct BLEEPScan site URL' : 'BLEEPScan site URL';
  const nodeInputLabel = nodeProxy && !nodeDirect ? 'Optional direct BLEEP node RPC origin' : 'BLEEP node RPC origin';
  return `${pageIntro({ eyebrow: 'SOURCES, PRIVACY & SCOPE', title: 'Settings & data sources.', subtitle: 'Connect the two repository-backed read APIs independently. This Phase 1 app intentionally has no keys, signing or transaction submission.' })}
    <div class="connection-state ${connectionClass}" role="status"><span class="status-dot ${state.mode === 'connected' ? 'status-dot--live' : state.mode === 'error' ? 'status-dot--error' : state.mode === 'connecting' ? 'status-dot--loading' : 'status-dot--demo'}"></span><span>${escapeHtml(connectionStatus)}</span></div>
    <div class="settings-layout u-mt-12"><div class="settings-stack">
      <section class="settings-card"><div class="settings-card-head"><span class="settings-card-icon" data-icon="globe" aria-hidden="true"></span><div class="settings-card-copy"><h2>BLEEPScan · indexer and explorer API</h2><p>Network statistics, blocks, indexed transactions, accounts, validators, native token supply, interchain lifecycle, contracts, health and search.</p></div></div><div class="settings-body"><form id="explorer-form" class="settings-form"><div class="field-block"><label class="field-label" for="explorer-url">${escapeHtml(scanInputLabel)}</label><input id="explorer-url" name="explorer-url" type="url" autocomplete="url" spellcheck="false" placeholder="https://scan.example" value="${escapeHtml(state.explorerUrl || state.explorerDraft)}" aria-describedby="explorer-url-help"${scanProxy && !scanDirect ? '' : ' required'} /><p id="explorer-url-help" class="field-help">${scanProxy && !scanDirect ? 'The app-host proxy is active. Enter an HTTPS explorer site URL only to use a direct browser override.' : 'Enter an HTTPS site root or /api URL. Direct lookups disclose public query values and network metadata to the explorer; no credentials are sent.'}</p></div><button class="button button-primary" type="submit">${scanDirect ? 'Update source' : scanProxy ? 'Connect direct URL' : 'Connect BLEEPScan'} <span data-icon="arrow-right" aria-hidden="true"></span></button></form><div class="connection-state"><span class="status-dot ${state.scan.network ? (state.scan.network.upstream?.bleep === 'live' ? 'status-dot--live' : 'status-dot--demo') : state.scan.errors.network ? 'status-dot--error' : state.mode === 'connecting' ? 'status-dot--loading' : 'status-dot--demo'}"></span><span>${state.scan.network ? `Network response · ${state.scan.network.upstream?.bleep || 'mode unknown'}` : state.scan.errors.network ? `Unavailable · ${escapeHtml(state.scan.errors.network)}` : scanProxy ? 'Proxy configured · waiting for a successful response' : 'Not connected'}</span></div><ul class="settings-list"><li><span>Active endpoint</span><strong>${escapeHtml(scanEndpoint)}</strong></li><li><span>Upstream mode</span><strong>${escapeHtml(state.scan.network?.upstream?.bleep || 'Unavailable')}</strong></li><li><span>Chain identity</span><strong>${escapeHtml(state.scan.network?.chain_id || 'Unavailable')}</strong></li><li><span>Indexer records</span><strong>${state.scan.network?.indexers?.length ?? 'Unavailable'}</strong></li></ul><div class="settings-divider"></div><div class="info-box"><span data-icon="info" aria-hidden="true"></span><span>The wallet uses BLEEPScan's documented GET endpoints only. Its account API currently supports BLEEP1 addresses; BLEEP2 account queries require the configured node RPC. Indexing is not independent verification.</span></div><div class="modal-actions">${scanDirect ? `<button class="button button-quiet" type="button" data-action="${scanProxy ? 'use-scan-proxy' : 'disconnect-explorer'}">${scanProxy ? 'Use app default' : 'Disconnect BLEEPScan'}</button>` : ''}<button class="button button-quiet" type="button" data-action="refresh"><span data-icon="refresh" aria-hidden="true"></span> Refresh all</button></div></div></section>
      <section class="settings-card"><div class="settings-card-head"><span class="settings-card-icon" data-icon="server" aria-hidden="true"></span><div class="settings-card-copy"><h2>BLEEP-v1 · node REST reads</h2><p>Node health and telemetry, block and transaction explorer, account state, validator registry, economics, PAT list and BLEEP Connect pending/status reads.</p></div></div><div class="settings-body"><form id="node-form" class="settings-form"><div class="field-block"><label class="field-label" for="node-url">${escapeHtml(nodeInputLabel)}</label><input id="node-url" name="node-url" type="url" autocomplete="url" spellcheck="false" placeholder="https://rpc.example" value="${escapeHtml(state.nodeUrl || state.nodeDraft)}" aria-describedby="node-url-help"${nodeProxy && !nodeDirect ? '' : ' required'} /><p id="node-url-help" class="field-help">${nodeProxy && !nodeDirect ? 'The app-host node proxy is active. Use a direct override only when the node supports browser CORS.' : 'Use the node origin only (no /rpc path). HTTPS is required except loopback development. No auth or write routes are proxied.'}</p></div><button class="button button-primary" type="submit">${nodeDirect ? 'Update node' : nodeProxy ? 'Connect direct URL' : 'Connect BLEEP-v1'} <span data-icon="arrow-right" aria-hidden="true"></span></button></form><div class="connection-state"><span class="status-dot ${state.nodeData.health ? (state.nodeData.health.status === 'ok' ? 'status-dot--live' : 'status-dot--demo') : state.nodeData.errors.health ? 'status-dot--error' : state.mode === 'connecting' ? 'status-dot--loading' : 'status-dot--demo'}"></span><span>${state.nodeData.health ? `Node reports ${escapeHtml(state.nodeData.health.status)} · ${escapeHtml(state.nodeData.health.chain_id)}` : state.nodeData.errors.health ? `Unavailable · ${escapeHtml(state.nodeData.errors.health)}` : nodeProxy ? 'Proxy configured · waiting for a successful response' : 'Not connected'}</span></div><ul class="settings-list"><li><span>Active endpoint</span><strong>${escapeHtml(nodeEndpoint)}</strong></li><li><span>Reported node version</span><strong>${escapeHtml(state.nodeData.health?.version || 'Unavailable')}</strong></li><li><span>Chain ID</span><strong>${escapeHtml(state.nodeData.health?.chain_id || 'Unavailable')}</strong></li><li><span>Read-only routes</span><strong>Health · explorer · state · economics · PAT · Connect</strong></li></ul><div class="settings-divider"></div><div class="info-box"><span data-icon="info" aria-hidden="true"></span><span>The BLEEP-v1 repository exposes REST routes, not JSON-RPC, for BLEEP data. This wallet allowlists GET-only reads. It does not call /rpc/auth/login, /rpc/tx, validator writes, PAT writes or any faucet.</span></div><div class="modal-actions">${nodeDirect ? `<button class="button button-quiet" type="button" data-action="${nodeProxy ? 'use-node-proxy' : 'disconnect-node'}">${nodeProxy ? 'Use app default' : 'Disconnect node'}</button>` : ''}<button class="button button-quiet" type="button" data-action="refresh"><span data-icon="refresh" aria-hidden="true"></span> Refresh all</button></div></div></section>
      <section class="settings-card"><div class="settings-card-head"><span class="settings-card-icon" data-icon="shield" aria-hidden="true"></span><div class="settings-card-copy"><h2>Privacy & local storage</h2><p>Public address lookups disclose the queried address to whichever configured data source receives them.</p></div></div><div class="settings-body"><div class="privacy-list"><div class="privacy-item"><span data-icon="check" aria-hidden="true"></span><span>Only public addresses, hashes and read queries are sent. No recovery phrase, private key, password, wallet login or signed transaction is requested.</span></div><div class="privacy-item"><span data-icon="check" aria-hidden="true"></span><span>Watched addresses, labels and optional direct endpoint overrides stay in this browser's local storage. They are public and not encrypted or synced.</span></div><div class="privacy-item"><span data-icon="check" aria-hidden="true"></span><span>With host proxies, browser calls stay same-origin; the app host sees query paths. Upstream operators may keep their own request logs.</span></div></div></div></section>
      <section class="settings-card danger-zone"><div class="settings-card-head"><span class="settings-card-icon" data-icon="trash" aria-hidden="true"></span><div class="settings-card-copy"><h2>Clear local data</h2><p>Remove watched addresses, endpoint preferences and display settings from this browser.</p></div></div><div class="settings-body"><button class="button button-danger" type="button" data-action="clear-local-data"><span data-icon="trash" aria-hidden="true"></span> Clear local data</button></div></section>
    </div><div class="settings-stack">
      <section class="settings-card"><div class="settings-card-head"><span class="settings-card-icon" data-icon="wallet" aria-hidden="true"></span><div class="settings-card-copy"><h2>Phase 1 scope</h2><p>Public-address monitoring and source-aware exploration only. No account creation or recovery flow is enabled.</p></div></div><div class="settings-body"><ul class="settings-list"><li><span>Mode</span><strong>Watch only</strong></li><li><span>BLEEP1 address</span><strong>20-byte hex suffix</strong></li><li><span>BLEEP2 address</span><strong>20-byte hex suffix · node reads</strong></li><li><span>Balance precision</span><strong>Exact integer base units</strong></li><li><span>Signing & sending</span><strong>Not implemented</strong></li><li><span>PAT write actions</span><strong>Not enabled</strong></li><li><span>Bridge actions</span><strong>Not enabled</strong></li></ul></div></section>
      <section class="settings-card"><div class="settings-card-head"><span class="settings-card-icon" data-icon="database" aria-hidden="true"></span><div class="settings-card-copy"><h2>Evidence policy</h2><p>A source response is not the same as independent verification.</p></div></div><div class="settings-body"><div class="privacy-list"><div class="privacy-item"><span data-icon="check" aria-hidden="true"></span><span>BLEEPScan block and account records are labeled as indexed reports.</span></div><div class="privacy-item"><span data-icon="check" aria-hidden="true"></span><span>BLEEP-v1 REST responses are labeled as node reports, not as a proof of network liveness.</span></div><div class="privacy-item"><span data-icon="check" aria-hidden="true"></span><span>When node and explorer balances differ, both values are disclosed.</span></div><div class="privacy-item"><span data-icon="check" aria-hidden="true"></span><span>A missing receipt or endpoint remains unavailable; it is not turned into zero, success or failure.</span></div></div></div></section>
      <section class="settings-card"><div class="settings-card-head"><span class="settings-card-icon" data-icon="info" aria-hidden="true"></span><div class="settings-card-copy"><h2>Repository integration</h2><p>Read adapters use the current checked-out APIs and keep their different response semantics separate.</p></div></div><div class="settings-body"><ul class="settings-list"><li><span>Explorer API</span><strong>BLEEPScan `/api`</strong></li><li><span>Node API</span><strong>BLEEP-v1 REST `/rpc`</strong></li><li><span>Amounts</span><strong>microBLEEP · 8 decimals</strong></li><li><span>Interchain</span><strong>Observed only · no bridge action</strong></li><li><span>Application</span><strong>Phase 1 · watch-only</strong></li></ul></div></section>
    </div></div>`;
}

function renderNoAccounts() {
  return `${pageIntro({ eyebrow: 'WATCH-ONLY WALLET', title: 'Start with a public address.', subtitle: 'Add a public BLEEP1 or BLEEP2 address to see available source-backed state. No keys or recovery phrase are needed.' })}
    <section class="data-panel"><div class="data-empty"><div><strong>No watched addresses yet</strong><p>Add an address to monitor it locally. It cannot authorize a transaction; BLEEP2 lookup requires a configured BLEEP-v1 node.</p><button class="button button-primary" type="button" data-action="open-watch-dialog"><span data-icon="plus" aria-hidden="true"></span> Watch an address</button></div></div></section>`;
}

function renderEvidenceTimeline(items) {
  const stateLabels = { observed: 'Observed', 'not-observed': 'Not observed', unavailable: 'Unavailable', pending: 'Pending lookup' };
  return items.map((item) => {
    const markerClass = item.state === 'not-observed' ? 'evidence-marker--unknown' : item.state === 'unavailable' ? 'evidence-marker--unavailable' : item.state === 'pending' ? 'evidence-marker--pending' : '';
    const labelClass = item.state === 'not-observed' ? 'evidence-state--unknown' : item.state === 'unavailable' ? 'evidence-state--unavailable' : item.state === 'pending' ? 'evidence-state--pending' : '';
    const icon = item.state === 'observed' ? 'check' : item.state === 'pending' ? 'clock' : item.state === 'unavailable' ? 'info' : 'clock';
    return `<div class="passport-evidence"><span class="evidence-marker ${markerClass}"><span data-icon="${icon}" aria-hidden="true"></span></span><div class="evidence-body"><div class="evidence-head"><strong>${escapeHtml(item.title)}</strong><span class="evidence-state ${labelClass}">${escapeHtml(stateLabels[item.state] || 'Unknown')}</span></div><p>${escapeHtml(item.description)}</p><div class="evidence-meta"><span>Source: <strong>${escapeHtml(item.source)}</strong></span><span>Check: <strong>${escapeHtml(item.verification)}</strong></span><span>Observed: <strong>${escapeHtml(item.observedAt ? formatDateTime(item.observedAt) : 'Not supplied')}</strong></span></div></div></div>`;
  }).join('');
}

function passportSummary(transaction, address) {
  const direction = getDirection(transaction, address);
  const amount = formatAmount(transaction.amount);
  const title = direction === 'in' ? 'Received BLEEP' : direction === 'out' ? 'Sent BLEEP' : direction === 'self' ? 'Self transfer' : 'Transaction record';
  const sign = direction === 'in' ? '+' : direction === 'out' ? '−' : '';
  const block = transaction.block_height !== null && transaction.block_height !== undefined ? String(transaction.block_height) : null;
  const txPage = isValidTransactionHash(transaction.hash) ? explorerPage(`transactions/${transaction.hash}`) : '';
  const blockPage = block && /^\d+$/.test(block) ? explorerPage(`blocks/${block}`) : '';
  const network = currentNetwork();
  const sourceText = state.mode === 'demo' ? 'Local illustrative fixture' : (state.passport?.sourceName || 'Configured read-only source');
  const counterparty = direction === 'in' ? transaction.sender : direction === 'out' ? transaction.receiver : null;
  return `<div class="passport-tx-summary"><div class="passport-direction"><span class="tx-type-icon tx-type-icon--${direction === 'in' || direction === 'out' ? direction : 'unknown'}"><span data-icon="${direction === 'in' ? 'arrow-down-left' : direction === 'out' ? 'arrow-up-right' : 'hash'}" aria-hidden="true"></span></span><span class="passport-direction-copy"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(sourceText)} · watch-only view</small></span><span class="passport-amount">${sign}${escapeHtml(amount)} ${escapeHtml(tokenSymbol())}</span></div>
    <div class="passport-summary-grid"><div class="passport-field"><span class="passport-field-label">Transaction hash</span><span class="passport-field-value"><code title="${escapeHtml(transaction.hash)}">${escapeHtml(shorten(transaction.hash, 11, 9))}</code>${txPage ? ` · <a href="${escapeHtml(txPage)}" target="_blank" rel="noopener noreferrer">Open in BLEEPScan</a>` : ''}</span></div><div class="passport-field"><span class="passport-field-label">Block reference</span><span class="passport-field-value">${block ? `#${escapeHtml(formatInteger(block))}${blockPage ? ` · <a href="${escapeHtml(blockPage)}" target="_blank" rel="noopener noreferrer">View block</a>` : ''}` : 'Not supplied'}</span></div><div class="passport-field"><span class="passport-field-label">Transaction timestamp</span><span class="passport-field-value">${escapeHtml(formatDateTime(transaction.timestamp))}</span></div><div class="passport-field"><span class="passport-field-label">Chain ID</span><span class="passport-field-value">${escapeHtml(transaction.chain_id || network?.chain_id || 'Not supplied')}</span></div><div class="passport-field"><span class="passport-field-label">From</span><span class="passport-field-value"><code title="${escapeHtml(transaction.sender || '')}">${escapeHtml(shorten(transaction.sender || '', 10, 8))}</code></span></div><div class="passport-field"><span class="passport-field-label">To</span><span class="passport-field-value"><code title="${escapeHtml(transaction.receiver || '')}">${escapeHtml(shorten(transaction.receiver || '', 10, 8))}</code></span></div>${counterparty ? `<div class="passport-field"><span class="passport-field-label">Selected address</span><span class="passport-field-value"><code title="${escapeHtml(address)}">${escapeHtml(shorten(address, 10, 8))}</code></span></div>` : ''}</div></div>`;
}

function renderPassportDialog() {
  const passport = state.passport;
  const content = $('#passport-content');
  if (!passport) { content.innerHTML = ''; return; }
  if (!passport.transaction) {
    content.innerHTML = '<div class="passport-content"><div class="loading-state"><span class="spinner" aria-hidden="true"></span>Loading transaction evidence…</div></div>';
    return;
  }
  const evidence = buildPassportEvidence({ transaction: passport.transaction, receipt: passport.receipt, receiptFetchStatus: passport.receiptFetchStatus, nodeStatus: passport.nodeStatus, sourceName: passport.sourceName || 'BLEEPScan' });
  const failureNote = passport.receiptFetchStatus === 'error' ? `<div class="passport-caution"><span data-icon="warning" aria-hidden="true"></span><span>${escapeHtml(passport.error || 'Transaction detail could not be loaded.')}</span></div>` : '';
  const fixtureNote = state.mode === 'demo' ? '<div class="passport-caution"><span data-icon="info" aria-hidden="true"></span><span>This passport uses local demo fixtures. Its sample records are not observations from a live network.</span></div>' : '';
  content.innerHTML = `<div class="passport-content">${passportSummary(passport.transaction, passport.address)}<div class="passport-section-title"><h3>Evidence timeline</h3><span>Reported facts and unknowns</span></div><div class="passport-timeline">${renderEvidenceTimeline(evidence)}</div>${failureNote}${fixtureNote}<div class="passport-sources"><span class="source-chip"><span data-icon="eye" aria-hidden="true"></span> Watch-only · no local signing record</span><span class="source-chip"><span data-icon="shield" aria-hidden="true"></span> No independent verification</span></div></div>`;
  fillIcons(content);
}

function detailField(label, value, code = false) {
  const text = value === null || value === undefined || value === '' ? 'Unavailable' : String(value);
  return `<div>${escapeHtml(label)}</div><div>${code ? `<code>${escapeHtml(text)}</code>` : escapeHtml(text)}</div>`;
}

function renderDetailDialog() {
  const detail = state.detail;
  const content = $('#detail-content');
  if (!detail) { content.innerHTML = ''; return; }
  $('#detail-dialog-title').textContent = detail.title || 'Source detail';
  $('#detail-dialog-kicker').textContent = detail.kicker || 'READ-ONLY SOURCE DETAIL';
  if (detail.loading) {
    content.innerHTML = '<div class="detail-content"><div class="loading-state"><span class="spinner" aria-hidden="true"></span>Loading source detail…</div></div>';
    return;
  }
  if (detail.error || !detail.payload) {
    content.innerHTML = `<div class="detail-content"><div class="data-empty"><div><strong>Detail unavailable</strong><p>${escapeHtml(detail.error || 'No detail response was returned.')}</p></div></div></div>`;
    return;
  }
  const payload = detail.payload;
  const raw = JSON.stringify(payload.raw ?? payload, null, 2);
  let body = '';
  if (detail.type === 'block') {
    const block = payload.block || {};
    const txs = payload.transactions || [];
    const receipts = payload.receipts || [];
    const fields = [
      detailField('Height', block.height ?? block.index), detailField('Hash', block.hash, true),
      detailField('Previous hash', block.previous_hash, true), detailField('Merkle root', block.merkle_root, true),
      detailField('Timestamp', block.timestamp === undefined ? null : formatDateTime(block.timestamp)),
      detailField('Transaction count', block.tx_count ?? txs.length), detailField('Epoch', block.epoch),
      detailField('Proposer', block.proposer, true), detailField('Consensus mode', block.consensus_mode),
      detailField('Protocol version', block.protocol_version), detailField('Shard', block.shard_id),
    ].join('');
    body = `<div class="detail-grid">${fields}</div><div class="detail-section-title"><span>Transactions in block</span><span>${txs.length} returned</span></div>${txs.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Transaction</th><th>From</th><th>To</th><th>Amount</th></tr></thead><tbody>${txs.map((tx) => `<tr><td><button class="table-link" type="button" data-action="open-passport" data-hash="${escapeHtml(tx.hash)}"><code>${escapeHtml(shorten(tx.hash, 8, 6))}</code></button></td><td><code>${escapeHtml(shorten(tx.sender, 7, 5))}</code></td><td><code>${escapeHtml(shorten(tx.receiver, 7, 5))}</code></td><td>${escapeHtml(formatAmount(tx.amount))} ${escapeHtml(tokenSymbol())}</td></tr>`).join('')}</tbody></table></div>` : '<div class="data-empty"><div><strong>No transaction rows returned</strong><p>An empty block transaction list is preserved as a source response.</p></div></div>'}${receipts.length ? `<div class="detail-section-title"><span>Receipt records</span><span>${receipts.length} returned</span></div><pre class="detail-raw">${escapeHtml(JSON.stringify(receipts, null, 2))}</pre>` : ''}`;
  } else if (detail.type === 'validator') {
    const item = payload.item;
    body = `<div class="detail-grid">${[
      detailField('Validator ID', item.id, true), detailField('Stake', `${formatAmount(item.stake)} BLEEP`),
      detailField('Status', item.status), detailField('Can participate', item.can_participate === null || item.can_participate === undefined ? null : String(item.can_participate)),
      detailField('Reputation', item.reputation), detailField('Joined epoch', item.joined_epoch),
      detailField('Total slashed', `${formatAmount(item.total_slashed)} BLEEP`), detailField('Source', detail.source),
    ].join('')}</div>`;
  } else if (detail.type === 'token') {
    const item = payload.item;
    body = `<div class="detail-grid">${[
      detailField('Token name', item.name), detailField('Symbol', item.symbol), detailField('Type', item.type || 'PAT registry'),
      detailField('Decimals', item.decimals), detailField('Owner', item.owner, true),
      detailField('Current supply', item.current_supply === undefined ? item.circulating_supply : formatAmount(item.current_supply, item.decimals ?? 0)),
      detailField('Supply cap', item.supply_cap === undefined ? (item.max_supply === null || item.max_supply === undefined ? null : formatAmount(item.max_supply, item.decimals ?? 8)) : formatAmount(item.supply_cap, item.decimals ?? 0)),
      detailField('Total burned', item.total_burned === null || item.total_burned === undefined ? null : formatAmount(item.total_burned, item.decimals ?? 0)),
      detailField('Burn rate', item.burn_rate_bps === null || item.burn_rate_bps === undefined ? null : formatPercentBasisPoints(item.burn_rate_bps)),
      detailField('Frozen', item.frozen === null || item.frozen === undefined ? null : String(item.frozen)),
      detailField('Source', detail.source),
    ].join('')}</div>`;
  } else if (detail.type === 'interchain') {
    const row = payload.message || payload.intent || payload;
    const events = payload.events || [];
    body = `<div class="detail-grid">${[
      detailField('Intent ID', row.intent_id || detail.id, true), detailField('Status', row.status || payload.status),
      detailField('Source network', row.source_network || row.source_chain), detailField('Destination network', row.dest_network || row.dest_chain),
      detailField('Source status', row.source_status), detailField('Destination status', row.dest_status),
      detailField('Source transaction', row.source_tx_hash, true), detailField('Destination transaction', row.dest_tx_hash, true),
      detailField('Amount', row.amount === null || row.amount === undefined ? (row.source_amount === undefined ? null : `${formatAmount(row.source_amount)} BLEEP`) : `${formatAmount(row.amount)} BLEEP`),
      detailField('Minimum destination amount', row.min_dest_amount === null || row.min_dest_amount === undefined ? null : `${formatAmount(row.min_dest_amount)} BLEEP`),
      detailField('Failure reason', row.failure_reason), detailField('Source', detail.source),
    ].join('')}</div>${events.length ? `<div class="detail-section-title"><span>Indexed contract events</span><span>${events.length} returned</span></div><pre class="detail-raw">${escapeHtml(JSON.stringify(events, null, 2))}</pre>` : ''}<div class="passport-caution"><span data-icon="info" aria-hidden="true"></span><span>A BLEEP Connect source state is not proof of destination completion. Raw source/destination statuses and indexed events are shown without independent verification.</span></div>`;
  } else if (detail.type === 'contract') {
    const item = payload.item || {};
    const observed = payload.observed || null;
    const events = Array.isArray(item.events) ? item.events : [];
    body = `<div class="detail-grid">${[
      detailField('Contract name', item.name), detailField('Purpose', item.purpose),
      detailField('Network', item.network), detailField('Chain ID', item.chain_id),
      detailField('Address', item.address, true), detailField('Address source', item.source),
      detailField('Indexed events', observed?.event_count), detailField('Last observed block', observed?.last_block),
    ].join('')}</div>${events.length ? `<div class="detail-section-title"><span>Reported event signatures</span><span>${events.length} listed</span></div><pre class="detail-raw">${escapeHtml(events.join('\n'))}</pre>` : ''}<div class="passport-caution"><span data-icon="info" aria-hidden="true"></span><span>BLEEPScan reports this contract metadata. No deployment, code hash, ABI or event signature was independently verified by this wallet.</span></div>`;
  }
  content.innerHTML = `<div class="detail-content"><div class="detail-lead"><strong>${escapeHtml(detail.source || 'Source not supplied')}</strong><small>Observed by this app ${escapeHtml(formatDateTime(Date.now()))} · raw record is source-reported</small></div>${body}<details class="detail-raw-details"><summary class="detail-section-title detail-raw-summary">Raw source response</summary><pre class="detail-raw">${escapeHtml(raw)}</pre></details></div>`;
  fillIcons(content);
}

function showToast(message, tone = 'success') {
  const toast = $('#toast');
  toast.className = `toast${tone === 'error' ? ' toast--error' : ''}`;
  const icon = tone === 'error' ? 'warning' : 'check';
  toast.innerHTML = `<span data-icon="${icon}" aria-hidden="true"></span><span>${escapeHtml(message)}</span>`;
  fillIcons(toast);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 3600);
}

function openDialog(id) {
  const dialog = document.getElementById(id);
  if (!dialog) return;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}
function closeDialog(id) {
  const dialog = document.getElementById(id);
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

function openWatchDialog(address = '') {
  const form = $('#watch-form');
  form.reset();
  $('#watch-address').value = address;
  const error = $('#watch-address-error');
  error.textContent = '';
  error.hidden = true;
  $('#watch-address').removeAttribute('aria-invalid');
  openDialog('watch-dialog');
  setTimeout(() => $('#watch-address').focus(), 30);
}

function openReceiveDialog(address = state.selectedAddress) {
  if (!address) return;
  const account = state.accounts.find((item) => item.address === address);
  $('#receive-address').textContent = address;
  $('#receive-network-name').textContent = currentNetwork()?.name || 'BLEEP network not confirmed';
  $('#receive-network-id').textContent = currentNetwork()?.chain_id ? `Chain ${currentNetwork().chain_id}` : 'Network identity unavailable';
  $('#receive-dialog-title').textContent = account?.label ? `${account.label} address` : 'Address details';
  openDialog('receive-dialog');
}

function openConfirm({ action, address = null }) {
  state.pendingConfirmation = { action, address };
  const title = $('#confirm-dialog-title');
  const copy = $('#confirm-dialog-copy');
  const confirmButton = $('[data-action="confirm-remove"]');
  if (action === 'clear') {
    title.textContent = 'Clear local data?';
    copy.textContent = 'This removes watched addresses, direct endpoint overrides and display preferences saved in this browser. It does not affect a blockchain or any provider logs.';
    confirmButton.textContent = 'Clear local data';
  } else {
    const account = state.accounts.find((item) => item.address === address);
    title.textContent = 'Remove watched address?';
    copy.textContent = `${account?.label || 'This address'} will be removed from this browser only. This does not delete anything on-chain or remove the address from either data source.`;
    confirmButton.textContent = 'Remove address';
  }
  openDialog('confirm-dialog');
}

async function copyAddress(address) {
  if (!address) return;
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard API is unavailable.');
    await navigator.clipboard.writeText(address);
    showToast('Public address copied.');
  } catch {
    showToast('Clipboard access is unavailable. Select the full address on screen and copy it manually.', 'error');
  }
}

function selectAddress(address) {
  if (!state.accounts.some((account) => account.address === address)) return;
  state.selectedAddress = address;
  patBalanceVersion += 1;
  state.patBalanceLoading = false;
  state.patBalances = {};
  state.patBalanceAddress = null;
  state.patBalanceError = null;
  state.filter = 'all';
  persistAccounts();
  render();
  if (isAnySourceConfigured()) void refreshData();
}

function addAddressToWatch(address, label = 'Search result') {
  if (!isValidBleepAddress(address)) {
    showToast('This search result is not a supported BLEEP1 or BLEEP2 address.', 'error');
    return;
  }
  const existing = state.accounts.find((account) => account.address.toLowerCase() === address.toLowerCase());
  if (existing) {
    selectAddress(existing.address);
    location.hash = 'overview';
    return;
  }
  state.accounts.push({ address, label: label.slice(0, 32), type: 'watch-only' });
  state.selectedAddress = address;
  persistAccounts();
  location.hash = 'overview';
  render();
  if (isAnySourceConfigured()) void refreshData();
  else showToast('Address saved locally. Connect a node or BLEEPScan to load its state.');
}

function captureMainFocus() {
  const main = $('#main-content');
  const active = document.activeElement;
  if (!main.contains(active)) return null;
  if (active.id) return { id: active.id };
  if (active.dataset?.action) return { action: active.dataset.action, address: active.dataset.address, hash: active.dataset.hash, filter: active.dataset.filter, height: active.dataset.height };
  return null;
}
function restoreMainFocus(descriptor) {
  if (!descriptor) return;
  const main = $('#main-content');
  let target = descriptor.id ? document.getElementById(descriptor.id) : null;
  if (!target && descriptor.action) {
    target = $$('[data-action]', main).find((node) => node.dataset.action === descriptor.action
      && (descriptor.address === undefined || node.dataset.address === descriptor.address)
      && (descriptor.hash === undefined || node.dataset.hash === descriptor.hash)
      && (descriptor.filter === undefined || node.dataset.filter === descriptor.filter)
      && (descriptor.height === undefined || node.dataset.height === descriptor.height)) || null;
  }
  if (target && main.contains(target)) target.focus({ preventScroll: true });
}

function setCurrentView(view) {
  state.view = VIEWS.includes(view) ? view : 'overview';
  for (const link of $$('[data-view]')) {
    if (link.dataset.view === state.view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const main = $('#main-content');
  const renderers = {
    overview: renderOverview,
    activity: renderActivity,
    accounts: renderAccounts,
    blocks: renderBlocks,
    transactions: renderTransactions,
    validators: renderValidators,
    assets: renderAssets,
    interchain: renderInterchain,
    contracts: renderContracts,
    network: renderNetwork,
    search: renderSearch,
    settings: renderSettings,
  };
  main.innerHTML = renderers[state.view]();
  fillIcons(main);
  if (state.view === 'settings') {
    const scanInput = $('#explorer-url');
    if (scanInput && !state.explorerUrl && state.runtime.proxyConfigured) scanInput.value = '';
    const nodeInput = $('#node-url');
    if (nodeInput && !state.nodeUrl && state.runtime.nodeProxyConfigured) nodeInput.value = '';
  }
}

function render() {
  const focused = captureMainFocus();
  setNetworkBadgeText();
  renderNotice();
  const refreshButton = $('[data-action="refresh"]');
  refreshButton.classList.toggle('is-busy', state.isRefreshing);
  refreshButton.disabled = state.isRefreshing;
  refreshButton.setAttribute('aria-label', state.isRefreshing ? 'Refreshing read-only source data' : 'Refresh read-only source data');
  setCurrentView(state.view);
  restoreMainFocus(focused);
}

function mergeResources(previous, results) {
  const next = { errors: {}, stale: {} };
  let successes = 0;
  for (const [key, outcome] of Object.entries(results)) {
    if (outcome && Object.hasOwn(outcome, 'value')) {
      next[key] = outcome.value;
      successes += 1;
    } else {
      const message = outcome?.error || 'The source did not return data.';
      if (previous?.[key] !== undefined) {
        next[key] = previous[key];
        next.stale[key] = true;
      }
      next.errors[key] = message;
    }
  }
  return { value: next, successes };
}

async function loadResources(client, definitions) {
  const entries = Object.entries(definitions);
  const results = await Promise.all(entries.map(async ([key, call]) => {
    try { return [key, { value: await call() }]; }
    catch (error) { return [key, { error: error instanceof Error ? error.message : String(error) }]; }
  }));
  return Object.fromEntries(results);
}

function firstError(...errors) {
  return errors.find((error) => typeof error === 'string' && error.trim()) || null;
}

function buildAccountData(address, scanResult, nodeResult, nodeHealth) {
  const scanPayload = scanResult.account?.value;
  const scanHistory = scanResult.accountTransactions?.value;
  const nodeAccount = nodeResult.address?.value;
  const nodeHistory = nodeResult.accountTransactions?.value;
  const scanAccount = scanPayload?.account || null;
  const mismatch = sourceChainMismatch();
  const useNodeAccount = Boolean(nodeAccount && !mismatch);
  const nodeTransactions = !mismatch && Array.isArray(nodeHistory?.transactions)
    ? nodeHistory.transactions : null;
  const scanTransactions = Array.isArray(scanHistory?.transactions) ? scanHistory.transactions : null;
  let account = useNodeAccount ? {
    address: nodeAccount.address,
    balance: nodeAccount.balance,
    nonce: nodeAccount.nonce,
    tx_count: scanAccount?.tx_count ?? null,
    sent_count: scanAccount?.sent_count ?? null,
    received_count: scanAccount?.received_count ?? null,
    first_seen_height: scanAccount?.first_seen_height ?? null,
    last_seen_height: nodeAccount.block_height ?? scanAccount?.last_seen_height ?? null,
    block_height: nodeAccount.block_height,
    updated_at: Date.now(),
  } : scanAccount;
  const transactionsSource = scanTransactions ? 'BLEEPScan account index'
    : nodeTransactions ? 'BLEEP-v1 node explorer' : null;
  const txList = scanTransactions ?? nodeTransactions ?? [];
  const accountSource = useNodeAccount ? 'BLEEP-v1 node account state'
    : scanAccount ? 'BLEEPScan account API' : null;
  if (!account && (scanResult.account?.error || nodeResult.address?.error)) {
    account = null;
  }
  return {
    account: account || null,
    transactions: txList,
    transactionsSource,
    scanAccount,
    nodeAccount: nodeAccount || null,
    balanceSource: useNodeAccount ? 'BLEEP-v1 node account state' : scanAccount ? 'BLEEPScan account API' : null,
    liveBalance: !useNodeAccount && scanPayload?.live_balance === true,
    upstream: useNodeAccount ? (nodeHealth?.status ? `node status ${nodeHealth.status}` : 'node mode unknown') : scanPayload?.upstream || 'unknown',
    source: transactionsSource || accountSource,
    refreshedAt: Date.now(),
    stale: false,
    errors: {
      scanAccount: scanResult.account?.error || null,
      scanHistory: scanResult.accountTransactions?.error || null,
      nodeAccount: nodeResult.address?.error || null,
      nodeHistory: nodeResult.accountTransactions?.error || null,
    },
  };
}

async function refreshData({ manual = false } = {}) {
  let scanClient = null;
  let nodeClient = null;
  try { scanClient = clientForCurrentSource(); } catch (error) {
    state.scan.errors = { ...state.scan.errors, network: error instanceof Error ? error.message : 'Invalid BLEEPScan URL.' };
  }
  try { nodeClient = clientForCurrentNode(); } catch (error) {
    state.nodeData.errors = { ...state.nodeData.errors, health: error instanceof Error ? error.message : 'Invalid BLEEP node URL.' };
  }

  if (!scanClient && !nodeClient) {
    state.mode = 'demo';
    state.network = demoNetwork;
    state.lastError = null;
    state.isRefreshing = false;
    state.lastRefreshAt = null;
    if (manual) showToast('Local illustrative fixture loaded. No network request was made.');
    render();
    return;
  }

  const version = ++refreshVersion;
  const address = state.selectedAddress;
  state.mode = 'connecting';
  state.isRefreshing = true;
  state.lastError = null;
  render();

  const scanDefinitions = scanClient ? {
    network: () => scanClient.getNetwork(),
    stats: () => scanClient.getStats(),
    blocks: () => scanClient.getBlocks(10),
    transactions: () => scanClient.getTransactions(12),
    validators: () => scanClient.getValidators(),
    tokens: () => scanClient.getTokens(),
    interchain: () => scanClient.getInterchain(10),
    contracts: () => scanClient.getContracts(),
    health: () => scanClient.getHealth(),
  } : {};
  const nodeDefinitions = nodeClient ? {
    health: () => nodeClient.getHealth(),
    telemetry: () => nodeClient.getTelemetry(),
    blocks: () => nodeClient.getBlocks(10),
    transactions: () => nodeClient.getTransactions(12),
    validators: () => nodeClient.getValidators(),
    supply: () => nodeClient.getSupply(),
    fee: () => nodeClient.getFee(),
    patTokens: () => nodeClient.getPatTokens(),
    pendingIntents: () => nodeClient.getPendingIntents(),
  } : {};
  if (scanClient && address && isValidBleepScanAddress(address)) {
    scanDefinitions.account = () => scanClient.getAccount(address);
    scanDefinitions.accountTransactions = () => scanClient.getAccountTransactions(address, 25);
  }
  if (scanClient && address && !isValidBleepScanAddress(address)) {
    scanDefinitions.account = async () => { throw new Error('BLEEPScan account routes currently accept BLEEP1 only.'); };
    scanDefinitions.accountTransactions = async () => { throw new Error('BLEEPScan account history currently accepts BLEEP1 only.'); };
  }
  if (nodeClient && address) {
    nodeDefinitions.address = () => nodeClient.getAddress(address);
    nodeDefinitions.accountTransactions = () => nodeClient.getTransactions(25, address);
  }

  const [scanResults, nodeResults] = await Promise.all([
    loadResources(scanClient, scanDefinitions),
    loadResources(nodeClient, nodeDefinitions),
  ]);
  if (version !== refreshVersion) return;
  const reportedEpoch = nodeResults.supply?.value?.last_epoch;
  if (nodeClient && reportedEpoch !== null && reportedEpoch !== undefined && /^\d+$/.test(String(reportedEpoch))) {
    try { nodeResults.epoch = { value: await nodeClient.getEpoch(reportedEpoch) }; }
    catch (error) { nodeResults.epoch = { error: error instanceof Error ? error.message : 'Epoch economics unavailable.' }; }
  }
  if (version !== refreshVersion) return;

  const scanGlobal = Object.fromEntries(Object.entries(scanResults).filter(([key]) => !['account', 'accountTransactions'].includes(key)));
  const nodeGlobal = Object.fromEntries(Object.entries(nodeResults).filter(([key]) => !['address', 'accountTransactions'].includes(key)));
  const mergedScan = mergeResources(state.scan, scanGlobal);
  const mergedNode = mergeResources(state.nodeData, nodeGlobal);
  state.scan = mergedScan.value;
  state.nodeData = mergedNode.value;

  if (address) {
    const accountData = buildAccountData(address, scanResults, nodeResults, state.nodeData.health);
    const hasAccountResponse = Boolean(scanResults.account?.value || nodeResults.address?.value || scanResults.accountTransactions?.value || nodeResults.accountTransactions?.value);
    if (hasAccountResponse) state.dataByAddress.set(address, accountData);
    else if (accountData.errors.scanAccount || accountData.errors.nodeAccount || accountData.errors.scanHistory || accountData.errors.nodeHistory) {
      const prior = state.dataByAddress.get(address);
      if (prior) state.dataByAddress.set(address, { ...prior, errors: accountData.errors, stale: true });
      else state.dataByAddress.set(address, accountData);
    }
  }

  const successCount = mergedScan.successes + mergedNode.successes
    + Object.values(scanResults).filter((item) => item && Object.hasOwn(item, 'value')).length - Object.keys(scanGlobal).length
    + Object.values(nodeResults).filter((item) => item && Object.hasOwn(item, 'value')).length - Object.keys(nodeGlobal).length;
  const anyResponse = successCount > 0;
  if (state.scan.network) state.network = state.scan.network;
  else if (state.nodeData.health) state.network = {
    name: 'BLEEP node', chain_id: state.nodeData.health.chain_id || '', upstream: { bleep: 'node-reported' },
    token: { symbol: 'BLEEP', name: 'BLEEP', decimals: 8, maxSupplyMicro: null }, indexers: [],
  };
  else state.network = null;

  if (anyResponse) {
    state.mode = 'connected';
    state.lastRefreshAt = Date.now();
    state.lastError = null;
  } else {
    state.mode = 'error';
    state.lastError = firstError(state.scan.errors.network, state.scan.errors.health, state.nodeData.errors.health, state.scan.errors.stats, state.nodeData.errors.blocks) || 'No configured endpoint returned a valid response.';
  }

  const scanBlocks = state.scan.blocks;
  const nodeBlocks = state.nodeData.blocks;
  const useScanBlocks = Boolean(scanBlocks?.blocks?.length || !nodeBlocks?.blocks?.length && scanBlocks);
  state.pagination.blocks = {
    cursor: useScanBlocks ? scanBlocks?.next_cursor || null : (nodeBlocks?.blocks?.length ? String(nodeBlocks.blocks.at(-1).height) : null),
    canMore: useScanBlocks ? Boolean(scanBlocks?.next_cursor) : Boolean(nodeBlocks?.blocks?.length === 10),
    loading: false,
    source: useScanBlocks ? 'BLEEPScan' : nodeBlocks ? 'BLEEP-v1 node' : '',
  };
  const scanTx = state.scan.transactions;
  const nodeTx = state.nodeData.transactions;
  const useScanTx = Boolean(scanTx?.transactions?.length || !nodeTx?.transactions?.length && scanTx);
  state.pagination.transactions = { cursor: useScanTx ? scanTx?.next_cursor || null : null, canMore: useScanTx ? Boolean(scanTx?.next_cursor) : false, loading: false, source: useScanTx ? 'BLEEPScan' : nodeTx ? 'BLEEP-v1 node' : '' };
  state.pagination.interchain = { cursor: state.scan.interchain?.next_cursor || null, canMore: Boolean(state.scan.interchain?.next_cursor), loading: false, source: state.scan.interchain ? 'BLEEPScan' : '' };
  state.isRefreshing = false;
  render();
  if (manual) showToast(anyResponse ? 'Read-only source data refreshed.' : 'No configured source returned data.', anyResponse ? 'success' : 'error');
}

async function connectExplorer(form) {
  const input = $('#explorer-url');
  const button = $('button[type="submit"]', form);
  const originalText = button.textContent.trim();
  const raw = input.value.trim();
  if (!raw && state.runtime.proxyConfigured && !state.explorerUrl) {
    showToast('The app-host BLEEPScan proxy is already selected.');
    return;
  }
  let normalized;
  try { normalized = normalizeExplorerUrl(raw, location.origin); }
  catch (error) {
    input.setCustomValidity(error.message);
    input.reportValidity();
    input.addEventListener('input', () => input.setCustomValidity(''), { once: true });
    return;
  }
  button.disabled = true;
  button.innerHTML = '<span class="spinner" aria-hidden="true"></span> Checking…';
  try {
    const candidate = new BleepScanClient(normalized.siteUrl, { currentOrigin: location.origin });
    await candidate.getNetwork();
    removeUnchosenPreviewAddress();
    state.explorerUrl = normalized.siteUrl;
    state.explorerDraft = '';
    safeStorageSet(STORAGE.explorer, normalized.siteUrl);
    state.scan = { errors: {}, stale: {} };
    state.dataByAddress.clear();
    state.network = null;
    state.mode = 'connecting';
    showToast('BLEEPScan network response received. Loading read-only data…');
    await refreshData();
    connectLiveFeed();
  } catch (error) {
    state.explorerDraft = normalized.siteUrl;
    state.mode = 'error';
    state.lastError = error instanceof Error ? error.message : 'Could not connect to BLEEPScan.';
    render();
    showToast(state.lastError, 'error');
  } finally {
    const currentButton = $('#explorer-form button[type="submit"]');
    if (currentButton) {
      currentButton.disabled = false;
      currentButton.innerHTML = `${escapeHtml(originalText || 'Connect BLEEPScan')} <span data-icon="arrow-right" aria-hidden="true"></span>`;
      fillIcons(currentButton);
    }
  }
}

async function connectNode(form) {
  const input = $('#node-url');
  const button = $('button[type="submit"]', form);
  const originalText = button.textContent.trim();
  const raw = input.value.trim();
  if (!raw && state.runtime.nodeProxyConfigured && !state.nodeUrl) {
    showToast('The app-host BLEEP-v1 node proxy is already selected.');
    return;
  }
  let normalized;
  try { normalized = normalizeNodeUrl(raw, location.origin); }
  catch (error) {
    input.setCustomValidity(error.message);
    input.reportValidity();
    input.addEventListener('input', () => input.setCustomValidity(''), { once: true });
    return;
  }
  button.disabled = true;
  button.innerHTML = '<span class="spinner" aria-hidden="true"></span> Checking…';
  try {
    const candidate = new BleepNodeClient(normalized, { currentOrigin: location.origin });
    await candidate.getHealth();
    removeUnchosenPreviewAddress();
    state.nodeUrl = normalized;
    state.nodeDraft = '';
    safeStorageSet(STORAGE.node, normalized);
    state.nodeData = { errors: {}, stale: {} };
    patBalanceVersion += 1;
    state.patBalances = {};
    state.patBalanceAddress = null;
    state.patBalanceLoading = false;
    state.patBalanceError = null;
    state.dataByAddress.clear();
    state.network = null;
    state.mode = 'connecting';
    showToast('BLEEP-v1 node health response received. Loading read-only data…');
    await refreshData();
  } catch (error) {
    state.nodeDraft = normalized;
    state.mode = 'error';
    state.lastError = error instanceof Error ? error.message : 'Could not connect to the BLEEP-v1 node.';
    render();
    showToast(state.lastError, 'error');
  } finally {
    const currentButton = $('#node-form button[type="submit"]');
    if (currentButton) {
      currentButton.disabled = false;
      currentButton.innerHTML = `${escapeHtml(originalText || 'Connect BLEEP-v1')} <span data-icon="arrow-right" aria-hidden="true"></span>`;
      fillIcons(currentButton);
    }
  }
}

function disconnectExplorer() {
  state.explorerUrl = '';
  state.explorerDraft = '';
  safeStorageRemove(STORAGE.explorer);
  state.scan = { errors: {}, stale: {} };
  state.network = null;
  if (isAnySourceConfigured()) void refreshData();
  else resetToDemo('BLEEPScan disconnected. Showing only local fixtures.');
}
function disconnectNode() {
  state.nodeUrl = '';
  state.nodeDraft = '';
  safeStorageRemove(STORAGE.node);
  state.nodeData = { errors: {}, stale: {} };
  patBalanceVersion += 1;
  state.patBalances = {};
  state.patBalanceAddress = null;
  state.patBalanceLoading = false;
  state.patBalanceError = null;
  state.network = null;
  if (isAnySourceConfigured()) void refreshData();
  else resetToDemo('BLEEP-v1 node disconnected. Showing only local fixtures.');
}
function useScanProxy() {
  state.explorerUrl = '';
  state.explorerDraft = '';
  safeStorageRemove(STORAGE.explorer);
  state.scan = { errors: {}, stale: {} };
  if (isAnySourceConfigured()) void refreshData();
  else resetToDemo('The direct BLEEPScan URL was removed.');
}
function useNodeProxy() {
  state.nodeUrl = '';
  state.nodeDraft = '';
  safeStorageRemove(STORAGE.node);
  state.nodeData = { errors: {}, stale: {} };
  patBalanceVersion += 1;
  state.patBalances = {};
  state.patBalanceAddress = null;
  state.patBalanceLoading = false;
  state.patBalanceError = null;
  if (isAnySourceConfigured()) void refreshData();
  else resetToDemo('The direct BLEEP-v1 node URL was removed.');
}
function resetToDemo(message) {
  state.mode = 'demo';
  state.network = demoNetwork;
  state.lastError = null;
  state.lastRefreshAt = null;
  state.isRefreshing = false;
  state.dataByAddress.clear();
  state.patBalances = {};
  state.patBalanceAddress = null;
  state.patBalanceLoading = false;
  state.patBalanceError = null;
  state.scan = { errors: {}, stale: {} };
  state.nodeData = { errors: {}, stale: {} };
  render();
  showToast(message);
}

function confirmPendingAction() {
  const pending = state.pendingConfirmation;
  state.pendingConfirmation = null;
  closeDialog('confirm-dialog');
  if (!pending) return;
  if (pending.action === 'clear') {
    state.accounts = [];
    state.selectedAddress = null;
    state.explorerUrl = '';
    state.nodeUrl = '';
    state.explorerDraft = '';
    state.nodeDraft = '';
    state.dataByAddress.clear();
    state.network = null;
    state.lastRefreshAt = null;
    state.lastError = null;
    state.hideBalance = false;
    safeStorageSet(STORAGE.addresses, '[]');
    safeStorageRemove(STORAGE.selected);
    safeStorageRemove(STORAGE.explorer);
    safeStorageRemove(STORAGE.node);
    safeStorageRemove(STORAGE.hideBalance);
    state.mode = isAnySourceConfigured() ? 'connecting' : 'demo';
    if (state.mode === 'demo') state.network = demoNetwork;
    persistAccounts();
    render();
    if (isAnySourceConfigured()) void refreshData();
    showToast('Local wallet preferences and watched addresses were cleared.');
    return;
  }
  state.accounts = state.accounts.filter((account) => account.address !== pending.address);
  if (state.selectedAddress === pending.address) state.selectedAddress = state.accounts[0]?.address ?? null;
  persistAccounts();
  state.dataByAddress.delete(pending.address);
  state.filter = 'all';
  render();
  if (state.selectedAddress && isAnySourceConfigured()) void refreshData();
  showToast('Watched address removed from this browser.');
}

function addWatchedAddress(form) {
  const addressInput = $('#watch-address');
  const labelInput = $('#watch-label');
  const errorNode = $('#watch-address-error');
  const address = addressInput.value.trim();
  let message = '';
  if (!isValidBleepAddress(address)) {
    message = 'Enter BLEEP1 or BLEEP2 followed by exactly 40 hexadecimal characters.';
  } else if (state.accounts.some((account) => account.address.toLowerCase() === address.toLowerCase())) {
    message = 'This address is already in your watch list.';
  }
  if (message) {
    errorNode.textContent = message;
    errorNode.hidden = false;
    addressInput.setAttribute('aria-invalid', 'true');
    addressInput.focus();
    return;
  }
  const label = labelInput.value.trim().slice(0, 32) || `Watched address ${state.accounts.length + 1}`;
  state.accounts.push({ address, label, type: 'watch-only' });
  state.selectedAddress = address;
  state.filter = 'all';
  persistAccounts();
  closeDialog('watch-dialog');
  location.hash = 'overview';
  render();
  if (isAnySourceConfigured()) void refreshData();
  else showToast(address.startsWith('BLEEP2') ? 'BLEEP2 address saved. Connect a BLEEP-v1 node for balance and history.' : 'Address saved locally. Connect BLEEPScan or a BLEEP-v1 node to look up state.');
  form.reset();
}

async function openPassport(hash, suppliedTransaction = null) {
  if (!isValidTransactionHash(hash)) {
    showToast('This transaction hash has an unsupported format.', 'error');
    return;
  }
  const data = activeData();
  const transaction = suppliedTransaction
    || data?.transactions?.find((item) => String(item.hash).toLowerCase() === hash.toLowerCase())
    || getGlobalTransactions().rows.find((item) => String(item.hash).toLowerCase() === hash.toLowerCase());
  if (!transaction) {
    showToast('Transaction row unavailable. Search or refresh the source before opening its passport.', 'error');
    return;
  }
  const demo = state.mode === 'demo';
  state.passport = {
    transaction,
    address: state.selectedAddress,
    receipt: demo ? (demoReceipts.get(transaction.hash) ?? null) : null,
    receiptFetchStatus: demo ? 'loaded' : 'loading',
    sourceName: demo ? 'Local demo fixture' : getGlobalTransactions().source || data?.source || 'BLEEPScan',
    error: null,
  };
  renderPassportDialog();
  openDialog('passport-dialog');
  if (demo) return;
  const scanClient = (() => { try { return clientForCurrentSource(); } catch { return null; } })();
  const nodeClient = sourceChainMismatch() ? null : (() => { try { return clientForCurrentNode(); } catch { return null; } })();
  if (!scanClient && !nodeClient) {
    state.passport.receiptFetchStatus = 'error';
    state.passport.error = 'No explorer or node is connected. Receipt status is unknown.';
    renderPassportDialog();
    return;
  }
  const [scanResult, nodeTxResult, nodeReceiptResult, nodeStatusResult] = await Promise.allSettled([
    scanClient ? scanClient.getTransaction(hash) : Promise.reject(new Error('BLEEPScan not configured')),
    nodeClient ? nodeClient.getTransaction(hash) : Promise.reject(new Error('BLEEP-v1 node not configured')),
    nodeClient ? nodeClient.getReceipt(hash) : Promise.reject(new Error('BLEEP-v1 node not configured')),
    nodeClient ? nodeClient.getTransactionStatus(hash) : Promise.reject(new Error('BLEEP-v1 node not configured')),
  ]);
  const scan = scanResult.status === 'fulfilled' ? scanResult.value : null;
  const nodeTx = nodeTxResult.status === 'fulfilled' ? nodeTxResult.value : null;
  const nodeReceipt = nodeReceiptResult.status === 'fulfilled' ? nodeReceiptResult.value : null;
  const nodeStatus = nodeStatusResult.status === 'fulfilled' ? nodeStatusResult.value : null;
  state.passport.nodeStatus = nodeStatus;
  if (scan || nodeTx || nodeStatus) {
    state.passport.transaction = { ...transaction, ...(nodeTx || {}), ...(scan?.transaction || {}) };
    state.passport.receipt = scan?.receipt ?? nodeReceipt ?? null;
    state.passport.receiptFetchStatus = 'loaded';
    state.passport.sourceName = [scan ? 'BLEEPScan index' : '', nodeTx || nodeStatus ? 'BLEEP-v1 node' : ''].filter(Boolean).join(' + ');
    if (!scan?.receipt && !nodeReceipt && nodeReceiptResult.status === 'rejected') {
      state.passport.error = nodeReceiptResult.reason instanceof Error ? nodeReceiptResult.reason.message : 'The node did not return a receipt.';
    }
  } else {
    state.passport.receipt = null;
    state.passport.receiptFetchStatus = 'error';
    state.passport.error = [scanResult, nodeTxResult, nodeStatusResult].filter((result) => result.status === 'rejected').map((result) => result.reason?.message).filter(Boolean).join(' · ') || 'Transaction detail could not be loaded.';
  }
  renderPassportDialog();
}

async function openBlockDetail(height) {
  const value = String(height ?? '');
  if (!/^\d+$/.test(value) && !isValidTransactionHash(value)) return;
  state.detail = { type: 'block', title: `Block ${/^\d+$/.test(value) ? `#${formatInteger(value)}` : shorten(value)}`, loading: true, payload: null };
  renderDetailDialog();
  openDialog('detail-dialog');
  const scanClient = (() => { try { return clientForCurrentSource(); } catch { return null; } })();
  const nodeClient = sourceChainMismatch() ? null : (() => { try { return clientForCurrentNode(); } catch { return null; } })();
  const [scan, node] = await Promise.allSettled([
    scanClient ? scanClient.getBlock(value) : Promise.reject(new Error('BLEEPScan not configured')),
    nodeClient ? nodeClient.getBlock(value) : Promise.reject(new Error('BLEEP-v1 node not configured')),
  ]);
  const scanPayload = scan.status === 'fulfilled' ? scan.value : null;
  const nodePayload = node.status === 'fulfilled' ? node.value : null;
  const payload = scanPayload || nodePayload;
  state.detail = payload
    ? { type: 'block', title: `Block #${formatInteger(payload.block.height ?? payload.block.index)}`, kicker: 'BLOCK EXPLORER DETAIL', source: scanPayload ? 'BLEEPScan indexed block' : 'BLEEP-v1 node response', payload: { ...payload, raw: { bleepscan: scanPayload || undefined, node: nodePayload || undefined } } }
    : { type: 'block', title: `Block ${value}`, error: [scan, node].filter((r) => r.status === 'rejected').map((r) => r.reason?.message).join(' · ') || 'Block detail unavailable.' };
  renderDetailDialog();
}

function openValidatorDetail(id) {
  const row = [...(state.scan.validators?.validators || []), ...(state.nodeData.validators?.validators || [])].find((item) => item.id === id);
  if (!row) { showToast('Validator details are no longer in the loaded source snapshot.', 'error'); return; }
  state.detail = { type: 'validator', title: 'Validator record', kicker: 'VALIDATOR REGISTRY · READ ONLY', source: state.scan.validators?.validators?.some((item) => item.id === id) ? 'BLEEPScan validator index' : 'BLEEP-v1 node validator registry', payload: { item: row, raw: row } };
  renderDetailDialog();
  openDialog('detail-dialog');
}

async function openTokenDetail(symbol, type) {
  let item = null;
  let source = '';
  let raw = null;
  if (type === 'pat') {
    const current = state.nodeData.patTokens?.tokens?.find((token) => token.symbol === symbol);
    const nodeClient = (() => { try { return clientForCurrentNode(); } catch { return null; } })();
    if (nodeClient) {
      try { item = await nodeClient.getPatInfo(symbol); source = 'BLEEP-v1 PATRegistry read'; raw = item; }
      catch (error) { item = current || null; source = 'BLEEP-v1 PAT list snapshot'; raw = current || null; if (!item) { state.detail = { type: 'token', title: `${symbol} token`, error: error.message }; renderDetailDialog(); openDialog('detail-dialog'); return; } }
    } else item = current;
  } else {
    item = state.scan.tokens?.tokens?.find((token) => token.symbol === symbol) || null;
    source = 'BLEEPScan native token index';
    raw = item;
  }
  if (!item) { showToast('Token metadata was not returned by a configured source.', 'error'); return; }
  state.detail = { type: 'token', title: `${item.name || symbol} · ${symbol}`, kicker: 'TOKEN METADATA · READ ONLY', source: source || (type === 'pat' ? 'BLEEP-v1 PAT registry snapshot' : 'BLEEPScan token response'), payload: { item, raw: raw || item } };
  renderDetailDialog();
  openDialog('detail-dialog');
}

function openContractDetail(index) {
  const payload = state.scan.contracts;
  const item = payload?.contracts?.[Number(index)];
  if (!item) { showToast('Contract metadata is not in the current BLEEPScan response.', 'error'); return; }
  const observed = payload.observed?.find((entry) => entry.address === item.address) || null;
  state.detail = {
    type: 'contract',
    title: item.name || 'Contract record',
    kicker: 'BLEEPSCAN CONTRACT DIRECTORY · READ ONLY',
    source: 'BLEEPScan contract metadata and event index',
    payload: { item, observed, raw: { contract: item, observed, note: payload.note } },
  };
  renderDetailDialog();
  openDialog('detail-dialog');
}

async function openInterchainDetail(id) {
  const normalized = String(id ?? '').replace(/^0x/i, '');
  if (!isValidTransactionHash(normalized)) { showToast('This interchain identifier has an unsupported format.', 'error'); return; }
  state.detail = { type: 'interchain', id: normalized, title: 'Interchain record', kicker: 'BLEEP CONNECT · READ ONLY', loading: true };
  renderDetailDialog();
  openDialog('detail-dialog');
  const scanClient = (() => { try { return clientForCurrentSource(); } catch { return null; } })();
  const nodeClient = (() => { try { return clientForCurrentNode(); } catch { return null; } })();
  const [scan, node] = await Promise.allSettled([
    scanClient ? scanClient.getInterchainDetail(normalized) : Promise.reject(new Error('BLEEPScan not configured')),
    nodeClient ? nodeClient.getIntentStatus(normalized) : Promise.reject(new Error('BLEEP-v1 node not configured')),
  ]);
  const scanPayload = scan.status === 'fulfilled' ? scan.value : null;
  const nodePayload = node.status === 'fulfilled' ? node.value : null;
  if (scanPayload) state.detail = { type: 'interchain', id: normalized, title: 'Interchain lifecycle', kicker: 'BLEEP CONNECT · READ ONLY', source: 'BLEEPScan correlated lifecycle', payload: { ...scanPayload, raw: { bleepscan: scanPayload, node: nodePayload || undefined } } };
  else if (nodePayload) state.detail = { type: 'interchain', id: normalized, title: 'Node intent status', kicker: 'BLEEP CONNECT · READ ONLY', source: 'BLEEP-v1 node status endpoint', payload: { intent: { intent_id: normalized, status: nodePayload.status, detail: nodePayload.detail }, raw: { node: nodePayload } } };
  else state.detail = { type: 'interchain', id: normalized, title: 'Interchain record', error: [scan, node].filter((r) => r.status === 'rejected').map((r) => r.reason?.message).join(' · ') || 'Interchain detail unavailable.' };
  renderDetailDialog();
}

async function searchNode(value, client) {
  if (!client) return null;
  if (isValidBleepAddress(value)) {
    await client.getAddress(value);
    return { type: 'address', found: true, target: `/address/${value}`, source: 'BLEEP-v1 node RPC', message: 'The node returned a public account-state response. Add it to your local watch list to continue.' };
  }
  if (/^\d+$/.test(value)) {
    const block = await client.getBlock(value);
    return { type: 'block', found: true, target: `/blocks/${value}`, source: 'BLEEP-v1 node RPC', message: `The node returned block #${formatInteger(block.block.height)}.` };
  }
  if (isValidTransactionHash(value)) {
    try {
      const transaction = await client.getTransaction(value);
      state.searchTransaction = transaction;
      return { type: 'transaction', found: true, target: `/transactions/${value}`, source: 'BLEEP-v1 node RPC', message: 'The node returned a transaction record.' };
    } catch (error) {
      if (error?.status !== 404) throw error;
      try {
        const block = await client.getBlock(value);
        return { type: 'block', found: true, target: `/blocks/${block.block.height}`, source: 'BLEEP-v1 node RPC', message: 'The node returned a block matching this hash.' };
      } catch (blockError) {
        if (blockError?.status !== 404) throw blockError;
        const intent = await client.getIntentStatus(value);
        return { type: 'interchain', found: true, target: `/interchain/${value}`, source: 'BLEEP-v1 node RPC', message: `The node returned this BLEEP Connect intent status: ${intent.status}.` };
      }
    }
  }
  return null;
}

async function runSearch(query) {
  const value = String(query || '').trim();
  if (!value) { showToast('Enter a block height, hash or public address.', 'error'); return; }
  if (value.length > 256) { showToast('Search value must be 256 characters or fewer.', 'error'); return; }
  state.searchQuery = value;
  state.searchResult = null;
  state.searchError = null;
  state.searchLoading = true;
  if (state.view !== 'search') location.hash = 'search';
  render();
  const scanClient = (() => { try { return clientForCurrentSource(); } catch { return null; } })();
  const nodeClient = (() => { try { return clientForCurrentNode(); } catch { return null; } })();
  state.searchTransaction = null;
  try {
    if (scanClient) {
      const result = await scanClient.search(value);
      state.searchResult = { ...result, source: 'BLEEPScan search index' };
      if (nodeClient && !sourceChainMismatch() && !result.found && (isValidBleepAddress(value) || /^\d+$/.test(value) || isValidTransactionHash(value))) {
        try {
          const nodeResult = await searchNode(value, nodeClient);
          if (nodeResult) state.searchResult = nodeResult;
        } catch (fallbackError) {
          if (fallbackError?.status !== 404 && !state.searchResult.message) {
            state.searchResult.message = `BLEEPScan did not find a match; BLEEP-v1 fallback was unavailable: ${fallbackError.message}`;
          }
        }
      }
    } else if (nodeClient) {
      const nodeResult = await searchNode(value, nodeClient);
      state.searchResult = nodeResult || { type: 'unknown', found: false, source: 'BLEEP-v1 node RPC', message: 'This query is not a block height, 64-character hash or supported public address.' };
    } else {
      throw new Error('Configure BLEEPScan or a BLEEP-v1 node in Settings to search network data.');
    }
  } catch (error) {
    if (error?.status === 404) state.searchResult = { type: /^\d+$/.test(value) ? 'block' : 'hash', found: false, source: scanClient ? 'BLEEPScan search index' : 'BLEEP-v1 node RPC', message: 'The configured source returned not found. That does not prove this record never existed.' };
    else state.searchError = error instanceof Error ? error.message : 'Search failed.';
  } finally {
    state.searchLoading = false;
    render();
  }
}

function openSearchResult() {
  const result = state.searchResult;
  if (!result?.found) return;
  if (result.type === 'block') {
    const height = result.target?.match(/\/blocks\/(\d+)/)?.[1] || state.searchQuery;
    void openBlockDetail(height);
  } else if (result.type === 'transaction') {
    void openPassport(state.searchQuery, state.searchTransaction || null);
  } else if (result.type === 'interchain') {
    void openInterchainDetail(state.searchQuery);
  } else if (result.type === 'address') {
    addAddressToWatch(state.searchQuery, 'Search result');
  } else if (result.type === 'sepolia_tx') {
    showToast('This destination-chain hash is classified by BLEEPScan, but no destination receipt explorer is wired in the Phase 1 wallet.', 'error');
  }
}

function toggleBalance() {
  state.hideBalance = !state.hideBalance;
  safeStorageSet(STORAGE.hideBalance, String(state.hideBalance));
  render();
}

async function loadMore(list) {
  const page = state.pagination[list];
  if (!page || page.loading || !page.canMore) return;
  page.loading = true;
  render();
  try {
    if (list === 'blocks') {
      if (page.source === 'BLEEPScan') {
        const client = clientForCurrentSource();
        const next = await client.getBlocks(10, page.cursor);
        state.scan.blocks = { ...next, blocks: [...(state.scan.blocks?.blocks || []), ...next.blocks] };
        page.cursor = next.next_cursor || null;
        page.canMore = Boolean(next.next_cursor);
      } else {
        const client = clientForCurrentNode();
        const next = await client.getBlocks(10, Number(page.cursor));
        state.nodeData.blocks = { ...next, blocks: [...(state.nodeData.blocks?.blocks || []), ...next.blocks] };
        page.cursor = next.blocks.length ? String(next.blocks.at(-1).height) : null;
        page.canMore = next.blocks.length === 10;
      }
    } else if (list === 'transactions') {
      const client = clientForCurrentSource();
      const next = await client.getTransactions(12, page.cursor);
      state.scan.transactions = { ...next, transactions: [...(state.scan.transactions?.transactions || []), ...next.transactions] };
      page.cursor = next.next_cursor || null;
      page.canMore = Boolean(next.next_cursor);
    } else if (list === 'interchain') {
      const client = clientForCurrentSource();
      const next = await client.getInterchain(10, page.cursor);
      state.scan.interchain = { ...next, messages: [...(state.scan.interchain?.messages || []), ...next.messages] };
      page.cursor = next.next_cursor || null;
      page.canMore = Boolean(next.next_cursor);
    }
  } catch (error) {
    showToast(error instanceof Error ? error.message : `Could not load more ${list}.`, 'error');
  } finally {
    page.loading = false;
    render();
  }
}

function connectLiveFeed() {
  if (liveFeed) { liveFeed.close(); liveFeed = null; }
  if (!state.runtime.proxyConfigured || state.explorerUrl || typeof EventSource !== 'function') return;
  try {
    liveFeed = new EventSource('/api/stream');
    liveFeed.addEventListener('update', () => {
      clearTimeout(liveRefreshTimer);
      liveRefreshTimer = setTimeout(() => {
        if (!state.isRefreshing) void refreshData();
      }, 800);
    });
  } catch { liveFeed = null; }
}

function handleAction(action, button) {
  switch (action) {
    case 'open-watch-dialog': openWatchDialog(); break;
    case 'close-dialog': closeDialog(button.dataset.dialog); break;
    case 'open-receive': openReceiveDialog(button.dataset.address || state.selectedAddress); break;
    case 'copy-receive': void copyAddress($('#receive-address').textContent); break;
    case 'copy-address': void copyAddress(button.dataset.address); break;
    case 'refresh': void refreshData({ manual: true }); break;
    case 'toggle-balance': toggleBalance(); break;
    case 'open-passport': void openPassport(button.dataset.hash); break;
    case 'set-filter': state.filter = button.dataset.filter || 'all'; render(); break;
    case 'set-interchain-filter': state.interchainFilter = button.dataset.filter || 'all'; render(); break;
    case 'select-address': selectAddress(button.dataset.address); break;
    case 'remove-address': openConfirm({ action: 'remove', address: button.dataset.address }); break;
    case 'confirm-remove': confirmPendingAction(); break;
    case 'clear-local-data': openConfirm({ action: 'clear' }); break;
    case 'disconnect-explorer': disconnectExplorer(); break;
    case 'disconnect-node': disconnectNode(); break;
    case 'use-scan-proxy': useScanProxy(); break;
    case 'use-node-proxy': useNodeProxy(); break;
    case 'open-block': void openBlockDetail(button.dataset.height); break;
    case 'open-validator': openValidatorDetail(button.dataset.validator); break;
    case 'open-token': void openTokenDetail(button.dataset.symbol, button.dataset.tokenType); break;
    case 'open-interchain': void openInterchainDetail(button.dataset.id); break;
    case 'open-contract': openContractDetail(button.dataset.index); break;
    case 'open-search-result': openSearchResult(); break;
    case 'watch-search-address': addAddressToWatch(state.searchQuery, 'Search result'); break;
    case 'load-more': void loadMore(button.dataset.list); break;
    default: break;
  }
}

function bindEvents() {
  $('#watch-address').addEventListener('input', () => {
    const errorNode = $('#watch-address-error');
    errorNode.hidden = true;
    errorNode.textContent = '';
    $('#watch-address').removeAttribute('aria-invalid');
  });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (button) {
      if (button.disabled) return;
      handleAction(button.dataset.action, button);
      return;
    }
    const viewButton = event.target.closest('button[data-view]');
    if (viewButton) location.hash = viewButton.dataset.view;
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'account-select') selectAddress(event.target.value);
  });
  document.addEventListener('submit', (event) => {
    if (event.target.id === 'watch-form') {
      event.preventDefault();
      addWatchedAddress(event.target);
    } else if (event.target.id === 'explorer-form') {
      event.preventDefault();
      void connectExplorer(event.target);
    } else if (event.target.id === 'node-form') {
      event.preventDefault();
      void connectNode(event.target);
    } else if (event.target.id === 'global-search-form') {
      event.preventDefault();
      void runSearch($('#global-search').value);
    }
  });
  window.addEventListener('hashchange', () => {
    const view = location.hash.slice(1);
    state.view = VIEWS.includes(view) ? view : 'overview';
    render();
  });
  for (const dialog of $$('dialog')) {
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  }
}

async function initialize() {
  fillIcons();
  bindEvents();
  if (!location.hash) history.replaceState(null, '', '#overview');
  render();
  try {
    const response = await fetch('/runtime-config.json', { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store' });
    if (response.ok) {
      const runtime = await response.json();
      state.runtime = {
        proxyConfigured: runtime.proxyConfigured === true,
        explorerSiteUrl: typeof runtime.explorerSiteUrl === 'string' ? runtime.explorerSiteUrl : '',
        nodeProxyConfigured: runtime.nodeProxyConfigured === true,
      };
    }
  } catch { /* static-hosted builds can use local demo or direct endpoints */ }
  if (isAnySourceConfigured()) {
    removeUnchosenPreviewAddress();
    state.mode = 'connecting';
    render();
    await refreshData();
    connectLiveFeed();
  } else {
    state.mode = 'demo';
    state.network = demoNetwork;
    render();
  }
  window.setInterval(() => {
    if (isAnySourceConfigured() && !state.isRefreshing && document.visibilityState === 'visible') void refreshData();
  }, 45_000);
}

initialize();
