# Brinewatch

A Solana token safety scanner. Paste a mint address and get a plain safety report from live mainnet data, with a score and the reasons behind it.

## What it checks

- Mint authority: can new tokens still be created
- Freeze authority: can accounts be frozen
- Holder concentration: share held by the largest account and the top ten
- Liquidity: depth of the deepest DexScreener pair, plus price and 24 hour volume

Preset examples for USDC, BONK and wrapped SOL scan in one click. Invalid addresses, non mint accounts and RPC failures show a clear message instead of a broken page.

## How it works

Static site, plain HTML, CSS and JavaScript, no build step and no wallet connection. Reads come from the public Solana RPC at api.mainnet-beta.solana.com (getAccountInfo and getTokenLargestAccounts) and the DexScreener public API. Scoring lives in score.js and is covered by test/score.test.mjs.

Run locally with any static server, for example:

    python3 -m http.server 8000

Run the scoring tests with:

    node test/score.test.mjs

A high score means few warning signs were found. It is not a guarantee and not financial advice.
