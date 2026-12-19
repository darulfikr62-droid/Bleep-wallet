import {
  isValidBleepAddress,
  isValidBleepScanAddress,
  isValidTransactionHash,
  normalizeNodeUrl,
} from './core.js';

export class NodeRequestError extends Error {
  constructor(message, status = 0, code = 'node_error') {
    super(message);
    this.name = 'NodeRequestError';
    this.status = status;
    this.code = code;
  }
}

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isFiniteNumber = (value) => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
const queryString = (entries) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(entries)) {
    if (value !== null && value !== undefined && value !== '') query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `?${text}` : '';
};
const isTransactionRow = (row) => isRecord(row)
  && isValidTransactionHash(String(row.hash ?? ''))
  && typeof row.sender === 'string'
  && typeof row.receiver === 'string'
  && /^-?\d+$/.test(String(row.amount ?? ''))
  && isFiniteNumber(row.timestamp);

/** Strict GET-only adapter for the BLEEP-v1 `bleep-rpc` REST reads. */
export class BleepNodeClient {
  constructor(origin, { fetchImpl = globalThis.fetch, timeoutMs = 8_000, currentOrigin, basePath = '' } = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
    if (!['', '/node'].includes(basePath)) throw new TypeError('The node proxy prefix is not supported.');
    this.origin = normalizeNodeUrl(origin, currentOrigin);
    this.basePath = basePath;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async request(path) {
    const normalizedPath = `/${path.replace(/^\/+/, '')}`;
    const url = new URL(`${this.basePath}${normalizedPath}`, `${this.origin}/`);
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
        throw new NodeRequestError('The BLEEP node returned a response that was not valid JSON.', response.status, 'invalid_json');
      }
      if (!response.ok) {
        const message = isRecord(payload?.error) ? payload.error.message
          : typeof payload?.error === 'string' ? payload.error
            : typeof payload?.message === 'string' ? payload.message : `BLEEP node returned HTTP ${response.status}.`;
        throw new NodeRequestError(message, response.status, 'http_error');
      }
      return payload;
    } catch (error) {
      if (error instanceof NodeRequestError) throw error;
      if (error?.name === 'AbortError') throw new NodeRequestError('The BLEEP node did not respond before the 8-second request limit.', 0, 'timeout');
      if (error instanceof TypeError) throw new NodeRequestError('Could not reach the BLEEP node. Check the URL, network, and browser CORS access.', 0, 'network_error');
      throw new NodeRequestError(error instanceof Error ? error.message : 'The BLEEP node request failed.', 0, 'request_failed');
    } finally {
      clearTimeout(timer);
    }
  }

  async getHealth() {
    const payload = await this.request('/rpc/health');
    if (!isRecord(payload) || typeof payload.status !== 'string' || !isFiniteNumber(payload.height)
      || typeof payload.chain_id !== 'string') {
      throw new NodeRequestError('The node health endpoint did not return the BLEEP-v1 health contract.', 200, 'invalid_health_shape');
    }
    return payload;
  }

  async getTelemetry() {
    const payload = await this.request('/rpc/telemetry');
    if (!isRecord(payload)) throw new NodeRequestError('The node telemetry endpoint returned an invalid response.', 200, 'invalid_telemetry_shape');
    return payload;
  }

  async getBlocks(limit = 10, before = null) {
    const payload = await this.request(`/rpc/explorer/blocks${queryString({ limit: Math.min(100, Math.max(1, Math.floor(limit))), before })}`);
    if (!isRecord(payload) || !Array.isArray(payload.blocks)
      || !payload.blocks.every((row) => isRecord(row) && isFiniteNumber(row.height) && typeof row.hash === 'string')) {
      throw new NodeRequestError('The node returned an invalid block-list response.', 200, 'invalid_blocks_shape');
    }
    return payload;
  }

  async getBlock(heightOrHash) {
    const value = String(heightOrHash);
    if (!/^\d+$/.test(value) && !isValidTransactionHash(value)) throw new TypeError('A block height or 64-character block hash is required.');
    const payload = await this.request(`/rpc/explorer/block/${encodeURIComponent(value)}`);
    if (!isRecord(payload) || !isRecord(payload.block) || !Array.isArray(payload.transactions)
      || !payload.transactions.every(isTransactionRow)) {
      throw new NodeRequestError('The node returned an invalid block-detail response.', 200, 'invalid_block_shape');
    }
    return payload;
  }

  async getTransactions(limit = 25, address = null) {
    if (address && !isValidBleepAddress(address)) throw new TypeError('This address is not in a supported BLEEP format.');
    const payload = await this.request(`/rpc/explorer/transactions${queryString({ limit: Math.min(100, Math.max(1, Math.floor(limit))), address })}`);
    if (!isRecord(payload) || !Array.isArray(payload.transactions) || !payload.transactions.every(isTransactionRow)) {
      throw new NodeRequestError('The node returned an invalid transaction-list response.', 200, 'invalid_transactions_shape');
    }
    return payload;
  }

  async getTransaction(hash) {
    if (!isValidTransactionHash(hash)) throw new TypeError('The transaction hash format is not valid.');
    const payload = await this.request(`/rpc/explorer/transaction/${encodeURIComponent(hash)}`);
    if (!isTransactionRow(payload) || payload.hash.toLowerCase() !== hash.toLowerCase()) {
      throw new NodeRequestError('The node returned an invalid transaction response.', 200, 'invalid_transaction_shape');
    }
    return payload;
  }

  async getTransactionStatus(hash) {
    if (!isValidTransactionHash(hash)) throw new TypeError('The transaction hash format is not valid.');
    const payload = await this.request(`/rpc/tx/status/${encodeURIComponent(hash)}`);
    if (!isRecord(payload) || typeof payload.status !== 'string'
      || (payload.tx_id !== undefined && String(payload.tx_id).toLowerCase() !== hash.toLowerCase())) {
      throw new NodeRequestError('The node returned an invalid transaction-status response.', 200, 'invalid_transaction_status_shape');
    }
    return payload;
  }

  async getReceipt(hash) {
    if (!isValidTransactionHash(hash)) throw new TypeError('The transaction hash format is not valid.');
    const payload = await this.request(`/rpc/tx/receipt/${encodeURIComponent(hash)}`);
    if (!isRecord(payload) || typeof payload.transaction_hash !== 'string') {
      throw new NodeRequestError('The node returned an invalid receipt response.', 200, 'invalid_receipt_shape');
    }
    return payload;
  }

  async getAddress(address) {
    if (!isValidBleepAddress(address)) throw new TypeError('Enter a BLEEP1 or BLEEP2 address with 40 hexadecimal characters.');
    const payload = await this.request(`/rpc/explorer/address/${encodeURIComponent(address)}`);
    if (!isRecord(payload) || payload.address !== address
      || !/^-?\d+$/.test(String(payload.balance ?? '')) || !isFiniteNumber(payload.nonce)) {
      throw new NodeRequestError('The node returned an invalid account-state response.', 200, 'invalid_address_shape');
    }
    return payload;
  }

  async getValidators() {
    const payload = await this.request('/rpc/explorer/validators');
    if (!isRecord(payload) || !Array.isArray(payload.validators)
      || !payload.validators.every((row) => isRecord(row) && typeof row.id === 'string')) {
      throw new NodeRequestError('The node returned an invalid validator-list response.', 200, 'invalid_validators_shape');
    }
    return payload;
  }

  async getSupply() {
    const payload = await this.request('/rpc/economics/supply');
    if (!isRecord(payload) || !/^\d+$/.test(String(payload.circulating_supply ?? ''))
      || !/^\d+$/.test(String(payload.total_minted ?? '')) || !/^\d+$/.test(String(payload.total_burned ?? ''))) {
      throw new NodeRequestError('The node returned an invalid economics supply response.', 200, 'invalid_supply_shape');
    }
    return payload;
  }

  async getEpoch(epoch) {
    const value = String(epoch);
    if (!/^\d+$/.test(value)) throw new TypeError('An integer BLEEP epoch is required.');
    const payload = await this.request(`/rpc/economics/epoch/${encodeURIComponent(value)}`);
    if (!isRecord(payload) || !isFiniteNumber(payload.epoch)
      || !/^\d+$/.test(String(payload.circulating_supply ?? ''))
      || !/^\d+$/.test(String(payload.total_emitted ?? ''))
      || !/^\d+$/.test(String(payload.total_burned ?? ''))
      || !/^\d+$/.test(String(payload.new_base_fee ?? ''))) {
      throw new NodeRequestError('The node returned an invalid epoch-economics response.', 200, 'invalid_epoch_shape');
    }
    return payload;
  }

  async getFee() {
    const payload = await this.request('/rpc/economics/fee');
    const currentBaseFee = payload?.current_base_fee ?? payload?.base_fee;
    if (!isRecord(payload) || !/^\d+$/.test(String(currentBaseFee ?? ''))) {
      throw new NodeRequestError('The node returned an invalid base-fee response.', 200, 'invalid_fee_shape');
    }
    // The documented BLEEP-v1 route uses `current_base_fee`; local-compatible
    // RPC builds may expose the same decimal-string value as `base_fee`.
    return payload.current_base_fee === undefined
      ? { ...payload, current_base_fee: String(currentBaseFee) }
      : payload;
  }

  async getPatTokens() {
    const payload = await this.request('/rpc/pat/list');
    if (!isRecord(payload) || !Array.isArray(payload.tokens)
      || !payload.tokens.every((row) => isRecord(row) && typeof row.symbol === 'string')) {
      throw new NodeRequestError('The node returned an invalid PAT list response.', 200, 'invalid_pat_shape');
    }
    return payload;
  }

  async getPatInfo(symbol) {
    if (!/^[A-Za-z0-9._-]{1,32}$/.test(symbol)) throw new TypeError('Token symbol format is not supported.');
    const payload = await this.request(`/rpc/pat/info/${encodeURIComponent(symbol)}`);
    if (!isRecord(payload) || typeof payload.symbol !== 'string') throw new NodeRequestError('The node returned an invalid PAT detail response.', 200, 'invalid_pat_detail_shape');
    return payload;
  }

  async getPatBalance(symbol, address) {
    if (!/^[A-Za-z0-9._-]{1,32}$/.test(symbol) || !isValidBleepScanAddress(address)) {
      throw new TypeError('The BLEEP-v1 PAT balance read currently supports BLEEP1 addresses only.');
    }
    const payload = await this.request(`/rpc/pat/balance/${encodeURIComponent(symbol)}/${encodeURIComponent(address)}`);
    if (!isRecord(payload) || !/^\d+$/.test(String(payload.balance ?? ''))
      || payload.symbol !== symbol || payload.address !== address) {
      throw new NodeRequestError('The node returned an invalid PAT balance response.', 200, 'invalid_pat_balance_shape');
    }
    return payload;
  }

  async getPendingIntents() {
    const payload = await this.request('/rpc/connect/intents/pending');
    if (!isRecord(payload) || !Array.isArray(payload.intents)) throw new NodeRequestError('The node returned an invalid BLEEP Connect intent response.', 200, 'invalid_intents_shape');
    return payload;
  }

  async getIntentStatus(intentId) {
    const id = String(intentId).replace(/^0x/i, '');
    if (!isValidTransactionHash(id)) throw new TypeError('An interchain id must be a 64-character hexadecimal value.');
    const payload = await this.request(`/rpc/connect/intent/${encodeURIComponent(id)}`);
    if (!isRecord(payload) || typeof payload.status !== 'string') throw new NodeRequestError('The node returned an invalid BLEEP Connect status response.', 200, 'invalid_intent_detail_shape');
    return payload;
  }
}
