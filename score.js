// Safety scoring, shared by the page and the tests.
// Score runs 0 to 100, higher means fewer warning signs found.
(function (root) {
  function scoreToken(facts) {
    var score = 100;
    var checks = [];

    function add(status, title, detail, points) {
      checks.push({ status: status, title: title, detail: detail });
      score -= points;
    }

    if (facts.mintAuthority) {
      add("warn", "Mint authority is still active",
        "Whoever holds this key can create more tokens at any time. That is normal for some issued tokens like USDC, and a red flag for a meme coin that claims a fixed supply.", 20);
    } else {
      add("pass", "Mint authority is renounced",
        "No one can create more of this token. The supply you see is the supply there will be.", 0);
    }

    if (facts.freezeAuthority) {
      add("warn", "Freeze authority is still active",
        "Whoever holds this key can freeze token accounts, which can stop people selling. Regulated issuers keep this on purpose. Anonymous teams rarely need it.", 15);
    } else {
      add("pass", "Freeze authority is renounced",
        "No one can freeze your account or block a sale from the mint side.", 0);
    }

    var top1 = facts.top1Percent;
    if (top1 == null) {
      add("warn", "Holder data unavailable",
        "The largest accounts could not be read, so concentration is unknown.", 5);
    } else if (top1 > 50) {
      add("fail", "One account holds most of the supply",
        "The largest account holds " + top1.toFixed(1) + "% of all tokens. It may be a liquidity pool or a burn account, so check who it is before trusting this token.", 25);
    } else if (top1 > 30) {
      add("warn", "Supply is concentrated",
        "The largest account holds " + top1.toFixed(1) + "% of all tokens. A single seller could move the price hard.", 15);
    } else if (top1 > 20) {
      add("warn", "Largest holder is fairly big",
        "The largest account holds " + top1.toFixed(1) + "% of all tokens.", 8);
    } else {
      add("pass", "No single holder dominates",
        "The largest account holds " + top1.toFixed(1) + "% of all tokens.", 0);
    }

    var top10 = facts.top10Percent;
    if (top10 != null && top10 > 80) {
      add("fail", "Top ten accounts hold almost everything",
        "Together they hold " + top10.toFixed(1) + "% of supply. Pools and exchange wallets can inflate this, but there is little left in public hands.", 15);
    } else if (top10 != null && top10 > 60) {
      add("warn", "Top ten accounts hold most of the supply",
        "Together they hold " + top10.toFixed(1) + "% of supply.", 8);
    } else if (top10 != null) {
      add("pass", "Supply is spread out",
        "The top ten accounts together hold " + top10.toFixed(1) + "% of supply.", 0);
    }

    var liq = facts.liquidityUsd;
    if (liq == null) {
      add("fail", "No trading pair found",
        "DexScreener shows no Solana pair for this mint. You may not be able to sell it anywhere.", 20);
    } else if (liq < 1000) {
      add("fail", "Liquidity is tiny",
        "The deepest pair holds about " + money(liq) + ". Even a small sale could crash the price or fail.", 15);
    } else if (liq < 10000) {
      add("warn", "Liquidity is thin",
        "The deepest pair holds about " + money(liq) + ". Expect heavy slippage on anything but small trades.", 8);
    } else if (liq < 50000) {
      add("warn", "Liquidity is modest",
        "The deepest pair holds about " + money(liq) + ". Fine for small trades, thin for large ones.", 3);
    } else {
      add("pass", "Liquidity looks healthy",
        "The deepest pair holds about " + money(liq) + ".", 0);
    }

    if (score < 0) score = 0;
    var verdict, tone;
    if (score >= 80) { verdict = "Few warning signs"; tone = "good"; }
    else if (score >= 55) { verdict = "Proceed with care"; tone = "warn"; }
    else if (score >= 35) { verdict = "High risk"; tone = "bad"; }
    else { verdict = "Avoid unless you know the team"; tone = "bad"; }

    return { score: score, verdict: verdict, tone: tone, checks: checks };
  }

  function money(n) {
    if (n >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
    if (n >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
    if (n >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
    return "$" + n.toFixed(0);
  }

  // Base58 decode, returns byte length or -1 when invalid.
  function base58Length(text) {
    var alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    var bytes = [0];
    for (var i = 0; i < text.length; i++) {
      var value = alphabet.indexOf(text[i]);
      if (value < 0) return -1;
      var carry = value;
      for (var j = 0; j < bytes.length; j++) {
        carry += bytes[j] * 58;
        bytes[j] = carry & 0xff;
        carry >>= 8;
      }
      while (carry > 0) { bytes.push(carry & 0xff); carry >>= 8; }
    }
    var leading = 0;
    while (leading < text.length && text[leading] === "1") leading++;
    return leading + (bytes.length === 1 && bytes[0] === 0 ? 0 : bytes.length);
  }

  function isValidMint(text) {
    if (!text || text.length < 32 || text.length > 44) return false;
    return base58Length(text) === 32;
  }

  var api = { scoreToken: scoreToken, isValidMint: isValidMint, money: money };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Brinewatch = api;
})(typeof window !== "undefined" ? window : globalThis);
