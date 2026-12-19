# BLEEP Wallet

A Phase 1 **watch-only** wallet and read-only chain explorer, based on [`docs/BLEEP_WALLET_PRD.md`](docs/BLEEP_WALLET_PRD.md). The interface consumes documented BLEEPScan indexer APIs and BLEEP-v1 node REST reads. It does not create keys, accept recovery phrases, log in to a node, sign or submit transactions, or invoke PAT, validator, faucet or bridge write routes.

> **Without a configured source, the app stays in local preview mode.** The sample address, balance and transaction history are illustrative fixtures—not network data. Configured endpoint responses remain labeled as BLEEPScan index reports or BLEEP-v1 node reports; neither is independently verified by this wallet.

## Run the wallet

Requires Node.js 20 or newer. The wallet itself has no runtime dependencies or build step.

```bash
npm test
npm run dev
```

The preview server binds to `0.0.0.0:4173`. With no source configured it shows the local preview and makes no blockchain requests. To connect from **Settings**, enter an HTTPS BLEEPScan site/API URL and/or an HTTPS BLEEP-v1 node origin; loopback HTTP is allowed for local development.

## Connect the repositories through the read-only proxy

For a local checkout of the related services, use their API origins (the ports below are the repositories' documented defaults):

```bash
BLEEPSCAN_API_ORIGIN=http://127.0.0.1:4010 \
BLEEPSCAN_SITE_URL=http://127.0.0.1:3000 \
BLEEP_NODE_RPC_ORIGIN=http://127.0.0.1:8545 \
npm run dev
```

Or set these variables in the wallet server environment. They are also listed in [`.env.example`](.env.example). The origins must not include credentials, paths, query strings or fragments. `BLEEPSCAN_SITE_URL` is used only for external explorer links; if omitted it defaults to the API origin.

The app host exposes same-origin routes:

- `/api/*` — a narrow BLEEPScan allowlist for network identity and stats, blocks, transactions, BLEEP1 accounts/history, validators, tokens, interchain records, contracts, search, health and SSE updates.
- `/node/rpc/*` — a narrow BLEEP-v1 GET allowlist for health/telemetry, block and transaction reads/status/receipts, BLEEP1/BLEEP2 account reads, validators, supply/fee/epoch economics, PAT reads and Connect pending/status reads.

Both proxies accept **GET only**, reject redirects, do not forward cookies or authorization, and validate route parameters and query keys. Transaction submission, login, authentication, faucet, validator writes, PAT writes and interchain submission are not proxied. The static server accepts only GET/HEAD. For direct browser connections, the selected upstream must allow browser CORS; queries disclose public addresses/hashes to that upstream.

## Data surfaces

- **Overview and addresses:** public BLEEP1/BLEEP2 watch list, node and indexer balance reports, account history and source comparison. BLEEPScan's account API currently accepts BLEEP1; BLEEP-v1's explorer address route accepts the BLEEP1/BLEEP2 forms. Unknown/unavailable balances are not zeroed. The BLEEP-v1 PAT balance route currently only decodes BLEEP1 addresses, so the app does not request BLEEP2 PAT balances.
- **Activity and transaction passports:** source-specific transaction rows, block references, BLEEPScan detail/receipt fields, BLEEP-v1 transaction status and finalized receipt. Local signing and submission stay “not observed” for a watch-only account; a node status is a node report, not a wallet action or independent proof.
- **Blocks and global transactions:** BLEEPScan indexed lists/detail and BLEEP-v1 canonical explorer reads, including page-by-page block loading where the source supports it.
- **Validators:** BLEEPScan indexed snapshots and BLEEP-v1 active registry records.
- **Assets and supply:** BLEEPScan native token metadata/circulating-supply snapshots; BLEEP-v1 circulating supply, minted/burned totals, base fee, epoch economics and read-only PAT registry/token/balance lookups.
- **Interchain and contracts:** BLEEPScan correlated source/destination lifecycle, contract directory and observed contract events; BLEEP-v1 pending intents and intent-status reads are displayed separately. The wallet does not initiate a bridge action.
- **Network health and search:** distinct BLEEPScan indexer health/upstream mode and BLEEP-v1 node health/telemetry, plus BLEEPScan search with a node-read fallback for supported block/hash/address queries.

BLEEPScan timestamps are generally Unix seconds and amount strings are microBLEEP (1 BLEEP = 10⁸ base units). BLEEP-v1 economics also return decimal-string integer amounts. Formatting uses integer arithmetic—never floating-point conversion. The app preserves API-reported zero as zero, absent fields as unavailable, and prior cached responses as stale when a refresh fails. Source freshness is not treated as independent chain freshness. When both endpoints report different chain IDs, the app shows a persistent warning and suppresses cross-source account, history, block, transaction, validator and overview fallbacks rather than mixing the reports; source-specific health, asset and interchain records remain separately labeled.

## Local data and privacy

Watched addresses, labels, optional direct endpoint overrides and balance-visibility preference are stored in browser local storage. They are public, unencrypted and not synced. The app sends no keys, seed phrases, passwords, auth headers or signed transactions. With a server proxy, browser requests stay same-origin and the wallet host forwards the validated GET; upstream operators may keep their own logs.

## Scope and release posture

This remains a Phase 1 watch-only prototype. It does not claim a production/live network connection merely because an endpoint responds or reports `live`. No account creation/recovery, self-custody, signing, transaction submission, token actions, staking, governance, faucet or bridge execution is enabled. Production claims still require the PRD's real-network integration, independent security review, recovery testing and explicit go/no-go gates.

## Tests

`npm test` runs offline contract tests for address formats, chain-identity comparison, exact amount formatting, URL constraints, source/evidence semantics, GET-only BLEEPScan and BLEEP-v1 clients, the same-origin node proxy prefix, BLEEP2 node address/history reads, proxy allowlisting, and disabled write/auth routes. No network endpoint is required for the test suite.
