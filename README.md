# RWA Radar — Tokenized Real-World Assets on Solana

**Superteam Earn — Long Tail: Analytics, Data & Media with CoinGecko Data** (hackathon track)

RWA Radar is a static web dashboard that tracks tokenized stocks, ETFs, treasuries
and commodities on Solana: live prices, Solana pool liquidity, 24h movers, and a
side-by-side comparison view with a 7-day indexed price chart.

- **Live demo:** _(add the deployed URL here after pushing to GitHub Pages — see “Deploy” below)_
- **Track:** Analytics, Data & Media with CoinGecko Data — this project enters **only**
  this track.
- **Built by:** Veno Meilana ([@Venome](https://superteam.fun/earn/t/Venome)) for the
  Long Tail hackathon (deadline 15 Dec 2026, 23:59 UTC).

## What it does

- **Overview cards** — total RWA market cap and 24h volume (top 100 RWA coins),
  assets tracked, and the top 24h gainer.
- **Tokenized Stocks** — BackedFi xStocks (NVDA, AAPL, SPY, QQQ, TSLA…) with price,
  24h change, market cap, 24h volume, 7-day sparkline, and **Solana liquidity**
  (summed reserve of the token's top Solana pools, via GeckoTerminal).
- **ETFs & Treasuries** — tokenized ETFs plus tokenized US Treasuries / T-Bills.
- **Gold & Commodities** — tokenized gold (PAXG, XAUT…) and tokenized commodities.
- **24h Movers** — top 10 gainers and top 10 losers across all tracked RWA.
- **Compare** — pick any two assets; see price, 24h/7d change, market cap, volume
  and supply side by side, plus a 7-day price chart indexed to 100 so each asset
  acts as the other's reference.

## Data sources (attribution)

- Market data by **[CoinGecko](https://www.coingecko.com/)** — public API v3,
  keyless endpoints: `coins/markets` (categories), `coins/{id}` (Solana contract
  addresses), `coins/{id}/market_chart` (7-day prices).
- On-chain pool data by **[GeckoTerminal](https://www.geckoterminal.com/)** —
  public API v2, keyless: `networks/solana/tokens/{mint}/pools` (liquidity +
  24h pool volume).
- Attribution is also shown on the page itself (header bar and footer).
- Prices are indicative and may lag the underlying reference asset. Not financial advice.

## Setup (no key needed)

This is a static site — no build step, no backend, no dependencies.

```bash
# serve locally (any static server works)
python3 -m http.server 8137
# open http://127.0.0.1:8137/
```

Or open `index.html` directly in a browser (note: `fetch` to the APIs needs
`http(s)://` — opening via `file://` may be blocked by CORS in some browsers,
so serving over HTTP is recommended).

### API keys

**None required.** Every call uses keyless public endpoints. `.env.example` is
included only to document this — there is intentionally nothing to fill in.
If CoinGecko rate limits the shared demo key in the future, an optional
`COINGECKO_API_KEY` could be wired in, but this build deliberately does not
use one.

## How it stays under the free rate limits

- Requests are spaced ~2s apart and the full data set is cached in
  `localStorage` for 5 minutes (repeat visits are instant).
- On HTTP 429 the client waits 20s and retries once; if a category still fails,
  that panel shows “No data returned” instead of breaking the page.
- Solana liquidity is loaded lazily for the top 8 stocks only, after the main
  tables render.

## Deploy

```bash
git push origin main   # repo: github.com/<your-username>/rwa-radar
# then enable GitHub Pages: repo Settings → Pages → Deploy from branch → main → /(root)
```

The live demo URL is then `https://<your-username>.github.io/rwa-radar/`.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Page structure, tabs, tables, compare panel |
| `styles.css` | Dark dashboard theme, responsive |
| `app.js` | All data fetching, rendering, sparklines, compare chart |
| `.env.example` | Documents that no API key is needed |
| `shots/` | Verification screenshots (not part of the submission) |

## Demo video

`demo/rwa-radar-demo.mp4` (≤ 3 min) — a narrated walkthrough of the live
dashboard: overview, tokenized stocks with Solana liquidity, 24h movers, and
the compare view. Recorded from the running site.
