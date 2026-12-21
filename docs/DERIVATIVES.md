# Bitcoin derivatives, settled in sats

[Back to Lazer](../README.md)

## Product decision

Lazer is being rebuilt as an independent BTC/USD derivatives market, with Lightning as the sole funding and withdrawal network. BTC/ETH escrow and asset swaps are no longer the primary product. LN Markets is a product reference, not the execution backend.

Users take long or short Bitcoin price exposure. Bitcoin provides collateral and the settlement unit. A dollar contract size does not create a dollar balance or promise fiat redemption.

The current milestone includes a local practice terminal, authenticated server-saved two-person test rooms, and separately tested Lightning transport. See the [shared-room guide](SHARED-MARKET.md). Neither trading mode accepts real collateral.

## Current contract and test behavior

- Inverse BTC/USD: one contract represents $1 of exposure.
- Whole dollar prices from $1,000 to $1,000,000; 1–10,000 contracts per order.
- Isolated initial margin, integer leverage 1–5×. Each practice role starts with 1,000,000 nonredeemable sats.
- Required margin = ceiling(contracts × 100,000,000 / entry price / leverage).
- Long P&L = contracts × 100,000,000 × (1 / entry price − 1 / exit price).
- Compute P&L with BigInt rational arithmetic, round once toward zero, and negate that exact integer for the short. No independently rounded counterpart balance.
- Price/time priority, resting order execution price, partial fills, no same-trader match, cancellation releases reserves.
- Reserve collateral before matching. An incoming buy may require more sats at a lower execution price. If it cannot cover all resulting reservations, reject the entire command without partial mutation.
- Scenario maintenance is 1% of entry notional in sats, rounded up. Either participant crossing maintenance settles the pair.
- Scenario gap losses are capped at the losing side's posted margin. The other participant's gain is capped by that same amount. This is a bounded accounting experiment, not an insurance fund or production liquidation solution.
- Manual settlement closes both sides together at the scenario price. Independent market exits and reduce-only close orders are not implemented.
- No perpetual funding, trading fees, price feed, stop orders, market maker, external liquidity, or real collateral in this milestone.

The UI calls `lib/derivatives.ts` locally. It does not invoke the legacy money-moving API. A browser-tab `sessionStorage` journal contains commands. On reload or import, Lazer validates and replays those commands from an empty practice state, rather than trusting imported result balances. Export the current journal before importing if you need to keep it. Import asks before replacing a different nonempty journal. A new import supersedes a pending read. Changes made while the file loads cancel that import.

Limits are 100 resting orders, 500 historical positions, 2,000 events, and 1,000 commands per session. Journal files may be up to 1,000,000 bytes to allow for indentation in older exports. The complete JSON, including any saved result, must fit in 500,000 UTF-8 bytes when compacted.

**Export journal** requests a download and keeps your session intact. To start over, choose **Verify backup & restart**, select the downloaded JSON file and confirm. Lazer compares the file byte for byte with the current compact export. If you changed the journal, edited the file or imported an older indented journal, export again first. Canceling either step, a failed verification or a storage error leaves the journal in place.

When the full export would exceed 500,000 bytes, the download contains the version and all commands, including their extra fields. Replay recalculates the results. Restart accepts only the exact format exported for that session. A change that would push the commands alone over the limit is refused before saving.

If storage is unavailable, allow session storage and reload. If the saved journal cannot be restored, changes are blocked until you explicitly confirm **Discard unreadable journal**. If an older session already exceeds the compact command limit, it stays read-only. Choose **Download original for recovery** and keep that file before closing the tab. The original is too large for direct import.

The journal is a reproducible local test artifact, not a signed regulatory or tamper-proof audit record.

## Funding packages

These packages are pinned in `package-lock.json`. Their upstream repositories and licenses were checked during selection. This is a compatibility choice, not a security audit of every dependency.

| Rail | Package/source | Role in this repository |
| :--- | :--- | :--- |
| Lightning | [`alexbosworth/invoices`](https://github.com/alexbosworth/invoices), `invoices@6.3.4`, MIT | Decode signed test invoices, check amount/network/expiry |
| Lightning node | [`lightningnetwork/lnd`](https://github.com/lightningnetwork/lnd), v0.21.3-beta, MIT | Actual local payment harness backed by Bitcoin Core |


LN Markets provides a [TypeScript SDK](https://github.com/ln-markets/sdk-typescript) and a [Signet API](https://docs.lnmarkets.com/en/api), but Lazer does not use either for execution. Its liquidity and risk systems are not supplied by those SDKs.

### Offline inspection

```sh
npm run funding:inspect -- lightning regtest <BOLT11_INVOICE>
```

Replace bracketed arguments with a Lightning invoice. Do not enter seed phrases, keys, macaroons, or wallet connection credentials. Run from the repository root. No external request is made by this command. Mainnet encodings can be inspected with `mainnet`, but inspection never enables payment or funding.

The result always reports `transfersEnabled: false`, `ownershipVerified: false`, and `collateralCredited: false`.

Network boundaries matter:

- An `lntb` invoice does not distinguish Signet from another Bitcoin test network. Pin the receiving LND chain independently.
- Payment preimages supplied by a browser are not sufficient deposit evidence. Only a reconciled server/node settlement can back a real ledger credit.

## Lightning regtest verification

Install verified official [Bitcoin Core](https://bitcoincore.org/en/download/) and [LND](https://github.com/lightningnetwork/lnd/releases/tag/v0.21.3-beta) binaries. The recorded run used Bitcoin Core 31.1 and LND 0.21.3-beta on Windows. The LND archive SHA256 was compared with the release manifest: `de9d5941bcd4e169a12bcdfbc862d5d75d393facb8eb1e09026d3065743d3948`. This records checksum verification; it does not claim a GPG signature check was performed.

PowerShell, with paths adjusted to your installations:

```powershell
$env:BITCOIND='C:/tools/bitcoin/bin/bitcoind.exe'
$env:BITCOIN_CLI='C:/tools/bitcoin/bin/bitcoin-cli.exe'
$env:LND='C:/tools/lnd/lnd.exe'
$env:LNCLI='C:/tools/lnd/lncli.exe'
npm run test:lightning:core
```

Unix shells can export the same four variables with native executable paths. Only the Windows run has been verified here.

The script creates new ignored directories under `work/lightning-regtest-<timestamp>`, uses only a fresh regtest chain, mines local test coins, funds Alice's LND wallet, opens a direct channel, waits for a usable route, pays a 100,000 sat invoice to Lazer, and returns 15,000 sats. It checks sender success, receiver settlement, exact amounts, and the remaining 85,000 sat Lazer channel balance. It then shuts down its own nodes and writes [public evidence](evidence/lightning-regtest.json). The command replaces that evidence file with the latest successful run.

Reserve these loopback ports: Core RPC 18846, ZMQ 28346/28347, LND RPC 10019/10020, REST 10119/10120, peer 19735/19736. Do not run concurrent copies. The script does not publish ports or use the existing Testnet wallet seed. Logs, test keys, macaroons and RPC credentials remain ignored locally. Its `noseedbackup` configuration is exclusively for disposable regtest wallets and must never be copied into a real-money deployment.

This verifies Lightning transport on a direct local channel, not public routing reliability, a trading collateral bridge.

## Implementation sequence

1. **Completed in this milestone:** bounded practice engine, functional browser terminal, replayable scenarios, offline funding inspectors, actual local Lightning round trip.
2. **Implemented for practice:** authenticated separate participants in shared rooms, durable market state with monotonic revisions, idempotent mutations, concurrent-update rejection and database restart recovery. Test prices advance only through creator-authorized bounded scenario steps. Verified collateral and withdrawal accounting remain unimplemented.
3. **Lightning collateral bridge:** scoped LND credentials held by a separate service, exact invoice/account binding, settlement subscriptions plus backfill, unique payment-hash credits, durable withdrawal reservations, explicit fee limits, in-flight recovery, node-to-ledger reconciliation. Use regtest end to end before a funded public test network.
4. **Derivatives risk service:** documented index/mark methodology with stale-feed halt, funding schedule, live exit orders, continuous liquidation independent of browser sessions, market maker accounts, price bands and exposure limits. Specify gap losses, insurance and default resolution; do not reuse the practice loss cap as a live risk model.
5. **Public test release:** multiple independent accounts, real test collateral only, deposit → trade → exit → withdrawal evidence, restart and outage tests, reconciled balances, limits and operational monitoring.
6. **Mainnet candidate:** independent security review, resolved findings, backed liquidity, key custody and recovery rehearsals, incident response, and the operator's jurisdiction/product obligations resolved. There is no mainnet switch in the practice lab.

The web interface can be hosted on Sites. LND and continuous risk workers require separately operated persistent services. Browser timers or a static website cannot operate those services reliably.

## Preserve the legacy pilot

`/legacy` retains the prior Testnet 4 spot UI. `/api/exchange`, the D1 `lazer-testnet4-v2` state, and `TESTNET_WALLET_SEED` are unchanged. No migration converts old dUSD or Testnet balances into derivatives collateral. Existing users must retain access to their withdrawals.

`lib/escrow.ts`, `lib/ethereum.ts`, and the [escrow guide](ESCROW.md) remain historical development tools with their own tests. They are not imported into the derivatives terminal.
