# Lazer

A Bitcoin derivatives practice app and developer starter. Explore limit orders, satoshi margin, inverse profit and loss, and journal replay with Alice and Bob. Practice balances have no withdrawal value.

[Open Lazer](https://lazer.alx21.chatgpt.site/) · [Build specification](docs/DERIVATIVES.md) · [Verification workflow](https://github.com/agammann/lazer/actions/workflows/verify.yml)

Why do two 5% moves produce different results? In the [fictional 100-contract example](tests/derivatives.test.mjs#L7-L12), Alice opens a long at $60,000 with 2× leverage. A 5% rise earns **7,936 practice sats**. A 5% fall costs **8,771 practice sats**. Bob takes the opposite side.

Lazer 1.0.8 protects saved practice journals during import and recovery. It still replays large, indented journals from v1.0.5. Download the [latest published source release](https://github.com/agammann/lazer/releases/latest).

**Lazer includes a solo practice terminal, server-saved shared test rooms, and reproducible local protocol harnesses.** Shared rooms let two signed-in people trade as Alice and Bob. All derivatives balances are practice sats and cannot be withdrawn.

## Trade with another person

[Open shared test rooms](https://lazer.alx21.chatgpt.site/market). Sign in, choose **Open my room**, and give your room code to a second person. They sign in separately and choose **Join as Bob**. Orders, balances and the room journal are saved on the server. Read the [shared-room walkthrough](docs/SHARED-MARKET.md).

Production sign-in, synchronization between two sessions of one account, sign-out, cancellation and reload were verified on October 2, 2026. Trading between two distinct production accounts remains unverified; see the [tested scope](docs/VERIFICATION.md#production-sign-in-and-native-webmcp-follow-up).

## Try the solo derivatives lab

In a fresh tab, choose **Run sample & open Journal** to match the first two orders below and see both events. The sample leaves the position open for step 3. It’s available only before this tab has a saved journal.

To place the orders yourself, start at step 1.

1. As Alice, place a **Long** at $60,000 with 100 contracts and 2× leverage.
2. Switch to Bob and place a **Short** with the same values. Each trader reserves 83,334 practice sats.
3. Press **Price +5%**. At $63,000, Alice gains 7,936 sats and Bob loses 7,936 sats.
4. Open **Positions** and press **Settle both sides** to realize the result and release unused margin.
5. Open **Journal** and choose **Export journal**. To start over, choose **Verify backup & restart**, select the downloaded file and confirm. Use **Import & replay** to restore a journal. Export first if you need to keep the current session. See [journal recovery and size limits](docs/DERIVATIVES.md) for commands-only backups and read-only recovery.

The order book uses price then time priority and prevents same-trader matches. Margin and P&L calculations use integer arithmetic. The journal and active trader survive reloads within the same tab. Closing the tab can discard the session; export a journal to preserve it.

The scenario mechanism settles both sides of a pair together. It does not model a production perpetual market's funding payments, independent close orders, insurance fund, or continuous liquidation process.

## What works today

| Component | Verified behavior | Current limit |
| :--- | :--- | :--- |
| Derivatives lab | Limit orders, partial fills, reserved margin, inverse P&L, bilateral settlement, liquidation scenarios, journal replay | Local practice balances and scenario prices |
| Shared test rooms | Signed-in roles, durable orders/balances, revision checks, idempotent commands, restart recovery | Two-person scenarios with practice sats; creator controls test prices |
| Lightning | Bitcoin Core 31.1 + LND 0.21.3: 100,000 sat payment and 15,000 sat return, both settled | Separate local regtest harness; not wired to trading accounts |
| Legacy pilot | Public Testnet 4 deposit, spot trade against simulated USD, withdrawal to Bitcoin Core | Preserved at `/legacy`; separate ledger and wallet |

See [Lightning payment evidence](docs/evidence/lightning-regtest.json) and the [verification guide](docs/VERIFICATION.md). The previous BTC/ETH escrow experiment is retained for reference; it is not the new product direction.

## Run locally

Use Node.js 24.19.0 (24.x) and npm 12.2.0. Download the [latest source release](https://github.com/agammann/lazer/releases/latest) or clone the repository:

```sh
git clone https://github.com/agammann/lazer.git
cd lazer
npm install --global npm@12.2.0
npm ci
npm run dev
```

Open the URL printed by the dev server. The derivatives lab needs no wallet seed or API keys. To use local shared rooms and the preserved Testnet wallet, run `npm run build` and `npm run setup:local` before starting the server. Read [local development](docs/DEVELOPMENT.md) for setup, stopped backups and recovery.

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser:local
npm run test:browser:shared
```

For actual local Lightning payment verification, install Bitcoin Core and LND, then follow [the regtest instructions](docs/DERIVATIVES.md#lightning-regtest-verification). No mainnet funds are needed.

## Existing Testnet funds

[Open the legacy Testnet wallet](https://lazer.alx21.chatgpt.site/legacy). Its signing seed, D1 ledger, deposit addresses, API, and withdrawal path are preserved. No existing balance is copied into the derivatives lab. The [legacy user guide](docs/USER-GUIDE.md) explains withdrawals.

## Build direction

Lazer will operate its own market, rather than execute trades through LN Markets. Server-saved practice rooms are now implemented. The next milestone connects verified Lightning collateral to the market, with deposit reconciliation, withdrawal reservations, price feeds, and settlement workers. See the [implementation sequence and release criteria](docs/DERIVATIVES.md#implementation-sequence).

The intended additions are clear risk previews, a replayable trading journal, and Lightning payments with explicit fees and settlement status. The repository makes no claim to better liquidity, execution speed, or mainnet readiness than an existing venue.

| Guide | Purpose |
| :--- | :--- |
| [Derivatives specification](docs/DERIVATIVES.md) | Product, contracts, funding packages, integration sequence, test harness |
| [Development](docs/DEVELOPMENT.md) | Runtime and legacy configuration |
| [Deployment](docs/DEPLOYMENT.md) | Public hosting and legacy wallet operations |
| [Verification](docs/VERIFICATION.md) | Checks and recorded evidence |
| [Legacy architecture](docs/ARCHITECTURE.md) | Existing Testnet spot book and custody limits |
| [Contributing](CONTRIBUTING.md) | Validation and secret handling |
| [Release and support](docs/RELEASE.md) | Source checksums, upgrades, recovery and bug reports |

Lazer is independently developed and is not affiliated with [LN Markets](https://lnmarkets.com/) or Jane Street. LN Markets is a product reference; no LN Markets private API, account, or execution service is connected.

## License

Lazer is available under the [MIT license](LICENSE). Retain the bundled upstream license notices when redistributing it.
