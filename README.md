# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/jzey805/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/jzey805/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: every protocol in the sealed DefiLlama snapshot that records no
token, ranked by what its launch would be worth — and what to do about it before it
happens. The dashboard shows the board, a detail view for each protocol with the
value broken down step by step, and the concrete steps to farm it.

## The model ("radar-2")

Implied value is an expected airdrop value, worked out from the snapshot's own
figures — never a prediction of whether or when a token is issued:

```
implied value = TVL × category multiple × 8% airdrop share × launch likelihood
                × growth multiplier × maturity multiplier
```

- **Category multiple** — what a protocol in that line of work is worth per dollar of
  TVL: Perpetuals/Derivatives/Options 1.0, Dexs/Lending/CDP/Collateral 0.9, Basis
  Trading 0.85, RWA/Restaking 0.8, Yield/Risk Curators/Allocator/Chain/Launchpad/
  Prediction 0.7, Payments/Insurance/Farm 0.6, Stablecoin 0.5, Bridge/Anchor BTC
  0.25, Liquid Staking/Liquid Restaking/Restaked BTC 0.2, CEX 0.1.
- **Launch likelihood** — starts at 50%, then moves with size (TVL ≥ $1B +15 points,
  ≥ $100M +10, ≥ $50M +5), age (≥ 2 years +10, ≥ 1 year +5, under 90 days −5) and
  seven-day growth (under −20% −15, over +10% +5); a wrapped or staked product of a
  token that already trades is cut to a quarter, a versioned pool to a half; clamped
  between 5% and 90%.
- **Growth multiplier** — 1 + the seven-day TVL change (clamped −50%…+100%) × 0.6.
- **Maturity multiplier** — 0.7 + up to 0.3 for up to three years tracked with no token.

The board ranks every pre-token protocol in the snapshot except exchanges (a CEX is
not a protocol a reader can farm), versioned pools (a pool of another protocol, whose
token would be its parent's) and wrapped, staked or bridged products (their token
already trades — WBTC is Bitcoin on Ethereum — so they are not waiting on a launch
of their own). That is 197 rows, including all 40 of the snapshot's watchlist. The
24 protocols that already trade are kept apart in a Live tab, where the board shows
the market's own value — never a model's.

Each farm plan has 7 steps with a real cost and time: a fresh wallet, a deposit sized
to the protocol ($250 / $150 / $100 / $50 by TVL), a weekly qualifying action, a
holding period by age (60 / 45 / 30 days), a points-page check, a farm log, and a
risk step that names the category's own way to lose money.

## Run it

```sh
node main.ts --input <path to snapshot.json>
# writes board.json, data.js, dashboard/, screenshots/ and dossier.json into ./out
```

`main.ts` reads the snapshot the kit ships (`input/snapshot.json` — DefiLlama's
public protocol list, fetched 2026-11-14, 758 protocols, 40 on the watchlist),
builds the board, and writes the dashboard. The dashboard is static and makes no
network calls: open `out/dashboard/index.html` after a build, or serve the output
folder:

```sh
node serve.ts 8123 out
# http://127.0.0.1:8123/dashboard/index.html
```

## Files

- `main.ts` — builds the board from the snapshot and writes the submission output.
- `lib/model.ts` — the radar-2 model: scoring, likelihood, farm plans, live rows.
- `dashboard/` — the static dashboard (index.html, app.css, app.js). All data
  arrives through `data.js` at the output root; the page re-derives every number
  it shows from that file, and the detail view recomputes the implied value in the
  browser so the figure on screen is never taken on trust.
- `vendor/makefun-board.ts` — the kit's dossier writer, byte-identical to the
  scorer's copy.
- `screenshots/` — board, detail view, filtered view (1280×800 JPEG).
- `tools/` — local-only: `capture.mjs` (screenshots), `check-board.mjs` (gate
  checks on board.json), `smoke.mjs` (headless browser smoke test).
- `serve.ts` — tiny static server for local testing only.

## License

MIT — see LICENSE.
