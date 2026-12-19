import test from 'node:test';
import assert from 'node:assert/strict';
import { BleepScanClient } from '../src/lib/explorer.js';

const address = `BLEEP1${'b'.repeat(40)}`;
const transaction = {
  hash: 'd'.repeat(64),
  block_height: 42,
  chain_id: 'test-chain',
  sender: address,
  receiver: `BLEEP1${'c'.repeat(40)}`,
  amount: '100000001',
  timestamp: 1_800_000_000,
  nonce: 1,
  indexed_at: 1_800_000_000_000,
};
const network = {
  name: 'BLEEP test network',
  chain_id: 'test-chain',
  latest_indexed_height: 42,
  upstream: { bleep: 'sim', sepolia: 'fixture', sepolia_chain_id: 11_155_111 },
  token: { symbol: 'BLEEP', name: 'BLEEP', decimals: 8, maxSupplyMicro: '0' },
  indexers: [{ name: 'bleep-indexer', last_success_at: 1_800_000_000_000, last_error: null }],
};

test('client makes read-only account calls with credentials omitted', async () => {
  const calls = [];
  const client = new BleepScanClient('https://scan.example', {
    currentOrigin: 'https://wallet.example',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ account: { address, balance: null } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });

  await client.getAccount(address);
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[0].options.credentials, 'omit');
  assert.equal(calls[0].options.referrerPolicy, 'no-referrer');
  assert.equal(calls[0].url, `https://scan.example/api/accounts/${address}`);
});

test('client validates the BLEEPScan network and transaction contract', async () => {
  const calls = [];
  const client = new BleepScanClient('https://scan.example', {
    currentOrigin: 'https://wallet.example',
    fetchImpl: async (url) => {
      calls.push(url);
      const payload = url.endsWith('/api/network')
        ? network
        : url.includes('/transactions?')
          ? { transactions: [transaction], next_cursor: null }
          : { transaction, receipt: null, block: null };
      return new Response(JSON.stringify(payload), { status: 200 });
    },
  });

  assert.equal((await client.getNetwork()).token.decimals, 8);
  assert.equal((await client.getTransactions(address)).transactions[0].amount, '100000001');
  assert.equal((await client.getTransaction(transaction.hash)).receipt, null);
  assert.equal(calls.length, 3);
});

test('client surfaces API error messages and rejects unexpected payload shapes', async () => {
  const errorClient = new BleepScanClient('https://scan.example', {
    fetchImpl: async () => new Response(JSON.stringify({ error: { code: 'not_found', message: 'No account indexed.' } }), { status: 404 }),
  });
  await assert.rejects(errorClient.getAccount(address), /No account indexed/);

  const shapeClient = new BleepScanClient('https://scan.example', {
    fetchImpl: async () => new Response(JSON.stringify({ nope: true }), { status: 200 }),
  });
  await assert.rejects(shapeClient.getNetwork(), /valid BLEEPScan network response/);
});
