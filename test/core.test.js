import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPassportEvidence,
  formatBaseUnits,
  getChainIdentityMismatch,
  getDirection,
  isValidBleepAddress,
  isValidBleepScanAddress,
  isValidTransactionHash,
  normalizeExplorerUrl,
  normalizeNodeUrl,
  shorten,
  timestampMs,
} from '../src/lib/core.js';

const address = `BLEEP1${'a'.repeat(40)}`;
const hash = 'f'.repeat(64);

test('BLEEP1 and BLEEP2 watch addresses use the exact 20-byte hex forms', () => {
  const address2 = `BLEEP2${'b'.repeat(40)}`;
  assert.equal(isValidBleepAddress(address), true);
  assert.equal(isValidBleepAddress(address2), true);
  assert.equal(isValidBleepScanAddress(address), true);
  assert.equal(isValidBleepScanAddress(address2), false);
  assert.equal(isValidBleepAddress(address.toLowerCase()), false);
  assert.equal(isValidBleepAddress(`BLEEP1${'a'.repeat(39)}`), false);
  assert.equal(isValidBleepAddress(`BLEEP2${'a'.repeat(41)}`), false);
  assert.equal(isValidBleepAddress('BLEEP1not-a-key'), false);
});

test('transaction hash checks and shortening are deterministic', () => {
  assert.equal(isValidTransactionHash(hash), true);
  assert.equal(isValidTransactionHash('g'.repeat(64)), false);
  assert.equal(shorten('BLEEP1abcdef1234567890', 8, 6), 'BLEEP1ab…567890');
  assert.equal(shorten('tiny', 8, 6), 'tiny');
});

test('source chain identity comparison is case-insensitive and leaves unknown identities distinct', () => {
  assert.equal(getChainIdentityMismatch(' BLEEP-PreTestnet-001 ', 'bleep-pretestnet-001'), null);
  assert.deepEqual(getChainIdentityMismatch('scan-chain', 'node-chain'), { scan: 'scan-chain', node: 'node-chain' });
  assert.equal(getChainIdentityMismatch('scan-chain', null), null);
  assert.equal(getChainIdentityMismatch('', 'node-chain'), null);
});

test('base-unit amounts format exactly, including values beyond Number precision', () => {
  assert.equal(formatBaseUnits('123456789', 8, 'en-US'), '1.23456789');
  assert.equal(formatBaseUnits('100000000', 8, 'en-US'), '1');
  assert.equal(formatBaseUnits('1', 8, 'en-US'), '0.00000001');
  assert.equal(formatBaseUnits('-250000000', 8, 'en-US'), '−2.5');
  assert.equal(formatBaseUnits('900719925474099312345678', 8, 'en-US'), '9,007,199,254,740,993.12345678');
  assert.equal(formatBaseUnits('1.2', 8), null);
  assert.equal(formatBaseUnits('1', 37), null);
  assert.equal(formatBaseUnits(null, 8), null);
});

test('API timestamps distinguish seconds and milliseconds', () => {
  assert.equal(timestampMs(1_800_000_000), 1_800_000_000_000);
  assert.equal(timestampMs(1_800_000_000_000), 1_800_000_000_000);
  assert.equal(timestampMs('not a timestamp'), null);
});

test('direction is derived only from the selected public address', () => {
  assert.equal(getDirection({ sender: 'BLEEP1abc', receiver: address }, address), 'in');
  assert.equal(getDirection({ sender: address, receiver: 'BLEEP1abc' }, address), 'out');
  assert.equal(getDirection({ sender: address, receiver: address }, address), 'self');
  assert.equal(getDirection({ sender: 'x', receiver: 'y' }, address), 'unknown');
});

test('explorer URL normalization requires HTTPS, rejects credentials and strips /api', () => {
  assert.deepEqual(normalizeExplorerUrl('https://scan.example/api/'), {
    siteUrl: 'https://scan.example',
    apiUrl: 'https://scan.example/api',
  });
  assert.deepEqual(normalizeExplorerUrl('https://scan.example/explorer'), {
    siteUrl: 'https://scan.example/explorer',
    apiUrl: 'https://scan.example/explorer/api',
  });
  assert.throws(() => normalizeExplorerUrl('http://scan.example'), /HTTPS/);
  assert.throws(() => normalizeExplorerUrl('scan.example', 'https://wallet.example'), /full site URL/);
  assert.throws(() => normalizeExplorerUrl('https://user:secret@scan.example'), /username or password/);
  assert.throws(() => normalizeExplorerUrl('https://scan.example?token=secret'), /query string/);
  assert.deepEqual(normalizeExplorerUrl('http://localhost:4010', 'http://localhost:4173'), {
    siteUrl: 'http://localhost:4010',
    apiUrl: 'http://localhost:4010/api',
  });
});

test('node URL normalization accepts an origin only and applies loopback-only HTTP', () => {
  assert.equal(normalizeNodeUrl('https://rpc.example/', 'https://wallet.example'), 'https://rpc.example');
  assert.equal(normalizeNodeUrl('http://localhost:8545', 'http://localhost:4173'), 'http://localhost:8545');
  assert.throws(() => normalizeNodeUrl('http://rpc.example', 'https://wallet.example'), /HTTPS/);
  assert.throws(() => normalizeNodeUrl('https://rpc.example/rpc'), /origin only/);
  assert.throws(() => normalizeNodeUrl('https://user:pass@rpc.example'), /username or password/);
  assert.throws(() => normalizeNodeUrl('https://rpc.example?key=secret'), /query string/);
});

test('watch-only passport never invents signing, admission, or receipt success', () => {
  const tx = { hash, block_height: 42, indexed_at: 1_800_000_000_000 };
  const missingReceipt = buildPassportEvidence({ transaction: tx, receipt: null });
  assert.equal(missingReceipt[0].state, 'not-observed');
  assert.equal(missingReceipt[1].state, 'not-observed');
  assert.equal(missingReceipt[2].state, 'observed');
  assert.equal(missingReceipt[3].state, 'unavailable');
  assert.match(missingReceipt[3].description, /does not establish success or failure/);
  assert.match(missingReceipt[2].verification, /not independently checked/);

  const receipt = buildPassportEvidence({
    transaction: tx,
    receipt: { status: 'success', execution_status: 'success' },
  });
  assert.equal(receipt[3].state, 'observed');
  assert.match(receipt[3].title, /reported by explorer/);
  assert.match(receipt[3].description, /Raw source fields/);

  const fixture = buildPassportEvidence({
    transaction: tx,
    receipt: null,
    sourceName: 'Local demo fixture',
  });
  assert.equal(fixture[2].source, 'Local demo fixture');
  assert.match(fixture[2].description, /not a network observation/);
  assert.equal(fixture[3].source, 'Local demo fixture');
  assert.match(fixture[3].title, /demo fixture/);

  const pendingNode = buildPassportEvidence({
    transaction: tx,
    receipt: null,
    nodeStatus: { status: 'pending' },
    sourceName: 'BLEEP-v1 node',
  });
  assert.equal(pendingNode[1].state, 'observed');
  assert.equal(pendingNode[1].source, 'BLEEP-v1 node status endpoint');
  assert.match(pendingNode[1].description, /does not show that this wallet signed or submitted it/);
  assert.equal(pendingNode[2].source, 'BLEEP-v1 node explorer');
});
