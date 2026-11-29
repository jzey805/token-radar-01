// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, a filterable table, a per-protocol detail view with the
// model's own inputs and the protocol's farm plan, and the live-token view. No network:
// every byte it shows is in data.js.
//
// The model below is the same derivation main.ts writes to board.json: category, chains,
// TVL, seven-day change and age decide the value, the likelihood and every farm step. No
// name is special-cased. The page recomputes a row from the snapshot figures and checks
// the number board.json carries, so the page's code and the board's data are visibly the
// same arithmetic.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('board');
  if (!DATA || !app) return;

  var MODEL = DATA.model;
  var VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
  function hasWord(name, word) { return new RegExp('\\b' + word + '\\b', 'i').test(name); }
  function isPreToken(p) { return p.mcap_usd === null && p.gecko_id === null && p.symbol === null; }
  function isWrappedProduct(p) {
    var cat = p.category || '';
    if (cat === 'Bridge' || cat === 'Canonical Bridge' || cat === 'Cross Chain Bridge' ||
        cat === 'Liquid Staking' || cat === 'Liquid Restaking' || cat === 'Restaked BTC') return true;
    return hasWord(p.name, 'wrapped') || hasWord(p.name, 'staked') || hasWord(p.name, 'staking');
  }
  function categoryMultiple(category) {
    var c = (category || '').toLowerCase();
    if (c.indexOf('liquid restaking') >= 0 || c.indexOf('liquid staking') >= 0 || c.indexOf('restaked btc') >= 0) return 0.2;
    if (c.indexOf('interest rate derivative') >= 0) return 0.8;
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 1.0;
    if (c.indexOf('dex') >= 0) return 0.9;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0 || c.indexOf('uncollateralized') >= 0) return 0.9;
    if (c.indexOf('basis trad') >= 0) return 0.85;
    if (c.indexOf('rwa') >= 0 || c.indexOf('reserve currency') >= 0) return 0.8;
    if (c.indexOf('restak') >= 0) return 0.8;
    if (c.indexOf('yield') >= 0) return 0.7;
    if (c.indexOf('risk curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('liquidity manager') >= 0) return 0.7;
    if (c === 'chain' || c.indexOf('decentralized btc') >= 0) return 0.7;
    if (c.indexOf('launchpad') >= 0 || c.indexOf('prediction') >= 0) return 0.7;
    if (c.indexOf('payment') >= 0 || c.indexOf('insurance') >= 0 || c.indexOf('farm') >= 0) return 0.6;
    if (c.indexOf('stablecoin') >= 0) return 0.5;
    if (c.indexOf('bridge') >= 0 || c.indexOf('anchor btc') >= 0) return 0.25;
    if (c.indexOf('cex') >= 0) return 0.1;
    return 0.5;
  }
  function likelihood(p) {
    var l = 0.5;
    if (p.tvl_usd >= 1e9) l += 0.15;
    else if (p.tvl_usd >= 1e8) l += 0.10;
    else if (p.tvl_usd >= 5e7) l += 0.05;
    var age = p.age_days;
    if (age !== null && age !== undefined) {
      if (age >= 730) l += 0.10;
      else if (age >= 365) l += 0.05;
      else if (age < 90) l -= 0.05;
    }
    var chg = (p.change_7d === null || p.change_7d === undefined) ? 0 : p.change_7d;
    if (chg < -20) l -= 0.15;
    else if (chg > 10) l += 0.05;
    if (isWrappedProduct(p)) l *= 0.25;
    if (VERSIONED.test(p.name)) l *= 0.5;
    return Math.min(0.9, Math.max(0.05, Math.round(l * 100) / 100));
  }
  function impliedOf(row) {
    var growth = Math.min(MODEL.growth_cap, Math.max(MODEL.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * MODEL.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? MODEL.unknown_age_days : row.age_days;
    var maturity = MODEL.maturity_floor + (Math.min(Math.max(age, 0), MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
    var fdv = row.tvl_usd * categoryMultiple(row.category);
    return Math.max(1, Math.round(fdv * MODEL.airdrop_share * likelihood(row) * growthMult * maturity));
  }

  // ---- farm plans: the same derivation board.json carries ----
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function gasFor(chain) {
    var c = chain.toLowerCase();
    if (c.indexOf('ethereum') >= 0) return 'about $4 to $12 of gas';
    if (c.indexOf('solana') >= 0) return 'about $0.01 of fees';
    if (c.indexOf('arbitrum') >= 0 || c.indexOf('optimism') >= 0 || c.indexOf('base') >= 0 || c.indexOf('polygon') >= 0 || c.indexOf('blast') >= 0 || c.indexOf('mode') >= 0 || c.indexOf('scroll') >= 0 || c.indexOf('zksync') >= 0 || c.indexOf('linea') >= 0) return 'about $0.10 to $1 of gas';
    if (c.indexOf('bitcoin') >= 0) return 'about $2 to $5 of fees';
    if (c.indexOf('binance') >= 0 || c.indexOf('bsc') >= 0) return 'about $0.20 to $1 of gas';
    if (c.indexOf('tron') >= 0) return 'about $1 of fees';
    return 'about $1 to $3 of gas';
  }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Stake $' + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('liquidity manager') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0 || c.indexOf('reserve currency') >= 0) return 'Mint $' + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('payment') >= 0 || c.indexOf('card') >= 0) return 'Spend $' + capital + ' through ' + name + ' on ' + chain + ' and keep the account active.';
    if (c.indexOf('chain') >= 0) return 'Use $' + capital + " of the chain's native asset in " + name + "'s apps on " + chain + '.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function riskFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Impermanent loss: if the pool\u2019s two assets move apart, the position can come back worth less than holding them.';
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Liquidation: if the collateral falls faster than the loan is repaid, the position can be sold off.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Leverage: a small move against the hedge can wipe out the margin, so keep the position small.';
    if (c.indexOf('bridge') >= 0) return 'Bridge risk: the bridged funds sit in the bridge\u2019s contracts until they arrive, so never bridge more than the farm needs.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Slashing and lock-up: staked assets can be cut for misbehaviour and can take days to unstake.';
    return 'Smart-contract risk: the position sits in the protocol\u2019s contracts, so never farm with money you cannot lose.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + ' Hold the position and check the protocol\u2019s own page.';
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var gas = gasFor(chain);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'nothing but the wallet', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: gas + ' a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: 'Before you withdraw, open the protocol\u2019s own points or rewards page and claim only from the link it publishes.', cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' },
      { text: 'Risks: ' + riskFor(p), cost: 'the position itself is at risk', time: 'read before you deposit' }
    ].map(stepText);
  }

  // ---- formatting ----
  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // ---- state (hash-driven, so a screenshot is a link) ----
  var state = { q: '', category: 'all', chain: 'all', scope: 'all', minTvl: 0, tab: 'board', sort: 'implied', dir: -1, selected: null };
  // The watchlist is the snapshot's own list of slugs, carried in data.js: the page must
  // not rebuild it from a rule, because the rule needs the parent-protocol record the
  // snapshot does not carry.
  var WATCHLIST = {};
  (DATA.watchlist || []).forEach(function (s) { WATCHLIST[s] = true; });
  function onWatchlist(r) { return !!WATCHLIST[r.slug]; }
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('scope')) state.scope = params.get('scope');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('sort')) state.sort = params.get('sort');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('tvl')) state.minTvl = Number(params.get('tvl')) || 0;
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.scope !== 'all') params.set('scope', state.scope);
    if (state.tab !== 'board') params.set('tab', state.tab);
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.minTvl) params.set('tvl', String(state.minTvl));
    if (state.selected) params.set('p', state.selected);
    var s = params.toString();
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', s ? '#' + s : window.location.pathname + window.location.search);
    }
  }

  // ---- filtering and sorting ----
  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.scope === 'watchlist' && !onWatchlist(r)) return false;
      if (state.scope === 'early' && onWatchlist(r)) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.minTvl && r.tvl_usd < state.minTvl) return false;
      if (q && (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0)) return false;
      return true;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    var dir = state.dir;
    return list.slice().sort(function (a, b) {
      var va, vb;
      if (key === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (key === 'growth') { va = a.change_7d === null ? -999 : a.change_7d; vb = b.change_7d === null ? -999 : b.change_7d; }
      else if (key === 'age') { va = a.age_days === null ? -1 : a.age_days; vb = b.age_days === null ? -1 : b.age_days; }
      else if (key === 'likelihood') { va = a.likelihood; vb = b.likelihood; }
      else if (key === 'name') { return dir * (a.name < b.name ? -1 : a.name > b.name ? 1 : 0); }
      else { va = a.implied_value_usd; vb = b.implied_value_usd; }
      return dir * (va - vb) || (a.rank - b.rank);
    });
  }
  function selectedRow() {
    if (!state.selected) return null;
    for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === state.selected) return DATA.rows[i];
    return null;
  }

  // ---- rendering ----
  function header() {
    var pre = DATA.rows.length;
    return el('div', { class: 'wrap' },
      el('h1', null, 'TOKEN ', el('span', { class: 'accent', text: 'RADAR' })),
      el('p', { class: 'sub', text: 'Every protocol in the snapshot that records no token, ranked by what its launch would be worth — and what to do about it before it happens.' }),
      el('div', { class: 'chips' },
        el('span', { class: 'chip', html: 'Snapshot <b>' + DATA.as_of + '</b>' }),
        el('span', { class: 'chip', html: 'Protocols tracked <b>' + DATA.pretoken_count + ' pre-token of ' + DATA.total_protocols + '</b>' }),
        el('span', { class: 'chip', html: 'Watchlist <b>' + DATA.watchlist_size + '</b>' }),
        el('span', { class: 'chip', html: 'Board <b>' + DATA.board_size + ' rows</b>' }),
        el('span', { class: 'chip', html: 'Live tokens <b>' + DATA.live_size + '</b>' }),
        el('span', { class: 'chip', html: 'Model <b>' + DATA.model_version + '</b>' })));
  }
  function modelBox() {
    var m = MODEL;
    return el('details', { class: 'model' },
      el('summary', { text: 'How the score works — implied value is an expected airdrop value, from the snapshot\u2019s own figures' }),
      el('ul', null,
        el('li', { html: 'Implied value = TVL \u00d7 <code>category multiple</code> \u00d7 <code>8% airdrop share</code> \u00d7 <code>launch likelihood</code> \u00d7 <code>growth</code> \u00d7 <code>maturity</code>.' }),
        el('li', { text: 'Category multiple: fee-taking venues near 1.0 (perpetuals, derivatives, exchanges of value), lending and exchanges of tokens near 0.9, bridges and liquid-staking products near 0.2 — their value sits in the asset they wrap, not in a token of their own.' }),
        el('li', { text: 'Launch likelihood starts at 0.50 and moves with size, age and seven-day momentum, then is cut to a quarter for a wrapped or staked product of a token that already trades.' }),
        el('li', { text: 'Growth is the seven-day TVL change, clamped to \u221250%…+100% and weighted 0.6. Maturity rises from 0.7 to 1.0 over three years tracked with no token.' }),
        el('li', { text: 'Exchanges, versioned pools and wrapped or staked products are not ranked: an exchange is not a protocol a reader can farm, a versioned pool is a pool of another protocol, and a wrapped product\u2019s token already trades.' }),
        el('li', { text: 'The value is this radar\u2019s own claim, never a prediction of whether or when a token is issued.' })));
  }
  function tabs() {
    function tab(name, label) {
      return el('button', { type: 'button', class: 'tab', 'aria-pressed': state.tab === name ? 'true' : 'false', text: label,
        onclick: function () { state.tab = name; state.selected = null; writeHash(); render(); } });
    }
    return el('div', { class: 'tabs' }, tab('board', 'Pre-token board'), tab('live', 'Live tokens'));
  }
  function controls() {
    var cats = ['all'].concat(Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; })))).sort();
    var chains = ['all'].concat(Array.from(new Set(DATA.rows.reduce(function (a, r) { return a.concat(r.chains); }, [])))).sort();
    var search = el('input', { type: 'search', placeholder: 'Search a protocol…', value: state.q, 'aria-label': 'Search protocols',
      oninput: function () { state.q = search.value; writeHash(); render(); } });
    function sel(options, value, label, onChange) {
      var s = el('select', { 'aria-label': label, onchange: onChange },
        options.map(function (o) { return el('option', { value: o, text: o === 'all' ? 'All ' + label.toLowerCase() : o, selected: o === value ? 'selected' : null }); }));
      return s;
    }
    var catSel = sel(cats, state.category, 'Categories', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = sel(chains, state.chain, 'Chains', function () { state.chain = chainSel.value; writeHash(); render(); });
    var scopeSel = el('select', { 'aria-label': 'Scope', onchange: function () { state.scope = scopeSel.value; writeHash(); render(); } },
      el('option', { value: 'all', text: 'All rows', selected: state.scope === 'all' ? 'selected' : null }),
      el('option', { value: 'watchlist', text: 'Watchlist only', selected: state.scope === 'watchlist' ? 'selected' : null }),
      el('option', { value: 'early', text: 'Early only (below the floor)', selected: state.scope === 'early' ? 'selected' : null }));
    var tvlSel = el('select', { 'aria-label': 'Minimum TVL', onchange: function () { state.minTvl = Number(tvlSel.value); writeHash(); render(); } },
      el('option', { value: '0', text: 'Any TVL', selected: state.minTvl === 0 ? 'selected' : null }),
      el('option', { value: '50000000', text: 'TVL $50M+', selected: state.minTvl === 50000000 ? 'selected' : null }),
      el('option', { value: '100000000', text: 'TVL $100M+', selected: state.minTvl === 100000000 ? 'selected' : null }),
      el('option', { value: '1000000000', text: 'TVL $1B+', selected: state.minTvl === 1000000000 ? 'selected' : null }));
    var sortSel = el('select', { 'aria-label': 'Sort by', onchange: function () { state.sort = sortSel.value; state.dir = -1; writeHash(); render(); } },
      el('option', { value: 'implied', text: 'Sort: implied value', selected: state.sort === 'implied' ? 'selected' : null }),
      el('option', { value: 'tvl', text: 'Sort: TVL', selected: state.sort === 'tvl' ? 'selected' : null }),
      el('option', { value: 'growth', text: 'Sort: 7-day change', selected: state.sort === 'growth' ? 'selected' : null }),
      el('option', { value: 'age', text: 'Sort: age', selected: state.sort === 'age' ? 'selected' : null }),
      el('option', { value: 'likelihood', text: 'Sort: likelihood', selected: state.sort === 'likelihood' ? 'selected' : null }),
      el('option', { value: 'name', text: 'Sort: name', selected: state.sort === 'name' ? 'selected' : null }));
    return el('div', { class: 'controls' }, search, catSel, chainSel, scopeSel, tvlSel, sortSel);
  }
  function flagBadges(r) {
    var out = [];
    if (onWatchlist(r)) out.push(el('span', { class: 'badge watch', text: 'WATCHLIST' }));
    (r.flags || []).forEach(function (f) { out.push(el('span', { class: 'badge flag', text: f.toUpperCase() })); });
    return out;
  }
  function boardTable() {
    var list = sortedRows(filteredRows());
    var head = el('thead', null, el('tr', null,
      el('th', null, '#'), el('th', null, 'Protocol'), el('th', null, 'Category'),
      el('th', null, 'Chains'), el('th', { class: 'num' }, 'TVL'), el('th', { class: 'num' }, '7d'),
      el('th', { class: 'num' }, 'Age'), el('th', { class: 'num' }, 'Implied value'), el('th', null, 'Launch odds')));
    if (list.length === 0) {
      return el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('button', { class: 'button', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.scope = 'all'; state.minTvl = 0; writeHash(); render(); } }));
    }
    var body = el('tbody', null, list.map(function (r) {
      var chg = r.change_7d;
      return el('tr', { class: state.selected === r.slug ? 'sel' : null, onclick: function () { state.selected = state.selected === r.slug ? null : r.slug; writeHash(); render(); } },
        el('td', { text: String(r.rank) }),
        el('td', { class: 'name' }, r.name, el('small', { text: r.slug }), flagBadges(r)),
        el('td', { text: r.category || '—' }),
        el('td', { text: r.chains.slice(0, 2).join(', ') + (r.chains.length > 2 ? ' +' + (r.chains.length - 2) : '') }),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num' }, chg === null ? el('span', { text: 'n/a' }) : el('span', { class: chg >= 0 ? 'up' : 'down', text: fmtPct(chg) })),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', { class: 'num' }, el('b', { text: fmtUsd(r.implied_value_usd) })),
        el('td', null, el('span', { class: 'bar' }, el('i', { style: 'width:' + Math.round(r.likelihood * 100) + '%' })), el('span', { text: Math.round(r.likelihood * 100) + '%' })));
    }));
    return el('div', null,
      el('p', { class: 'count', text: 'Showing ' + list.length + ' of ' + DATA.rows.length + ' pre-token protocols. Click a row for its farm plan.' }),
      el('table', { class: 'board-table' }, head, body));
  }
  function liveTable() {
    var head = el('thead', null, el('tr', null,
      el('th', null, 'Protocol'), el('th', null, 'Category'), el('th', null, 'Chains'),
      el('th', { class: 'num' }, 'TVL'), el('th', { class: 'num' }, 'Market cap'), el('th', { class: 'num' }, '7d')));
    var body = el('tbody', null, DATA.live.map(function (r) {
      var chg = r.change_7d;
      return el('tr', null,
        el('td', { class: 'name' }, r.name, el('small', { text: r.slug })),
        el('td', { text: r.category || '—' }),
        el('td', { text: r.chains.slice(0, 2).join(', ') }),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num' }, el('b', { text: fmtUsd(r.mcap_usd) })),
        el('td', { class: 'num' }, chg === null ? el('span', { text: 'n/a' }) : el('span', { class: chg >= 0 ? 'up' : 'down', text: fmtPct(chg) })));
    }));
    return el('div', null,
      el('p', { class: 'count', text: 'These already trade, so the board shows the market\u2019s own value — never a model\u2019s. They are kept apart from the ranked board.' }),
      el('table', { class: 'live-table' }, head, body));
  }
  function whyText(r) {
    var bits = [];
    bits.push('TVL ' + fmtUsd(r.tvl_usd) + ' at a ' + r.category_multiple + '\u00d7 ' + (r.category || 'protocol') + ' multiple');
    bits.push('a ' + Math.round(r.likelihood * 100) + '% launch likelihood');
    if (r.change_7d !== null && r.change_7d > 10) bits.push('seven-day growth of ' + fmtPct(r.change_7d));
    else if (r.change_7d !== null && r.change_7d < -20) bits.push('a seven-day fall of ' + fmtPct(r.change_7d) + ' holding it back');
    if (r.age_days !== null && r.age_days >= 730) bits.push('more than two years tracked with no token');
    if ((r.flags || []).length) bits.push('cut for being a ' + r.flags.join(' and '));
    return 'Rank #' + r.rank + ' because of ' + bits.join(', ') + '.';
  }
  function detail() {
    var r = selectedRow();
    if (!r) return null;
    var recomputed = impliedOf(r);
    var fdv = r.tvl_usd * r.category_multiple;
    var steps = farmSteps(r);
    return el('section', { class: 'detail', 'aria-label': 'Protocol detail' },
      el('h2', null, '#' + r.rank + ' ' + r.name, flagBadges(r)),
      el('p', { class: 'meta', text: (r.category || 'Protocol') + ' · ' + r.chains.join(', ') + ' · tracked since ' + (r.listed_at || 'unknown') + ' · snapshot ' + DATA.as_of }),
      el('div', { class: 'grid' },
        el('div', { class: 'stat' }, el('div', { class: 'k', text: 'TVL' }), el('div', { class: 'v', text: fmtUsd(r.tvl_usd) })),
        el('div', { class: 'stat' }, el('div', { class: 'k', text: '7-day change' }), el('div', { class: 'v', text: fmtPct(r.change_7d) })),
        el('div', { class: 'stat' }, el('div', { class: 'k', text: 'Age, no token' }), el('div', { class: 'v', text: fmtAge(r.age_days) })),
        el('div', { class: 'stat' }, el('div', { class: 'k', text: 'Implied value' }), el('div', { class: 'v', text: fmtUsd(r.implied_value_usd) })),
        el('div', { class: 'stat' }, el('div', { class: 'k', text: 'Launch odds' }), el('div', { class: 'v', text: Math.round(r.likelihood * 100) + '%' }))),
      el('table', { class: 'breakdown' }, el('tbody', null,
        el('tr', null, el('td', { text: 'Fully diluted value: TVL \u00d7 ' + r.category_multiple + ' category multiple' }), el('td', { text: fmtUsd(fdv) })),
        el('tr', null, el('td', { text: 'Airdrop share (8% of supply)' }), el('td', { text: fmtUsd(fdv * MODEL.airdrop_share) })),
        el('tr', null, el('td', { text: 'Launch likelihood' }), el('td', { text: Math.round(r.likelihood * 100) + '%' })),
        el('tr', null, el('td', { text: 'Growth multiplier (7-day ' + fmtPct(r.change_7d) + ')' }), el('td', { text: '\u00d7' + r.growth_multiplier.toFixed(2) })),
        el('tr', null, el('td', { text: 'Maturity multiplier (' + fmtAge(r.age_days) + ' with no token)' }), el('td', { text: '\u00d7' + r.maturity_multiplier.toFixed(2) })),
        el('tr', null, el('td', null, el('b', { text: 'Implied value (recomputed in this page: ' + fmtUsd(recomputed) + ')' })), el('td', null, el('b', { text: fmtUsd(r.implied_value_usd) }))))),
      el('p', { class: 'why' }, el('b', { text: 'Why it ranks here: ' }), whyText(r)),
      el('h3', { text: 'How to farm it' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var cut = s.lastIndexOf(' Cost: ');
        var main = cut > 0 ? s.slice(0, cut) : s;
        var rest = cut > 0 ? s.slice(cut + 1) : '';
        return el('li', null, main, rest ? el('span', { class: 'cost', text: ' ' + rest }) : null);
      })),
      el('p', null, el('button', { class: 'button', type: 'button', text: 'Close detail', onclick: function () { state.selected = null; writeHash(); render(); } })));
  }
  function render() {
    app.removeAttribute('aria-busy');
    var wrap = header();
    wrap.appendChild(modelBox());
    wrap.appendChild(tabs());
    if (state.tab === 'live') {
      wrap.appendChild(liveTable());
    } else {
      var d = detail();
      if (d) wrap.appendChild(d);
      wrap.appendChild(controls());
      wrap.appendChild(boardTable());
    }
    wrap.appendChild(el('p', { class: 'note', text: 'Source: the sealed snapshot of DefiLlama\u2019s public protocol list, fetched ' + DATA.as_of + '. Implied values are this radar\u2019s own claim, never a prediction of whether or when a token is issued. Exchanges, versioned pools and wrapped or staked products are not ranked.' }));
    app.textContent = '';
    app.appendChild(wrap);
    window.__shotReady = true;
  }

  readHash();
  render();
  // A hash change after load (a bookmarked view, the back button, a screenshot
  // visiting one view after another) re-reads the state and re-renders.
  window.addEventListener('hashchange', function () {
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.scope = 'all';
    state.minTvl = 0; state.tab = 'board'; state.sort = 'implied'; state.dir = -1; state.selected = null;
    readHash();
    render();
  });
})();
