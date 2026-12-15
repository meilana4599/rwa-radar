/* RWA Radar — Superteam Earn Long Tail: Analytics, Data & Media (CoinGecko Data)
 * Static dashboard. All data comes from keyless public endpoints:
 *  - CoinGecko public API v3  (https://api.coingecko.com/api/v3)
 *  - GeckoTerminal API v2     (https://api.geckoterminal.com/api/v2)
 * No API key is used, stored, or sent. Data is cached in localStorage for 5 minutes
 * to stay well under the free rate limits. Attribution is shown on the page.
 */
(function () {
  'use strict';

  var CG = 'https://api.coingecko.com/api/v3';
  var GT = 'https://api.geckoterminal.com/api/v2';
  var CACHE_KEY = 'rwaRadarCacheV1';
  var CACHE_TTL_MS = 5 * 60 * 1000;
  var GAP_MS = 2000; // spacing between CoinGecko calls (free tier is ~10-30/min; stay slow)

  var CATS = {
    rwa:         { id: 'real-world-assets-rwa', perPage: 100, label: 'Real World Assets (RWA)' },
    stocks:      { id: 'xstocks-ecosystem', perPage: 50, label: 'BackedFi xStocks' },
    etf:         { id: 'tokenized-exchange-traded-funds-etfs', perPage: 25, label: 'Tokenized ETFs' },
    treasuries:  { id: 'tokenized-treasuries', perPage: 25, label: 'Tokenized Treasuries' },
    gold:        { id: 'tokenized-gold', perPage: 25, label: 'Tokenized Gold' },
    commodities: { id: 'tokenized-commodities', perPage: 25, label: 'Tokenized Commodities' }
  };

  var state = { all: [], byId: {}, loadedAt: null, rateLimited: false };
  var lastCallAt = 0;

  /* ---------- helpers ---------- */
  function $(s) { return document.querySelector(s); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function fmtUsd(n) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    var abs = Math.abs(n);
    if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    if (abs >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n.toFixed(2);
  }
  function fmtPrice(n) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    if (n >= 1000) return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 });
    if (n >= 1) return '$' + n.toFixed(2);
    if (n >= 0.01) return '$' + n.toFixed(4);
    return '$' + n.toFixed(6);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || isNaN(n)) return '<span>—</span>';
    var cls = n >= 0 ? 'pos' : 'neg';
    var sign = n >= 0 ? '+' : '';
    return '<span class="' + cls + '">' + sign + n.toFixed(2) + '%</span>';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- cached fetch with rate-limit spacing ---------- */
  function readCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return {};
      var c = JSON.parse(raw);
      if (Date.now() - c.ts > CACHE_TTL_MS) return {};
      return c.data || {};
    } catch (e) { return {}; }
  }
  function writeCache(data) {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: data })); } catch (e) {}
  }
  var cache = readCache();

  function fetchJson(url, spacing) {
    if (cache[url]) return Promise.resolve(cache[url]);
    var now = Date.now();
    var wait = Math.max(0, (spacing || GAP_MS) - (now - lastCallAt));
    return sleep(wait).then(function () {
      lastCallAt = Date.now();
      return fetch(url).then(function (res) {
        if (res.status === 429) {
          state.rateLimited = true;
          return sleep(20000).then(function () {
            return fetch(url).then(function (r2) {
              if (!r2.ok) throw new Error('HTTP ' + r2.status);
              return r2.json();
            });
          });
        }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      });
    }).then(function (json) {
      cache[url] = json;
      writeCache(cache);
      return json;
    });
  }

  function marketsUrl(cat, perPage) {
    return CG + '/coins/markets?vs_currency=usd&category=' + encodeURIComponent(cat) +
      '&order=market_cap_desc&per_page=' + perPage + '&page=1&sparkline=true&price_change_percentage=24h';
  }

  /* ---------- sparkline ---------- */
  function sparkline(prices, up) {
    if (!prices || prices.length < 2) return '<span class="muted">—</span>';
    var step = Math.max(1, Math.floor(prices.length / 48));
    var pts = [];
    for (var i = 0; i < prices.length; i += step) pts.push(prices[i]);
    if (pts[pts.length - 1] !== prices[prices.length - 1]) pts.push(prices[prices.length - 1]);
    var min = Math.min.apply(null, pts), max = Math.max.apply(null, pts);
    var range = (max - min) || 1;
    var w = 96, h = 28, pad = 2;
    var d = pts.map(function (p, i) {
      var x = pad + (i / (pts.length - 1)) * (w - pad * 2);
      var y = h - pad - ((p - min) / range) * (h - pad * 2);
      return (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
    var color = up === true ? '#4ade80' : up === false ? '#f87171' : '#93a1b5';
    return '<svg class="spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' +
      '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="1.5"/></svg>';
  }

  /* ---------- table rendering ---------- */
  function assetCell(c) {
    var img = c.image ? '<img src="' + esc(c.image) + '" alt="" loading="lazy" onerror="this.style.display=\'none\'">' : '';
    return '<span class="asset">' + img + '<span>' + esc(c.name) +
      ' <span class="sym">' + esc(c.symbol) + '</span></span></span>';
  }
  function rowHtml(c, i, withLiq) {
    var chg = c.price_change_percentage_24h;
    var cells = '<td>' + (i + 1) + '</td>' +
      '<td>' + assetCell(c) + '</td>' +
      '<td>' + fmtPrice(c.current_price) + '</td>' +
      '<td>' + fmtPct(chg) + '</td>' +
      '<td>' + fmtUsd(c.market_cap) + '</td>' +
      '<td>' + fmtUsd(c.total_volume) + '</td>';
    if (withLiq) cells += '<td data-liq="' + esc(c.id) + '">…</td>';
    cells += '<td>' + sparkline(c.sparkline_in_7d && c.sparkline_in_7d.price, chg >= 0) + '</td>';
    return '<tr>' + cells + '</tr>';
  }
  function renderTable(tbodySel, coins, withLiq) {
    var tb = document.querySelector(tbodySel);
    if (!coins || !coins.length) {
      tb.innerHTML = '<tr><td colspan="8" class="loading-cell">No data returned for this category.</td></tr>';
      return;
    }
    tb.innerHTML = coins.map(function (c, i) { return rowHtml(c, i, withLiq); }).join('');
  }
  function renderMovers(coins) {
    var valid = coins.filter(function (c) { return typeof c.price_change_percentage_24h === 'number'; });
    var gainers = valid.slice().sort(function (a, b) { return b.price_change_percentage_24h - a.price_change_percentage_24h; }).slice(0, 10);
    var losers = valid.slice().sort(function (a, b) { return a.price_change_percentage_24h - b.price_change_percentage_24h; }).slice(0, 10);
    function mini(list, sel) {
      var tb = document.querySelector(sel);
      tb.innerHTML = list.map(function (c) {
        return '<tr><td>' + assetCell(c) + '</td><td>' + fmtPrice(c.current_price) + '</td><td>' + fmtPct(c.price_change_percentage_24h) + '</td></tr>';
      }).join('');
    }
    mini(gainers, '#tblGainers tbody');
    mini(losers, '#tblLosers tbody');
    return gainers[0] || null;
  }

  /* ---------- Solana liquidity (GeckoTerminal pools) ---------- */
  function loadLiquidity(topStocks) {
    var targets = topStocks.slice(0, 8);
    var chain = Promise.resolve();
    targets.forEach(function (c) {
      chain = chain.then(function () {
        return fetchJson(CG + '/coins/' + encodeURIComponent(c.id) +
          '?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false', 900)
          .then(function (detail) {
            var mint = detail && detail.platforms && detail.platforms.solana;
            if (!mint) return null;
            return fetchJson(GT + '/networks/solana/tokens/' + mint + '/pools?page=1', 350);
          })
          .then(function (pools) {
            var cell = document.querySelector('[data-liq="' + c.id + '"]');
            if (!cell) return;
            if (!pools || !pools.data || !pools.data.length) { cell.textContent = '—'; return; }
            var liq = pools.data.slice(0, 5).reduce(function (s, p) {
              var r = parseFloat(p.attributes && p.attributes.reserve_in_usd);
              return s + (isNaN(r) ? 0 : r);
            }, 0);
            cell.textContent = liq > 0 ? fmtUsd(liq) : '—';
          })
          .catch(function () {
            var cell = document.querySelector('[data-liq="' + c.id + '"]');
            if (cell) cell.textContent = '—';
          });
      });
    });
    return chain;
  }

  /* ---------- compare view ---------- */
  function setupCompare() {
    var selA = $('#cmpA'), selB = $('#cmpB');
    var opts = state.all.map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.name) + ' (' + esc(c.symbol.toUpperCase()) + ')</option>';
    }).join('');
    selA.innerHTML = opts;
    selB.innerHTML = opts;
    // Default to the two flagship tokenized index stocks when available.
    var defA = state.byId['sp500-xstock'] ? 'sp500-xstock' : (state.all[0] && state.all[0].id);
    var defB = state.byId['nasdaq-xstock'] ? 'nasdaq-xstock' : (state.all[1] && state.all[1].id);
    if (defA && defB) {
      selA.value = defA;
      selB.value = defB;
      updateCompare();
    }
    selA.addEventListener('change', updateCompare);
    selB.addEventListener('change', updateCompare);
  }
  function chart7d(id) {
    return fetchJson(CG + '/coins/' + encodeURIComponent(id) + '/market_chart?vs_currency=usd&days=7', 900);
  }
  function updateCompare() {
    var idA = $('#cmpA').value, idB = $('#cmpB').value;
    var a = state.byId[idA], b = state.byId[idB];
    if (!a || !b || idA === idB) {
      $('#cmpChartNote').textContent = idA === idB ? 'Pick two different assets.' : 'Select two assets to compare.';
      return;
    }
    $('#cmpHeadA').textContent = a.name + ' (' + a.symbol.toUpperCase() + ')';
    $('#cmpHeadB').textContent = b.name + ' (' + b.symbol.toUpperCase() + ')';
    $('#cmpChartNote').textContent = 'Loading 7-day prices…';
    Promise.all([chart7d(idA), chart7d(idB)]).then(function (res) {
      var pa = res[0].prices || [], pb = res[1].prices || [];
      drawCompareChart(pa, pb, a, b);
      var chg7 = function (p) {
        if (p.length < 2) return null;
        return ((p[p.length - 1][1] - p[0][1]) / p[0][1]) * 100;
      };
      var rows = [
        ['Price (USD)', fmtPrice(a.current_price), fmtPrice(b.current_price)],
        ['24h change', fmtPct(a.price_change_percentage_24h), fmtPct(b.price_change_percentage_24h)],
        ['7d change', fmtPct(chg7(pa)), fmtPct(chg7(pb))],
        ['Market cap', fmtUsd(a.market_cap), fmtUsd(b.market_cap)],
        ['24h volume', fmtUsd(a.total_volume), fmtUsd(b.total_volume)],
        ['Circulating supply', a.circulating_supply != null ? Number(a.circulating_supply).toLocaleString('en-US') : '—',
          b.circulating_supply != null ? Number(b.circulating_supply).toLocaleString('en-US') : '—']
      ];
      $('#tblCompare tbody').innerHTML = rows.map(function (r) {
        return '<tr><td>' + esc(r[0]) + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>';
      }).join('');
      $('#cmpChartNote').textContent = 'Both series indexed to 100 at the start of the window · 7-day prices from CoinGecko.';
    }).catch(function () {
      $('#cmpChartNote').textContent = 'Could not load 7-day prices (rate limit or network error). Try Refresh.';
    });
  }
  function drawCompareChart(pa, pb, a, b) {
    var cv = $('#cmpChart');
    var ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    function idx(p) {
      if (!p.length) return [];
      var base = p[0][1];
      if (!base) return [];
      return p.map(function (pt) { return pt[1] / base * 100; });
    }
    var sa = idx(pa), sb = idx(pb);
    if (!sa.length || !sb.length) return;
    var all = sa.concat(sb);
    var min = Math.min.apply(null, all), max = Math.max.apply(null, all);
    var pad = (max - min) * 0.08 || 1;
    min -= pad; max += pad;
    function xy(i, n, v) {
      return [40 + (i / (n - 1)) * (W - 60), H - 30 - ((v - min) / (max - min)) * (H - 50)];
    }
    ctx.strokeStyle = '#232c42';
    ctx.fillStyle = '#93a1b5';
    ctx.font = '12px system-ui, sans-serif';
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach(function (f) {
      var y = H - 30 - f * (H - 50);
      ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(W - 20, y); ctx.stroke();
    });
    ctx.fillText(max.toFixed(1), 4, 14);
    ctx.fillText(min.toFixed(1), 4, H - 32);
    ctx.fillText('7d ago', 40, H - 10);
    ctx.fillText('now', W - 50, H - 10);
    function line(series, color) {
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
      series.forEach(function (v, i) {
        var p = xy(i, series.length, v);
        if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      });
      ctx.stroke();
    }
    line(sa, '#4ade80');
    line(sb, '#38bdf8');
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#4ade80'; ctx.fillText('— ' + a.symbol.toUpperCase(), 40, 20);
    ctx.fillStyle = '#38bdf8'; ctx.fillText('— ' + b.symbol.toUpperCase(), 170, 20);
  }

  /* ---------- status ---------- */
  function setStatus(msg, kind) {
    var el = $('#status');
    el.textContent = msg;
    el.className = 'status' + (kind ? ' ' + kind : '');
  }

  /* ---------- main load ---------- */
  function loadAll() {
    setStatus('Loading market data…');
    var jobs = [
      fetchJson(marketsUrl(CATS.rwa.id, CATS.rwa.perPage)),
      fetchJson(marketsUrl(CATS.stocks.id, CATS.stocks.perPage)),
      fetchJson(marketsUrl(CATS.etf.id, CATS.etf.perPage)),
      fetchJson(marketsUrl(CATS.treasuries.id, CATS.treasuries.perPage)),
      fetchJson(marketsUrl(CATS.gold.id, CATS.gold.perPage)),
      fetchJson(marketsUrl(CATS.commodities.id, CATS.commodities.perPage))
    ];
    return Promise.all(jobs.map(function (p) { return p.catch(function () { return null; }); }))
      .then(function (res) {
        var rwa = res[0] || [], stocks = res[1] || [];
        var etf = (res[2] || []).concat(res[3] || []);
        var gold = (res[4] || []).concat(res[5] || []);
        etf.sort(function (x, y) { return (y.market_cap || 0) - (x.market_cap || 0); });
        gold.sort(function (x, y) { return (y.market_cap || 0) - (x.market_cap || 0); });

        state.all = [];
        [rwa, stocks, etf, gold].forEach(function (list) {
          list.forEach(function (c) {
            if (!state.byId[c.id]) { state.byId[c.id] = c; state.all.push(c); }
          });
        });

        // Overview
        var mcap = rwa.reduce(function (s, c) { return s + (c.market_cap || 0); }, 0);
        var vol = rwa.reduce(function (s, c) { return s + (c.total_volume || 0); }, 0);
        $('#ovMcap').textContent = fmtUsd(mcap);
        $('#ovVol').textContent = fmtUsd(vol);
        $('#ovCount').textContent = state.all.length + ' assets';
        $('#ovVolSub').textContent = 'across ' + rwa.length + ' RWA coins in this view';

        renderTable('#tblStocks tbody', stocks, true);
        renderTable('#tblEtf tbody', etf, false);
        renderTable('#tblGold tbody', gold, false);
        var topGainer = renderMovers(state.all);
        if (topGainer) {
          $('#ovGainer').textContent = topGainer.name;
          var g = topGainer.price_change_percentage_24h;
          $('#ovGainerSub').textContent = (g >= 0 ? '+' : '') + g.toFixed(2) + '% in 24h';
          $('#ovGainer').className = 'card-value ' + (g >= 0 ? 'pos' : 'neg');
        }

        state.loadedAt = new Date();
        var stamp = state.loadedAt.toLocaleTimeString('en-GB');
        if (!state.all.length) {
          setStatus('Failed to load market data — check connection and Refresh.', 'err');
        } else {
          setStatus('Live · updated ' + stamp + (state.rateLimited ? ' · rate-limited once, retried' : ''), 'live');
        }
        $('#footUpdated').textContent = 'Last updated ' + state.loadedAt.toLocaleString('en-GB') +
          ' · Data: CoinGecko & GeckoTerminal public APIs (keyless).';
        setupCompare();
        if (stocks.length) loadLiquidity(stocks);
      })
      .catch(function (e) {
        setStatus('Failed to load market data: ' + e.message, 'err');
      });
  }

  /* ---------- tabs & refresh ---------- */
  document.querySelectorAll('.tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.tab').forEach(function (b) { b.classList.remove('active'); });
      document.querySelectorAll('.panel').forEach(function (p) { p.classList.remove('active'); });
      btn.classList.add('active');
      document.getElementById(btn.getAttribute('data-target')).classList.add('active');
    });
  });
  $('#refreshBtn').addEventListener('click', function () {
    try { localStorage.removeItem(CACHE_KEY); } catch (e) {}
    cache = {};
    state.rateLimited = false;
    loadAll();
  });

  loadAll();
})();
