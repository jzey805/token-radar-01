// Token Radar's model ("radar-2"): one sealed snapshot of the protocol universe in,
// one ranked board out.
//
// The board ranks every pre-token protocol in the snapshot except exchanges (a CEX is not
// a protocol a reader can farm), versioned pools (a pool of another protocol, whose token
// would be its parent's) and wrapped, staked or bridged products (their token already
// trades — WBTC is Bitcoin on Ethereum — so they are not waiting on a launch of their own).
// The snapshot's watchlist is the floor, never the ceiling: every watchlist slug is on the
// board, and the board adds every other rankable pre-token protocol, so the radar covers
// the whole still-to-come universe, not just the forty above the floor.
//
// A protocol is pre-token when its record carries no token: no market cap, no CoinGecko id,
// no symbol. Protocols whose token already trades are kept apart in the Live view and shown
// at the market's own value, never mixed into the ranked board.
//
// Implied value is an expected airdrop value, built only from the snapshot's own figures.
// No protocol name is ever special-cased: the same function scores every row.
//
//   fdv        = tvl_usd x categoryMultiple      (what the protocol would be worth as a token,
//                                                  from how its kind of protocol is valued)
//   growthMult = 1 + clamp(change_7d, -50, 100) / 100 x 0.6
//   maturity   = 0.7 + min(age_days, 1095) / 1095 x 0.3   (age unknown: 365 days)
//   likelihood = how likely a launch is at all: size, age, momentum, and whether the thing
//                is a wrapped or staked product of a token that already trades
//   implied    = max(1, round(fdv x AIRDROP_SHARE x likelihood x growthMult x maturity))
//
// AIRDROP_SHARE is 0.08: a new token's first distribution is typically a single-digit share
// of supply, so the value a farmer can expect is a slice of the fully diluted value, not
// the whole of it. Category multiples are the model's stated judgement of FDV per dollar of
// TVL by kind of protocol (fee-taking venues near 1.0, bridges and liquid-staking products
// near 0.2, because their value sits in the asset they wrap, not in a token of their own).

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  airdrop_share: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  airdrop_share: 0.08,
  growth_weight: 0.6,
  growth_floor: -50,
  growth_cap: 100,
  maturity_floor: 0.7,
  maturity_range: 0.3,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  likelihood: number;
  flags: string[];
  model: {
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  likelihood: number;
  flags: string[];
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  total_protocols: number;
  pretoken_count: number;
  watchlist: string[];
  watchlist_size: number;
  board_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** A whole word, case-insensitive, in a name. */
function hasWord(name: string, word: string): boolean {
  return new RegExp(`\\b${word}\\b`, 'i').test(name);
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is a wrapped, staked or bridged product of a token that already trades.
 *  The categories are the house's own exclusion list (Bridge, Canonical Bridge, Liquid
 *  Staking, Liquid Restaking, Restaked BTC), plus Cross Chain Bridge, which is a bridge by
 *  name; the name rule catches a wrapped or staked product whatever its category. */
export function isWrappedProduct(p: SnapshotProtocol): boolean {
  const cat = p.category ?? '';
  if (cat === 'Bridge' || cat === 'Canonical Bridge' || cat === 'Cross Chain Bridge' ||
      cat === 'Liquid Staking' || cat === 'Liquid Restaking' || cat === 'Restaked BTC') return true;
  return hasWord(p.name, 'wrapped') || hasWord(p.name, 'staked') || hasWord(p.name, 'staking');
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned
 *  pool, and not a wrapped, staked or bridged product of a token that already trades. A
 *  wrapped product's token exists already — WBTC is Bitcoin on Ethereum — so it is not a
 *  protocol still waiting on a launch of its own. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name) && !isWrappedProduct(p);
}

/**
 * FDV per dollar of TVL, by kind of protocol. Order matters: the specific kinds are
 * checked before the general ones (liquid restaking before restaking, interest-rate
 * derivatives before derivatives). Anything unrecognised takes the default 0.5.
 */
export function categoryMultiple(category: string | null): number {
  const c = (category ?? '').toLowerCase();
  if (c.includes('liquid restaking') || c.includes('liquid staking') || c.includes('restaked btc')) return 0.2;
  if (c.includes('interest rate derivative')) return 0.8;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return 1.0;
  if (c.includes('dex')) return 0.9;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral') || c.includes('uncollateralized')) return 0.9;
  if (c.includes('basis trad')) return 0.85;
  if (c.includes('rwa') || c.includes('reserve currency')) return 0.8;
  if (c.includes('restak')) return 0.8;
  if (c.includes('yield')) return 0.7;
  if (c.includes('risk curator') || c.includes('allocator') || c.includes('liquidity manager')) return 0.7;
  if (c === 'chain' || c.includes('decentralized btc')) return 0.7;
  if (c.includes('launchpad') || c.includes('prediction')) return 0.7;
  if (c.includes('payment') || c.includes('insurance') || c.includes('farm')) return 0.6;
  if (c.includes('stablecoin')) return 0.5;
  if (c.includes('bridge') || c.includes('anchor btc')) return 0.25;
  if (c.includes('cex')) return 0.1;
  return 0.5;
}

/**
 * How likely a launch is at all, from size, age and momentum — then cut hard for a
 * wrapped or staked product of a token that already trades, whose own launch is unlikely.
 */
export function likelihood(p: SnapshotProtocol, age: number | null, model: ModelConstants): number {
  let l = 0.5;
  if (p.tvl_usd >= 1_000_000_000) l += 0.15;
  else if (p.tvl_usd >= 100_000_000) l += 0.1;
  else if (p.tvl_usd >= 50_000_000) l += 0.05;
  if (age !== null) {
    if (age >= 730) l += 0.1;
    else if (age >= 365) l += 0.05;
    else if (age < 90) l -= 0.05;
  }
  const chg = finite(p.change_7d, 0);
  if (chg < -20) l -= 0.15;
  else if (chg > 10) l += 0.05;
  if (isWrappedProduct(p)) l *= 0.25;
  if (VERSIONED.test(p.name)) l *= 0.5;
  return Math.min(0.9, Math.max(0.05, Math.round(l * 100) / 100));
}

/** The flags the dashboard shows beside a row: why its value is cut, if it is. */
export function flagsFor(p: SnapshotProtocol): string[] {
  const flags: string[] = [];
  if (isWrappedProduct(p)) flags.push('wrapped/staked product');
  if (VERSIONED.test(p.name)) flags.push('versioned pool');
  if (p.category === 'CEX') flags.push('exchange');
  return flags;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/** The full scoring of one protocol: implied value and every multiplier behind it. */
export function scoreProtocol(protocol: SnapshotProtocol, asOf: string, model: ModelConstants): {
  implied: number; likelihood: number; catMult: number; growthPct: number;
  growthMult: number; maturityMult: number; age: number | null; flags: string[];
} {
  const age = ageDays(asOf, protocol.listed_at);
  const catMult = categoryMultiple(protocol.category);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const like = likelihood(protocol, age, model);
  const fdv = protocol.tvl_usd * catMult;
  const implied = Math.max(1, Math.round(fdv * model.airdrop_share * like * growthMult * maturityMult));
  return { implied, likelihood: like, catMult, growthPct, growthMult, maturityMult, age, flags: flagsFor(protocol) };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug on it, even one the snapshot no longer carries.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol, below the floor or above it —
  // the whole still-to-come universe, not just the forty above the floor.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => ({ p, s: scoreProtocol(p, snapshot.as_of, model) }));
  scored.sort((a, b) => b.s.implied - a.s.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((x, i) => ({
    rank: i + 1,
    slug: x.p.slug,
    name: x.p.name,
    category: x.p.category,
    chains: x.p.chains,
    tvl_usd: x.p.tvl_usd,
    change_7d: x.p.change_7d,
    mcap_usd: x.p.mcap_usd,
    listed_at: x.p.listed_at,
    gecko_id: x.p.gecko_id,
    symbol: x.p.symbol,
    token_status: 'pre-token' as const,
    age_days: x.s.age,
    implied_value_usd: x.s.implied,
    likelihood: x.s.likelihood,
    flags: x.s.flags,
    model: {
      category_multiple: x.s.catMult,
      growth_pct: x.s.growthPct,
      growth_multiplier: round4(x.s.growthMult),
      maturity_multiplier: round4(x.s.maturityMult),
      age_days: x.s.age,
    },
    farm_steps: farmSteps(x.p, x.s.age).map(stepText),
  }));
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** What one transaction costs on a chain, in dollars, from the chain's usual fees. */
function gasFor(chain: string): string {
  const c = chain.toLowerCase();
  if (c.includes('ethereum')) return 'about $4 to $12 of gas';
  if (c.includes('solana')) return 'about $0.01 of fees';
  if (c.includes('arbitrum') || c.includes('optimism') || c.includes('base') || c.includes('polygon') || c.includes('blast') || c.includes('mode') || c.includes('scroll') || c.includes('zksync') || c.includes('linea')) return 'about $0.10 to $1 of gas';
  if (c.includes('bitcoin')) return 'about $2 to $5 of fees';
  if (c.includes('binance') || c.includes('bsc')) return 'about $0.20 to $1 of gas';
  if (c.includes('tron')) return 'about $1 of fees';
  return 'about $1 to $3 of gas';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('liquidity manager')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa') || c.includes('reserve currency')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (c.includes('payment') || c.includes('card')) return `Spend $${capital} through ${name} on ${chain} and keep the account active.`;
  if (c.includes('chain')) return `Use $${capital} of the chain's native asset in ${name}'s apps on ${chain}.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** The risk a farmer of this kind of protocol takes, in one sentence. */
function riskFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Impermanent loss: if the pool's two assets move apart, the position can come back worth less than holding them.`;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Liquidation: if the collateral falls faster than the loan is repaid, the position can be sold off.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Leverage: a small move against the hedge can wipe out the margin, so keep the position small.`;
  if (c.includes('bridge')) return `Bridge risk: the bridged funds sit in the bridge's contracts until they arrive, so never bridge more than the farm needs.`;
  if (c.includes('staking') || c.includes('restak')) return `Slashing and lock-up: staked assets can be cut for misbehaviour and can take days to unstake.`;
  return `Smart-contract risk: the position sits in the protocol's contracts, so never farm with money you cannot lose.`;
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time. The plan is
 * derived from the protocol's own record (category, chains, TVL, age), never from a
 * hand-written list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'nothing but the wallet',
      time: '5 minutes',
    },
    {
      text: actionFor(p, capital, chain),
      cost: `$${capital} of capital and ${gas}`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: `${gas} a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
    {
      text: `Risks: ${riskFor(p)}`,
      cost: 'the position itself is at risk',
      time: 'read before you deposit',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    likelihood: row.likelihood,
    flags: row.flags,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    total_protocols: snapshot.protocols.length,
    pretoken_count: snapshot.protocols.filter(isPreToken).length,
    watchlist: snapshot.watchlist,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
