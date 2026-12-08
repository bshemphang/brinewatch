import { createRequire } from "node:module";
import assert from "node:assert";
const require = createRequire(import.meta.url);
const { scoreToken, isValidMint } = require("../score.js");

// Clean token: renounced, spread out, deep liquidity.
let r = scoreToken({ mintAuthority: null, freezeAuthority: null, top1Percent: 4, top10Percent: 25, liquidityUsd: 500000 });
assert.equal(r.score, 100);
assert.equal(r.tone, "good");

// Issued token shape: both authorities kept, deep liquidity.
r = scoreToken({ mintAuthority: "x", freezeAuthority: "y", top1Percent: 10, top10Percent: 40, liquidityUsd: 9000000 });
assert.equal(r.score, 65);

// Risky shape: authorities kept, whale, no pair.
r = scoreToken({ mintAuthority: "x", freezeAuthority: "y", top1Percent: 70, top10Percent: 95, liquidityUsd: null });
assert.equal(r.score, 5);
assert.equal(r.tone, "bad");

// Thin liquidity costs points, missing holder data costs points.
r = scoreToken({ mintAuthority: null, freezeAuthority: null, top1Percent: null, top10Percent: null, liquidityUsd: 500 });
assert.equal(r.score, 80);

// Real mints validate, junk does not.
assert.ok(isValidMint("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"));
assert.ok(isValidMint("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"));
assert.ok(isValidMint("So11111111111111111111111111111111111111112"));
assert.equal(isValidMint("hello"), false);
assert.equal(isValidMint("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1vEXTRA"), false);
assert.equal(isValidMint("0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl"), false);
assert.equal(isValidMint(""), false);

console.log("score tests passed");
