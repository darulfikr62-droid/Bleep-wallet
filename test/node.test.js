import test from 'node:test';
import assert from 'node:assert/strict';
import { BleepNodeClient } from '../src/lib/node.js';

const address1 = `BLEEP1${'a'.repeat(40)}`;
const address2 = `BLEEP2${'b'.repeat(40)}`;
const hash = 'c'.repeat(64);

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('BLEEP-v1 client makes GET-only BLEEP2 address reads and separates node state routes', async () => {
  const calls = [];
  const client = new BleepNodeClient('https://rpc.example', {
    currentOrigin: 'https://wallet.example',
    fetchImpl: async (url, options) => {
      calls.push({ url: new URL(url), options });
      if (url.endsWith('/rpc/health')) return jsonResponse({ status: 'ok', height: 42, chain_id: 'test-chain' });
      if (url.includes('/rpc/explorer/address/')) return jsonResponse({ address: address2, balance: '0', nonce: 0, block_height: 42 });
      if (url.includes('/rpc/explorer/transactions?')) return jsonResponse({ transactions: [] });
      return jsonResponse({});
    },
  });

  assert.equal((await client.getHealth()).status, 'ok');
  assert.equal((await client.getAddress(address2)).balance, '0');
  await client.getTransactions(25, address2);
  assert.equal(calls.every(({ options }) => options.method === 'GET'), true);
  assert.equal(calls.every(({ options }) => options.credentials === 'omit'), true);
  assert.equal(calls[0].url.href, 'https://rpc.example/rpc/health');
  assert.equal(calls[1].url.pathname, `/rpc/explorer/address/${address2}`);
  assert.equal(calls[2].url.searchParams.get('address'), address2);
  await assert.rejects(client.getAddress(`BLEEP2${'z'.repeat(40)}`), /40 hexadecimal/);
});

test('node client uses the app-host GET proxy prefix without leaking to a direct RPC path', async () => {
  const calls = [];
  const client = new BleepNodeClient('https://wallet.example', {
    currentOrigin: 'https://wallet.example',
    basePath: '/node',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return jsonResponse({ status: 'ok', height: 1, chain_id: 'proxy-chain' });
    },
  });
  await client.getHealth();
  assert.equal(calls[0].url, 'https://wallet.example/node/rpc/health');
  assert.equal(calls[0].options.redirect, 'error');
  assert.equal(calls[0].options.referrerPolicy, 'no-referrer');
  assert.throws(() => new BleepNodeClient('https://wallet.example', {
    currentOrigin: 'https://wallet.example', basePath: '/unsafe',
  }), /proxy prefix/);
});

test('node fee response preserves zero and normalizes the compatible base_fee alias', async () => {
  for (const field of ['current_base_fee', 'base_fee']) {
    const client = new BleepNodeClient('https://rpc.example', {
      currentOrigin: 'https://wallet.example',
      fetchImpl: async () => jsonResponse({ [field]: '0', last_epoch: 7 }),
    });
    assert.equal((await client.getFee()).current_base_fee, '0');
  }
});

test('BLEEP-v1 transaction status, epoch economics and PAT reads use documented routes', async () => {
  const calls = [];
  const client = new BleepNodeClient('https://rpc.example', {
    currentOrigin: 'https://wallet.example',
    fetchImpl: async (url, options) => {
      calls.push({ url: new URL(url), options });
      if (url.includes('/rpc/tx/status/')) return jsonResponse({ tx_id: hash, status: 'pending' });
      if (url.endsWith('/rpc/economics/epoch/7')) return jsonResponse({
        epoch: 7, new_base_fee: '1', total_emitted: '10', total_burned: '0',
        circulating_supply: '10', reward_count: 2, supply_state_hash: hash, bleep_usd_price: null,
      });
      if (url.includes('/rpc/pat/balance/')) return jsonResponse({ symbol: 'TEST', address: address1, balance: '0' });
      return jsonResponse({});
    },
  });

  assert.equal((await client.getTransactionStatus(hash)).status, 'pending');
  assert.equal((await client.getEpoch(7)).epoch, 7);
  assert.equal((await client.getPatBalance('TEST', address1)).balance, '0');
  assert.deepEqual(calls.map(({ url }) => url.pathname), [
    `/rpc/tx/status/${hash}`,
    '/rpc/economics/epoch/7',
    `/rpc/pat/balance/TEST/${address1}`,
  ]);
  assert.equal(calls.every(({ options }) => options.method === 'GET'), true);
  await assert.rejects(client.getPatBalance('TEST', address2), /BLEEP1 addresses only/);
});
