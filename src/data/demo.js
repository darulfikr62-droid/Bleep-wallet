export const DEMO_ADDRESS = `BLEEP1${'a'.repeat(40)}`;
const addressB = `BLEEP1${'b'.repeat(40)}`;
const addressC = `BLEEP1${'c'.repeat(40)}`;
const nowSeconds = () => Math.floor(Date.now() / 1000);

export const demoNetwork = {
  name: 'BLEEP testnet · local fixture',
  chain_id: 'bleep-testnet-1',
  latest_indexed_height: 1_942_610,
  upstream: { bleep: 'sim', sepolia: 'fixture', sepolia_chain_id: 11_155_111 },
  token: { symbol: 'BLEEP', name: 'BLEEP', decimals: 8, maxSupplyMicro: '20000000000000000' },
  indexers: [{ name: 'demo-fixture', last_success_at: null, last_error: null }],
  tagline: 'Local interface preview only',
};

export const demoAccount = {
  address: DEMO_ADDRESS,
  balance: '1842500000000',
  nonce: 18,
  tx_count: 24,
  sent_count: 9,
  received_count: 15,
  first_seen_height: 1_941_882,
  last_seen_height: 1_942_610,
  updated_at: null,
};

export const demoTransactions = [
  {
    hash: 'e4d7c1a8a2197f1de45d8c5c92f6a130b6c5e2a49b711039dc22584e8f0a1357',
    block_height: 1_942_610,
    chain_id: 'bleep-testnet-1',
    sender: addressB,
    receiver: DEMO_ADDRESS,
    amount: '12500000000',
    timestamp: nowSeconds() - 2_760,
    nonce: 0,
    tx_index: 1,
    indexed_at: Date.now() - 2_740_000,
  },
  {
    hash: '9a1035b4e77f2e8a0f12d6cc39a7d84e1a5c00d9b271683ef230f9814c5b7a62',
    block_height: 1_942_504,
    chain_id: 'bleep-testnet-1',
    sender: DEMO_ADDRESS,
    receiver: addressC,
    amount: '4850000000',
    timestamp: nowSeconds() - 25_200,
    nonce: 17,
    tx_index: 0,
    indexed_at: Date.now() - 25_100_000,
  },
  {
    hash: '5c4e2a1f097bdb651ec0b63ca554f4e38922c11aa47df3be89e27d4a3b08ef16',
    block_height: 1_942_189,
    chain_id: 'bleep-testnet-1',
    sender: addressC,
    receiver: DEMO_ADDRESS,
    amount: '8750000000',
    timestamp: nowSeconds() - 86_400,
    nonce: 3,
    tx_index: 2,
    indexed_at: Date.now() - 86_320_000,
  },
  {
    hash: '08faae42193c703d8fd912835b049a46ef67e29d4c501fb09b887edc0151a330',
    block_height: 1_941_990,
    chain_id: 'bleep-testnet-1',
    sender: DEMO_ADDRESS,
    receiver: addressB,
    amount: '1500000000',
    timestamp: nowSeconds() - 172_800,
    nonce: 16,
    tx_index: 0,
    indexed_at: Date.now() - 172_720_000,
  },
];

export const demoReceipts = new Map([
  [demoTransactions[0].hash, {
    transaction_hash: demoTransactions[0].hash,
    status: 'included',
    execution_status: 'success',
    block_height: demoTransactions[0].block_height,
    confirmations: 7,
    indexed_at: Date.now() - 2_720_000,
  }],
  [demoTransactions[1].hash, null],
  [demoTransactions[2].hash, {
    transaction_hash: demoTransactions[2].hash,
    status: 'included',
    execution_status: 'success',
    block_height: demoTransactions[2].block_height,
    confirmations: 38,
    indexed_at: Date.now() - 86_300_000,
  }],
  [demoTransactions[3].hash, null],
]);

export function getDemoAccount(address) {
  if (address === DEMO_ADDRESS) return { ...demoAccount };
  return {
    address,
    balance: null,
    nonce: null,
    tx_count: null,
    sent_count: null,
    received_count: null,
    first_seen_height: null,
    last_seen_height: null,
    updated_at: null,
  };
}

export function getDemoTransactions(address) {
  if (address !== DEMO_ADDRESS) return [];
  return demoTransactions.map((transaction) => ({ ...transaction }));
}
