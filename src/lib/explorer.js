import {
  isValidBleepScanAddress,
  isValidTransactionHash,
  normalizeExplorerUrl,
} from './core.js';

export class ExplorerRequestError extends Error {
  constructor(message, status = 0, code = 'explorer_error') {
    super(message);
    this.name = 'ExplorerRequestError';
    this.status = status;
    this.code = code;
  }
}

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isFiniteNumber = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
const isTransactionRow = (row) => isRecord(row)
  && isValidTransactionHash(String(row.hash ?? ''))
  && typeof row.sender === 'string'
  && typeof row.receiver === 'string'
  && (typeof row.amount === 'string' || typeof row.amount === 'number')
  && /^-?\d+$/.test(String(row.amount))
  && isFiniteNumber(row.timestamp)
  && (row.block_height === null || row.block_height === undefined || isFiniteNumber(row.block_height));
const queryString = (entries) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) {
    if (value !== null && value !== undefined && value !== '') query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `?${text}` : '';
};

/** Read-only client for the documented BLEEPScan `/api` contract. */
export class BleepScanClient {
  constructor(siteUrl, { fetchImpl = globalThis.fetch, timeoutMs = 8_000, currentOrigin } = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
    const normalized = normalizeExplorerUrl(siteUrl, currentOrigin);
    this.siteUrl = normalized.siteUrl;
    this.apiUrl = normalized.apiUrl;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async request(path) {
    const url = new URL(`${this.apiUrl}/${path.replace(/^\/+/, '')}`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(url.href, {
        method: 'GET',
        headers: { accept: 'application/json' },
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      });

      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new ExplorerRequestError('The explorer returned a response that was not valid JSON.', response.status, 'invalid_json');
      }

      if (!response.ok) {
        const error = isRecord(payload?.error) ? payload.error : null;
        const message = error?.message ?? (typeof payload?.error === 'string' ? payload.error : payload?.message);
        throw new ExplorerRequestError(
          typeof message === 'string' ? message : `BLEEPScan returned HTTP ${response.status}.`,
          response.status,
          error?.code ?? 'http_error',
        );
      }
      return payload;
    } catch (error) {
      if (error instanceof ExplorerRequestError) throw error;
      if (error?.name === 'AbortError') {
        throw new ExplorerRequestError('BLEEPScan did not respond before the 8-second request limit.', 0, 'timeout');
      }
      if (error instanceof TypeError) {
        throw new ExplorerRequestError('Could not reach BLEEPScan. Check the URL, network, and browser CORS access.', 0, 'network_error');
      }
      throw new ExplorerRequestError(error instanceof Error ? error.message : 'The explorer request failed.', 0, 'request_failed');
    } finally {
      clearTimeout(timer);
    }
  }

  async getNetwork() {
    const payload = await this.request('network');
    if (!isRecord(payload) || !isRecord(payload.token) || !isRecord(payload.upstream)
      || typeof payload.name !== 'string' || typeof payload.chain_id !== 'string'
      || typeof payload.upstream.bleep !== 'string' || !Array.isArray(payload.indexers)
      || !payload.indexers.every((item) => isRecord(item) && typeof item.name === 'string')
      || !Number.isInteger(payload.token.decimals) || payload.token.decimals < 0 || payload.token.decimals > 36
      || typeof payload.token.symbol !== 'string') {
      throw new ExplorerRequestError('This endpoint did not return a valid BLEEPScan network response.', 200, 'invalid_network_shape');
    }
    return payload;
  }

  async getStats() {
    const payload = await this.request('stats');
    if (!isRecord(payload)) throw new ExplorerRequestError('BLEEPScan returned an invalid network statistics response.', 200, 'invalid_stats_shape');
    return payload;
  }

  async getBlocks(limit = 10, cursor = null) {
    const payload = await this.request(`blocks${queryString({ limit: Math.min(100, Math.max(1, Math.floor(limit))), cursor })}`);
    if (!isRecord(payload) || !Array.isArray(payload.blocks)
      || !payload.blocks.every((row) => isRecord(row) && isFiniteNumber(row.height) && typeof row.hash === 'string')) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid block-list response.', 200, 'invalid_blocks_shape');
    }
    return payload;
  }

  async getBlock(heightOrHash) {
    const value = String(heightOrHash);
    if (!/^\d+$/.test(value) && !isValidTransactionHash(value)) throw new TypeError('A block height or 64-character block hash is required.');
    const payload = await this.request(`blocks/${encodeURIComponent(value)}`);
    if (!isRecord(payload) || !isRecord(payload.block) || !Array.isArray(payload.transactions)
      || !payload.transactions.every(isTransactionRow)) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid block-detail response.', 200, 'invalid_block_shape');
    }
    return payload;
  }

  async getTransactions(limit = 25, cursor = null, address = null) {
    const payload = await this.request(`transactions${queryString({ limit: Math.min(100, Math.max(1, Math.floor(limit))), cursor, address })}`);
    if (!isRecord(payload) || !Array.isArray(payload.transactions) || !payload.transactions.every(isTransactionRow)) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid transaction-list response.', 200, 'invalid_transactions_shape');
    }
    return payload;
  }

  async getAccount(address) {
    if (!isValidBleepScanAddress(address)) throw new TypeError('BLEEPScan account lookup currently supports BLEEP1 addresses only.');
    const payload = await this.request(`accounts/${encodeURIComponent(address)}`);
    if (!isRecord(payload) || !isRecord(payload.account) || payload.account.address !== address
      || (payload.account.balance !== null && payload.account.balance !== undefined
        && !/^-?\d+$/.test(String(payload.account.balance)))) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid account response.', 200, 'invalid_account_shape');
    }
    return payload;
  }

  async getAccountTransactions(address, limit = 25, cursor = null) {
    if (!isValidBleepScanAddress(address)) throw new TypeError('BLEEPScan account history currently supports BLEEP1 addresses only.');
    const payload = await this.request(`accounts/${encodeURIComponent(address)}/transactions${queryString({ limit: Math.min(100, Math.max(1, Math.floor(limit))), cursor })}`);
    if (!isRecord(payload) || !Array.isArray(payload.transactions) || !payload.transactions.every(isTransactionRow)) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid account-history response.', 200, 'invalid_account_history_shape');
    }
    return payload;
  }

  async getTransaction(hash) {
    if (!isValidTransactionHash(hash)) throw new TypeError('The transaction hash format is not valid.');
    const payload = await this.request(`transactions/${encodeURIComponent(hash)}`);
    if (!isRecord(payload) || !isTransactionRow(payload.transaction)
      || payload.transaction.hash.toLowerCase() !== hash.toLowerCase()
      || (payload.receipt !== null && payload.receipt !== undefined && !isRecord(payload.receipt))) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid transaction response.', 200, 'invalid_transaction_shape');
    }
    return payload;
  }

  async getValidators() {
    const payload = await this.request('validators');
    if (!isRecord(payload) || !Array.isArray(payload.validators)
      || !payload.validators.every((row) => isRecord(row) && typeof row.id === 'string')) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid validator-list response.', 200, 'invalid_validators_shape');
    }
    return payload;
  }

  async getTokens() {
    const payload = await this.request('tokens');
    if (!isRecord(payload) || !Array.isArray(payload.tokens)) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid token-list response.', 200, 'invalid_tokens_shape');
    }
    return payload;
  }

  async getInterchain(limit = 25, cursor = null, status = null) {
    const payload = await this.request(`interchain${queryString({ limit: Math.min(100, Math.max(1, Math.floor(limit))), cursor, status })}`);
    if (!isRecord(payload) || !Array.isArray(payload.messages)
      || !payload.messages.every((row) => isRecord(row) && typeof row.intent_id === 'string')) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid interchain-list response.', 200, 'invalid_interchain_shape');
    }
    return payload;
  }

  async getInterchainDetail(id) {
    const normalized = String(id).replace(/^0x/i, '');
    if (!isValidTransactionHash(normalized)) throw new TypeError('An interchain id must be a 64-character hexadecimal value.');
    const payload = await this.request(`interchain/${encodeURIComponent(normalized)}`);
    if (!isRecord(payload) || !isRecord(payload.message) || !Array.isArray(payload.events)) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid interchain-detail response.', 200, 'invalid_interchain_detail_shape');
    }
    return payload;
  }

  async getContracts() {
    const payload = await this.request('contracts');
    if (!isRecord(payload) || !Array.isArray(payload.contracts)) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid contract-list response.', 200, 'invalid_contracts_shape');
    }
    return payload;
  }

  async getHealth() {
    const payload = await this.request('health');
    if (!isRecord(payload) || !Array.isArray(payload.indexers)) {
      throw new ExplorerRequestError('BLEEPScan returned an invalid indexer-health response.', 200, 'invalid_health_shape');
    }
    return payload;
  }

  async search(query) {
    const value = String(query ?? '').trim();
    if (!value || value.length > 256) throw new TypeError('Enter a search value up to 256 characters.');
    const payload = await this.request(`search${queryString({ q: value })}`);
    if (!isRecord(payload) || typeof payload.type !== 'string' || typeof payload.found !== 'boolean') {
      throw new ExplorerRequestError('BLEEPScan returned an invalid search response.', 200, 'invalid_search_shape');
    }
    return payload;
  }
}
