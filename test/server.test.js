import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';

function listen(server) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject);
      resolve(server.address().port);
    });
  });
}

async function findFreePort() {
  const server = http.createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function waitFor(url, child) {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Wallet server exited with ${child.exitCode}.`);
    try {
      const response = await fetch(url);
      if (response.ok) return response;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 30));
  }
  throw new Error('Wallet server did not start in time.');
}

test('server proxy is same-origin, GET-only and route-allowlisted', async (t) => {
  const upstreamCalls = [];
  const upstream = http.createServer((request, response) => {
    upstreamCalls.push({ method: request.method, url: request.url });
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ name: 'Contract test network', chain_id: 'test-1', upstream: { bleep: 'sim' }, token: { symbol: 'BLEEP', decimals: 8 } }));
  });
  const upstreamPort = await listen(upstream);
  const walletPort = await findFreePort();
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(walletPort),
      BLEEPSCAN_API_ORIGIN: `http://127.0.0.1:${upstreamPort}`,
      BLEEPSCAN_SITE_URL: `http://127.0.0.1:${upstreamPort}`,
      BLEEP_NODE_RPC_ORIGIN: `http://127.0.0.1:${upstreamPort}`,
    },
    stdio: 'ignore',
  });

  t.after(async () => {
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      if (child.exitCode !== null) resolve();
      else child.once('exit', resolve);
    });
    await new Promise((resolve) => upstream.close(resolve));
  });

  const base = `http://127.0.0.1:${walletPort}`;
  const runtimeResponse = await waitFor(`${base}/runtime-config.json`, child);
  const runtime = await runtimeResponse.json();
  assert.equal(runtime.proxyConfigured, true);
  assert.equal(runtime.nodeProxyConfigured, true);

  const networkResponse = await fetch(`${base}/api/network`);
  assert.equal(networkResponse.status, 200);
  assert.equal((await networkResponse.json()).chain_id, 'test-1');
  assert.deepEqual(upstreamCalls, [{ method: 'GET', url: '/api/network' }]);

  const nodeHealthResponse = await fetch(`${base}/node/rpc/health`);
  assert.equal(nodeHealthResponse.status, 200);
  await nodeHealthResponse.json();
  const bleep2 = `BLEEP2${'b'.repeat(40)}`;
  const nodeTransactionsResponse = await fetch(`${base}/node/rpc/explorer/transactions?limit=25&address=${bleep2}`);
  assert.equal(nodeTransactionsResponse.status, 200);
  await nodeTransactionsResponse.json();
  assert.deepEqual(upstreamCalls.slice(1), [
    { method: 'GET', url: '/rpc/health' },
    { method: 'GET', url: `/rpc/explorer/transactions?limit=25&address=${bleep2}` },
  ]);

  const writeResponse = await fetch(`${base}/api/faucet/${'a'.repeat(40)}`, { method: 'POST' });
  assert.equal(writeResponse.status, 405);
  const nodeWriteResponse = await fetch(`${base}/node/rpc/tx`, { method: 'POST' });
  assert.equal(nodeWriteResponse.status, 405);
  assert.equal(upstreamCalls.length, 3);

  const unsupportedResponse = await fetch(`${base}/api/faucet/${'a'.repeat(40)}`);
  assert.equal(unsupportedResponse.status, 404);
  const unsupportedNodeResponse = await fetch(`${base}/node/rpc/auth/login`);
  assert.equal(unsupportedNodeResponse.status, 404);
  assert.equal(upstreamCalls.length, 3);
});
