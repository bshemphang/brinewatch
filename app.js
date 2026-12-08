(function () {
  var RPCS = ["https://solana-rpc.publicnode.com", "https://solana.api.onfinality.io/public", "https://api.mainnet-beta.solana.com"];
  var form = document.getElementById("scan-form");
  var input = document.getElementById("mint");
  var button = document.getElementById("scan-btn");
  var errorBox = document.getElementById("error");
  var report = document.getElementById("report");

  var icons = {
    pass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    warn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v10"/><path d="M12 19h.01"/></svg>',
    fail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>'
  };

  function rpc(method, params) {
    var attempt = function (i) {
      return fetch(RPCS[i], {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: method, params: params })
      }).then(function (res) {
        if (!res.ok) throw new Error("RPC returned " + res.status);
        return res.json();
      }).then(function (json) {
        if (json.error) throw new Error(json.error.message || "RPC error");
        return json.result;
      }).catch(function (err) {
        if (i + 1 < RPCS.length) return attempt(i + 1);
        throw err;
      });
    };
    return attempt(0);
  }

  // Largest accounts first, RugCheck holder data as a fallback when the
  // public RPC rate limits that call. Returns [{address, pct}].
  function largestHolders(mint, supplyRaw) {
    function fromRpc(attempt) {
      return rpc("getTokenLargestAccounts", [mint]).then(function (result) {
        var supply = Number(supplyRaw);
        return (result.value || []).map(function (h) {
          return { address: h.address, pct: supply > 0 ? (Number(h.amount) / supply) * 100 : 0 };
        });
      }).catch(function (err) {
        if (attempt < 2) {
          return new Promise(function (resolve) { setTimeout(resolve, 1600); })
            .then(function () { return fromRpc(attempt + 1); });
        }
        throw err;
      });
    }
    return fromRpc(1).catch(function () {
      return fetch("https://api.rugcheck.xyz/v1/tokens/" + mint + "/report")
        .then(function (res) { return res.ok ? res.json() : {}; })
        .then(function (json) {
          return (json.topHolders || []).map(function (h) {
            return { address: h.address, pct: h.pct };
          });
        })
        .catch(function () { return []; });
    });
  }

  function dexPairs(mint) {
    return fetch("https://api.dexscreener.com/latest/dex/tokens/" + mint)
      .then(function (res) { return res.ok ? res.json() : { pairs: [] }; })
      .then(function (json) {
        return (json.pairs || []).filter(function (p) { return p.chainId === "solana"; });
      })
      .catch(function () { return []; });
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function fmtSupply(raw, decimals) {
    var value = Number(raw) / Math.pow(10, decimals);
    if (!isFinite(value)) return raw;
    return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
  }

  function short(addr) {
    return addr ? addr.slice(0, 6) + "..." + addr.slice(-6) : "None";
  }

  function factRow(term, value) {
    return "<div><dt>" + term + "</dt><dd>" + value + "</dd></div>";
  }

  function render(mint, mintInfo, holders, pairs) {
    var supplyRaw = mintInfo.supply;
    var decimals = mintInfo.decimals;
    var percents = holders.map(function (h) { return h.pct; });
    var top1 = percents.length ? percents[0] : null;
    var top10 = percents.length ? percents.slice(0, 10).reduce(function (a, b) { return a + b; }, 0) : null;

    var best = null;
    pairs.forEach(function (p) {
      var liq = p.liquidity && p.liquidity.usd ? p.liquidity.usd : 0;
      if (!best || liq > (best.liquidity && best.liquidity.usd ? best.liquidity.usd : 0)) best = p;
    });
    var liquidity = best && best.liquidity ? best.liquidity.usd : null;

    var result = window.Brinewatch.scoreToken({
      mintAuthority: mintInfo.mintAuthority,
      freezeAuthority: mintInfo.freezeAuthority,
      top1Percent: top1,
      top10Percent: top10,
      liquidityUsd: liquidity
    });

    var symbol = best && best.baseToken && best.baseToken.address === mint ? best.baseToken.symbol : null;
    document.getElementById("token-label").textContent = symbol ? symbol + " safety score" : "Safety score";
    document.getElementById("verdict-title").textContent = result.verdict;
    document.getElementById("verdict-sub").textContent =
      "Based on mint authority, freeze authority, holder concentration and liquidity, read from mainnet just now.";
    document.getElementById("mint-line").textContent = mint;

    // The verdict reveal: ring sweeps while the number counts up.
    var ring = document.getElementById("ring-fg");
    var num = document.getElementById("score-num");
    ring.className.baseVal = "ring-fg " + result.tone;
    ring.style.strokeDashoffset = "326.7";
    var start = null;
    function tick(ts) {
      if (!start) start = ts;
      var t = Math.min((ts - start) / 1100, 1);
      var eased = 1 - Math.pow(1 - t, 3);
      num.textContent = Math.round(result.score * eased);
      ring.style.strokeDashoffset = String(326.7 * (1 - (result.score / 100) * eased));
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    document.getElementById("checks").innerHTML = result.checks.map(function (c) {
      return '<li><span class="check-icon ' + c.status + '">' + icons[c.status] + '</span>' +
        '<span><span class="check-title">' + c.title + '</span>' +
        '<div class="check-detail">' + c.detail + "</div></span></li>";
    }).join("");

    document.getElementById("facts").innerHTML =
      factRow("Mint authority", mintInfo.mintAuthority ? short(mintInfo.mintAuthority) : "Renounced") +
      factRow("Freeze authority", mintInfo.freezeAuthority ? short(mintInfo.freezeAuthority) : "Renounced") +
      factRow("Decimals", String(decimals)) +
      factRow("Total supply", fmtSupply(supplyRaw, decimals)) +
      factRow("Largest account", top1 == null ? "Unknown" : top1.toFixed(2) + "% of supply") +
      factRow("Top ten accounts", top10 == null ? "Unknown" : top10.toFixed(2) + "% of supply");

    if (best) {
      var price = best.priceUsd ? "$" + Number(best.priceUsd).toPrecision(4) : "Unknown";
      var volume = best.volume && best.volume.h24 != null ? window.Brinewatch.money(best.volume.h24) : "Unknown";
      var change = best.priceChange && best.priceChange.h24 != null
        ? (best.priceChange.h24 >= 0 ? "+" : "") + best.priceChange.h24.toFixed(1) + "%" : "Unknown";
      document.getElementById("market").innerHTML =
        factRow("Price", price) +
        factRow("Liquidity, deepest pair", liquidity == null ? "Unknown" : window.Brinewatch.money(liquidity)) +
        factRow("Volume, 24 hours", volume) +
        factRow("Price change, 24 hours", change) +
        factRow("Pairs found", String(pairs.length)) +
        factRow("Deepest pair venue", best.dexId || "Unknown");
      document.getElementById("market-note").textContent = best.url ? "" : "";
      if (best.url) {
        document.getElementById("market-note").innerHTML =
          'Pair details on <a href="' + best.url + '" target="_blank" rel="noopener">DexScreener</a>.';
      }
    } else {
      document.getElementById("market").innerHTML = factRow("Pairs found", "0");
      document.getElementById("market-note").textContent =
        "No Solana trading pair was found on DexScreener for this mint.";
    }

    var bars = document.getElementById("holder-bars");
    if (!holders.length) {
      bars.innerHTML = '<p class="muted small">Largest accounts could not be read for this mint.</p>';
    } else {
      bars.innerHTML = holders.slice(0, 10).map(function (h, i) {
        var pct = percents[i];
        return '<div class="holder-row"><span class="holder-addr" title="' + h.address + '">' + short(h.address) + "</span>" +
          '<span class="bar"><span style="width:' + Math.min(pct, 100).toFixed(2) + '%"></span></span>' +
          '<span class="holder-pct">' + pct.toFixed(2) + "%</span></div>";
      }).join("");
    }

    report.hidden = false;
    report.classList.remove("reveal");
    void report.offsetWidth;
    report.classList.add("reveal");
    report.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function scan(mint) {
    errorBox.hidden = true;
    if (!window.Brinewatch.isValidMint(mint)) {
      showError("That does not look like a Solana mint address. A mint is 32 to 44 base58 characters, with no spaces. Check for a copied extra character and try again.");
      return;
    }
    button.disabled = true;
    button.textContent = "Scanning...";
    var mintData = rpc("getAccountInfo", [mint, { encoding: "jsonParsed" }])
      .then(function (result) {
        var account = result && result.value;
        if (!account) return { missing: true };
        var parsed = account.data && account.data.parsed;
        if (!parsed || parsed.type !== "mint") return { notMint: true };
        return largestHolders(mint, parsed.info.supply).then(function (holders) {
          return { info: parsed.info, holders: holders };
        });
      })
      .catch(function () {
        // Some networks block every public RPC. RugCheck reads the same
        // mint account, so the report can still be built from its data.
        return fetch("https://api.rugcheck.xyz/v1/tokens/" + mint + "/report")
          .then(function (res) {
            if (!res.ok) throw new Error("RugCheck returned " + res.status);
            return res.json();
          })
          .then(function (json) {
            if (!json.token) return { missing: true };
            return {
              info: {
                mintAuthority: json.mintAuthority || null,
                freezeAuthority: json.freezeAuthority || null,
                supply: String(json.token.supply),
                decimals: json.token.decimals
              },
              holders: (json.topHolders || []).map(function (h) {
                return { address: h.address, pct: h.pct };
              })
            };
          });
      });
    Promise.all([mintData, dexPairs(mint)]).then(function (parts) {
      if (parts[0].missing) {
        showError("No account exists at that address on Solana mainnet. It may be a wallet address, a transaction signature, or a mint from another network.");
        return;
      }
      if (parts[0].notMint) {
        showError("That address exists, but it is not a token mint. Paste the mint address from the token page, not a wallet or pool address.");
        return;
      }
      render(mint, parts[0].info, parts[0].holders, parts[1]);
    }).catch(function (err) {
      showError("The scan could not reach Solana mainnet just now (" + err.message + "). Public RPC can rate limit. Wait a few seconds and scan again.");
    }).finally(function () {
      button.disabled = false;
      button.textContent = "Scan token";
    });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    scan(input.value.trim());
  });

  document.querySelectorAll(".presets button").forEach(function (btn) {
    btn.addEventListener("click", function () {
      input.value = btn.getAttribute("data-mint");
      scan(input.value);
    });
  });

  var fromUrl = new URLSearchParams(location.search).get("mint");
  if (fromUrl) {
    input.value = fromUrl.trim();
    scan(input.value);
  }
})();
