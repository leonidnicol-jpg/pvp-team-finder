// Team building and rating.
//
// PvPoke's published rankings give each Pokémon an overall score (0-100) and
// its 5 best and 5 worst matchups. We estimate every other matchup from type
// effectiveness of the recommended moves plus the score gap, then pick the
// 3-Pokémon team that best covers the league's top threats.
//
// Ratings are relative: 100 = the strongest team we can build from the
// league's top-ranked Pokémon.

import { effectiveness, TYPES } from "./typechart";
import { bestProduct, statsUnderCap } from "./stats";
import type { GameData, IVs, League, OwnedEntry, Pokemon, Ranking } from "./types";

export type Source = "owned" | "meta" | "wild";

export interface Candidate {
  key: string; // unique per candidate
  id: string; // speciesId
  name: string;
  types: string[];
  score: number; // PvPoke score adjusted for IVs / moves
  baseScore: number; // PvPoke score as published
  rank: number; // 1-based rank in the league
  moveset: string[]; // [fast, charged1, charged2]
  eliteMoves: string[]; // moves in the moveset that need an Elite TM
  source: Source;
  ownedUid?: string; // the owned Pokémon this comes from (it can fill only one slot)
  evolveFrom?: string; // name of the Pokémon to evolve
  ivs?: IVs;
  ivPct?: number; // 0-100: stat product vs the best possible IVs in this league
  level: number; // level that fits the CP cap (with the user's IVs, or PvPoke's default IVs)
  cp?: number; // CP at that level, when the user gave IVs
  xl: boolean; // needs XL Candy (above level 40)
  obtain?: string; // how to get it (for suggested Pokémon)
  altMoves?: boolean; // the best moves need an Elite TM, so regular moves are shown
}

export interface ThreatInfo {
  id: string;
  name: string;
  best: number; // best team member's matchup value (0-1)
}

export interface TeamResult {
  members: Candidate[];
  rating: number; // 0-100, 100 = best team found for the league
  breakdown: {
    quality: number; // avg adjusted PvPoke score of the members
    coverage: number; // 0-100, weighted share of top threats handled
    beaten: number; // top threats with a favourable answer on the team
    threatCount: number;
    penalty: number;
  };
  strongAgainst: ThreatInfo[];
  toughest: ThreatInfo[];
  sharedWeaknesses: string[];
}

export interface Addition {
  candidate: Candidate;
  teamRating: number;
  gain: number;
  partners: Candidate[];
}

const THREAT_COUNT = 50; // top-ranked Pokémon a team is judged against
const META_POOL = 40; // top-ranked Pokémon considered as suggestions
const SEARCH_POOL = 80; // max candidates in one team search
const PENALTY_SHARE = 0.08; // attacking types used by at least this share of threats
const COVER_W = [0.6, 0.25, 0.15]; // weight of the best, 2nd and 3rd answer to each threat
const COVER_ZERO = 0.35; // weighted matchup value that maps to 0% coverage…
const COVER_SPAN = 0.35; // …and this much above it maps to 100%

export interface LeagueContext {
  league: League;
  rankings: Ranking[];
  rankById: Map<string, { r: Ranking; rank: number }>;
  data: GameData;
  threats: { r: Ranking; types: string[]; weight: number }[];
  penaltyTypes: { type: string; share: number }[];
  /** Maps a raw team score to the 0-100 rating (100 = best meta team). */
  scale: number;
}

export function makeContext(data: GameData, league: League, rankings: Ranking[]): LeagueContext {
  const rankById = new Map(rankings.map((r, i) => [r.id, { r, rank: i + 1 }]));
  const threats = rankings.slice(0, THREAT_COUNT).map((r) => ({
    r,
    types: data.pokemonById.get(r.id)?.types ?? [],
    weight: (r.score / 100) ** 2,
  }));
  const totalW = threats.reduce((s, t) => s + t.weight, 0);
  const share = new Map<string, number>();
  for (const t of threats) {
    const used = new Set(t.r.moveset.map((m) => data.moves[m]?.type).filter(Boolean));
    for (const type of used) share.set(type, (share.get(type) ?? 0) + t.weight / totalW);
  }
  const penaltyTypes = TYPES.filter((t) => (share.get(t) ?? 0) >= PENALTY_SHARE).map((t) => ({
    type: t as string,
    share: share.get(t)!,
  }));

  const ctx: LeagueContext = { league, rankings, rankById, data, threats, penaltyTypes, scale: 1 };
  const meta = search(ctx, dedupe(metaCandidates(ctx)), { maxNew: 3 });
  if (meta && meta.raw > 0) ctx.scale = 100 / meta.raw;
  return ctx;
}

// ---------- candidates ----------

export function baseSpecies(id: string): string {
  return id.replace(/_(shadow|mega|mega_x|mega_y|primal)$/, "");
}

function obtainNote(p: Pokemon): string | undefined {
  const tags = p.tags ?? [];
  if (p.id.endsWith("_shadow")) return "Shadow: Team GO Rocket or Shadow Raids";
  if (tags.includes("mega")) return "Mega Evolution";
  if (tags.includes("mythical")) return "Mythical: special research or events";
  if (tags.includes("ultrabeast")) return "Ultra Beast: raids";
  if (tags.includes("legendary")) return "Legendary: raids";
  return undefined;
}

/** Recommended moveset; for wild catches, avoid moves that need an Elite TM. */
function pickMoveset(p: Pokemon, r: Ranking, avoidElite: boolean): string[] {
  if (!avoidElite) return r.moveset;
  const elite = new Set(p.elite ?? []);
  const ok = (m: string) => !elite.has(m);
  const fast = [r.moveset[0], ...r.fastUse, ...p.fast].find(ok) ?? r.moveset[0];
  const charged: string[] = [];
  for (const m of [...r.moveset.slice(1), ...r.chargedUse, ...p.charged]) {
    if (ok(m) && !charged.includes(m)) charged.push(m);
    if (charged.length === 2) break;
  }
  return [fast, ...charged];
}

function makeCandidate(
  ctx: LeagueContext,
  id: string,
  source: Source,
  opts: { ivs?: IVs; ownedUid?: string; evolveFrom?: string } = {},
): Candidate | null {
  const hit = ctx.rankById.get(id);
  const p = ctx.data.pokemonById.get(id);
  if (!hit || !p) return null; // not ranked (not allowed, or too weak) in this league
  const { r, rank } = hit;
  const cap = ctx.league.cp;
  const moveset = pickMoveset(p, r, source === "wild");

  const d = cap < 10000 ? p.def?.[String(cap)] : undefined;
  const defaultIVs: IVs = d ? [d[1], d[2], d[3]] : [15, 15, 15];
  let level = d ? d[0] : statsUnderCap(p.base, defaultIVs, cap).level;
  let score = r.score;
  let ivPct: number | undefined;
  let cp: number | undefined;
  if (opts.ivs) {
    const best = bestProduct(p.base, cap);
    const mine = statsUnderCap(p.base, opts.ivs, cap);
    const ratio = mine.product / best;
    const defaultRatio = Math.min(1, statsUnderCap(p.base, defaultIVs, cap).product / best);
    ivPct = Math.round(ratio * 1000) / 10;
    // PvPoke scores assume good default IVs; shift the score by how far these IVs are from that.
    score = clamp(score + 40 * (ratio - defaultRatio), 0, 100);
    level = mine.level;
    cp = mine.cp;
  }
  const altMoves = source === "wild" && moveset.join() !== r.moveset.join();
  if (altMoves) score = Math.max(0, score - 3);

  const elite = new Set(p.elite ?? []);
  return {
    key: `${source}:${opts.ownedUid ?? ""}:${id}`,
    id,
    name: p.name,
    types: p.types,
    score: Math.round(score * 10) / 10,
    baseScore: r.score,
    rank,
    moveset,
    eliteMoves: moveset.filter((m) => elite.has(m)),
    source,
    ownedUid: opts.ownedUid,
    evolveFrom: opts.evolveFrom,
    ivs: opts.ivs,
    ivPct,
    level,
    cp,
    xl: cap < 10000 && level > 40,
    obtain: source === "meta" ? obtainNote(p) : undefined,
    altMoves,
  };
}

/** All descendants of a species (evolutions of evolutions, …). */
export function descendants(data: GameData, id: string): string[] {
  const out: string[] = [];
  const stack = [...(data.pokemonById.get(id)?.evolutions ?? [])];
  while (stack.length) {
    const e = stack.pop()!;
    if (out.includes(e) || !data.pokemonById.has(e)) continue;
    out.push(e);
    stack.push(...(data.pokemonById.get(e)?.evolutions ?? []));
  }
  return out;
}

/** Candidates for each owned Pokémon: itself plus anything it can evolve into. */
export function ownedCandidates(ctx: LeagueContext, owned: OwnedEntry[]): Candidate[] {
  const out: Candidate[] = [];
  for (const o of owned) {
    const fromName = ctx.data.pokemonById.get(o.id)?.name ?? o.id;
    for (const target of [o.id, ...descendants(ctx.data, o.id)]) {
      const c = makeCandidate(ctx, target, "owned", {
        ivs: o.ivs,
        ownedUid: o.uid,
        evolveFrom: target === o.id ? undefined : fromName,
      });
      if (c) out.push(c);
    }
  }
  return out;
}

/** The league's top-ranked Pokémon, skipping species in `exclude` (base species ids). */
export function metaCandidates(ctx: LeagueContext, exclude: Set<string> = new Set()): Candidate[] {
  const out: Candidate[] = [];
  for (const r of ctx.rankings) {
    if (exclude.has(baseSpecies(r.id))) continue;
    if (ctx.data.pokemonById.get(r.id)?.tags?.includes("teambuilderexclude")) continue;
    const c = makeCandidate(ctx, r.id, "meta");
    if (c) out.push(c);
    if (out.length >= META_POOL) break;
  }
  return out;
}

/** Wild spawns and their evolutions (no shadows or megas; regular moves only). */
export function wildCandidates(ctx: LeagueContext, spawns: string[]): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const id of spawns) {
    const fromName = ctx.data.pokemonById.get(id)?.name ?? id;
    for (const target of [id, ...descendants(ctx.data, id)]) {
      if (seen.has(target) || /_shadow$|_mega/.test(target)) continue;
      const c = makeCandidate(ctx, target, "wild", { evolveFrom: target === id ? undefined : fromName });
      if (c) {
        seen.add(target);
        out.push(c);
      }
    }
  }
  return out;
}

// ---------- matchups ----------

function stab(ctx: LeagueContext, types: string[], moveId: string): number {
  const mv = ctx.data.moves[moveId];
  return mv && types.includes(mv.type) ? 1.2 : 1;
}

function offense(ctx: LeagueContext, types: string[], moveset: string[], defTypes: string[]): number {
  const [fast, ...charged] = moveset;
  const mult = (m: string) => {
    const mv = ctx.data.moves[m];
    return mv ? effectiveness(mv.type, defTypes) * stab(ctx, types, m) : 1;
  };
  let bestCharged = 1e-3;
  for (const m of charged) bestCharged = Math.max(bestCharged, mult(m));
  return 0.4 * mult(fast) + 0.6 * bestCharged;
}

const matchupCache = new Map<string, number>();

/** Estimated value (0-1, 0.5 = even) of candidate `a` against threat `b` one-on-one. */
export function matchup(ctx: LeagueContext, a: Candidate, b: Ranking): number {
  const cacheKey = `${ctx.league.key}|${a.id}|${a.moveset.join(",")}|${a.score}|${b.id}`;
  const hit = matchupCache.get(cacheKey);
  if (hit !== undefined) return hit;

  let result: number | undefined;
  if (a.id === b.id) result = 0.5;
  // Use PvPoke's simulated results where it published them.
  const ar = ctx.rankById.get(a.id)?.r;
  const known = ar?.wins.find(([o]) => o === b.id) ?? ar?.losses.find(([o]) => o === b.id);
  if (result === undefined && known) result = known[1] / 1000;
  const rev = b.wins.find(([o]) => o === a.id) ?? b.losses.find(([o]) => o === a.id);
  if (result === undefined && rev) result = 1 - rev[1] / 1000;

  if (result === undefined) {
    const bTypes = ctx.data.pokemonById.get(b.id)?.types ?? [];
    const x =
      1.3 * Math.log(offense(ctx, a.types, a.moveset, bTypes) / offense(ctx, bTypes, b.moveset, a.types)) +
      (a.score - b.score) / 10;
    result = 1 / (1 + Math.exp(-x));
  }
  // Lower-IV copies (or weaker wild movesets) do a bit worse than the published matchups assume.
  if (a.score !== a.baseScore) result = clamp(result + (a.score - a.baseScore) / 100, 0, 1);
  matchupCache.set(cacheKey, result);
  return result;
}

// ---------- team scoring ----------

interface Parts {
  raw: number;
  quality: number;
  coverage: number;
  penalty: number;
}

interface Env {
  pool: Candidate[];
  rows: Float64Array[]; // rows[i][t] = matchup of pool[i] vs threat t
  isNew: Uint8Array; // 1 if not owned
  conflict: (i: number, j: number) => boolean; // same species, or the same owned Pokémon
  /** Raw team score for members i, j, k (-1 = empty slot). Fills `out` when given. */
  evaluate: (i: number, j: number, k: number, out?: Parts) => number;
}

function makeEnv(ctx: LeagueContext, pool: Candidate[]): Env {
  const T = ctx.threats.length;
  const w = Float64Array.from(ctx.threats, (t) => t.weight);
  let wSum = 0;
  for (let t = 0; t < T; t++) wSum += w[t];
  const rows = pool.map((c) => Float64Array.from(ctx.threats, (t) => matchup(ctx, c, t.r)));
  const P = ctx.penaltyTypes.length;
  const share = ctx.penaltyTypes.map((p) => p.share);
  const weak = pool.map((c) => Uint8Array.from(ctx.penaltyTypes, (p) => (effectiveness(p.type, c.types) > 1 ? 1 : 0)));
  const resist = pool.map((c) => Uint8Array.from(ctx.penaltyTypes, (p) => (effectiveness(p.type, c.types) < 1 ? 1 : 0)));
  const score = pool.map((c) => c.score);
  const species = pool.map((c) => baseSpecies(c.id));
  const owner = pool.map((c) => c.ownedUid ?? null);
  const isNew = Uint8Array.from(pool, (c) => (c.source === "owned" ? 0 : 1));

  const conflict = (i: number, j: number) =>
    species[i] === species[j] || (owner[i] !== null && owner[i] === owner[j]);

  const evaluate = (i: number, j: number, k: number, out?: Parts) => {
    const size = 1 + (j >= 0 ? 1 : 0) + (k >= 0 ? 1 : 0);
    const ri = rows[i];
    const rj = j >= 0 ? rows[j] : null;
    const rk = k >= 0 ? rows[k] : null;
    // Per threat: mostly the best answer, but the 2nd and 3rd members count too, since you
    // can't always switch to the ideal counter. Empty slots count as 0.
    let cov = 0;
    for (let t = 0; t < T; t++) {
      let a = ri[t];
      let b = rj ? rj[t] : 0;
      let c = rk ? rk[t] : 0;
      if (b > a) [a, b] = [b, a];
      if (c > b) [b, c] = [c, b];
      if (b > a) [a, b] = [b, a];
      cov += w[t] * (COVER_W[0] * a + COVER_W[1] * b + COVER_W[2] * c);
    }
    const coverage = clamp(((cov / wSum - COVER_ZERO) / COVER_SPAN) * 100, 0, 100);
    const quality = (score[i] + (j >= 0 ? score[j] : 0) + (k >= 0 ? score[k] : 0)) / size;
    // Penalise attacking types that hit 2+ members super-effectively when nobody resists them.
    let penalty = 0;
    for (let p = 0; p < P; p++) {
      const nWeak = weak[i][p] + (j >= 0 ? weak[j][p] : 0) + (k >= 0 ? weak[k][p] : 0);
      if (nWeak < 2) continue;
      const nRes = resist[i][p] + (j >= 0 ? resist[j][p] : 0) + (k >= 0 ? resist[k][p] : 0);
      if (nRes === 0) penalty += 3 + 10 * share[p] * (nWeak - 1);
    }
    if (penalty > 20) penalty = 20;
    // Missing members (not enough eligible Pokémon) count as empty slots.
    const raw = (0.35 * quality + 0.65 * coverage - penalty) * (size / 3);
    if (out) {
      out.raw = raw;
      out.quality = quality;
      out.coverage = coverage;
      out.penalty = penalty;
    }
    return raw;
  };

  return { pool, rows, isNew, conflict, evaluate };
}

/**
 * Best team (up to 3 members) from the pool.
 * `maxNew`: max non-owned members. `mustInclude`: pool index that must be on the team.
 */
function search(
  ctx: LeagueContext,
  pool: Candidate[],
  opts: { maxNew: number; mustInclude?: number },
): { env: Env; idx: number[]; raw: number } | null {
  if (!pool.length) return null;
  const env = makeEnv(ctx, pool);
  const { conflict, isNew, evaluate } = env;
  const n = pool.length;
  const must = opts.mustInclude;
  let best = -Infinity;
  let bestIdx: number[] | null = null;
  const take = (v: number, idx: number[]) => {
    if (v > best) {
      best = v;
      bestIdx = idx;
    }
  };

  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (conflict(i, j) || isNew[i] + isNew[j] > opts.maxNew) continue;
      for (let k = j + 1; k < n; k++) {
        if (conflict(i, k) || conflict(j, k) || isNew[i] + isNew[j] + isNew[k] > opts.maxNew) continue;
        if (must !== undefined && i !== must && j !== must && k !== must) continue;
        take(evaluate(i, j, k), [i, j, k]);
      }
    }
  // Not enough compatible Pokémon for 3: fall back to 2, then 1.
  if (!bestIdx)
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        if (conflict(i, j) || isNew[i] + isNew[j] > opts.maxNew) continue;
        if (must !== undefined && i !== must && j !== must) continue;
        take(evaluate(i, j, -1), [i, j]);
      }
  if (!bestIdx)
    for (let i = 0; i < n; i++) {
      if (isNew[i] > opts.maxNew || (must !== undefined && i !== must)) continue;
      take(evaluate(i, -1, -1), [i]);
    }
  return bestIdx ? { env, idx: bestIdx, raw: best } : null;
}

function describe(ctx: LeagueContext, env: Env, idx: number[]): TeamResult {
  const parts: Parts = { raw: 0, quality: 0, coverage: 0, penalty: 0 };
  env.evaluate(idx[0], idx[1] ?? -1, idx[2] ?? -1, parts);
  const members = idx.map((i) => env.pool[i]);
  const teamSpecies = new Set(members.map((c) => baseSpecies(c.id)));
  const name = (id: string) => ctx.data.pokemonById.get(id)?.name ?? id;

  const perThreat = ctx.threats.map((t, ti) => {
    let best = 0;
    for (const i of idx) best = Math.max(best, env.rows[i][ti]);
    return { t, best };
  });
  // Mirror matches (same species on the team) say little, so leave them out of the lists.
  const listed = perThreat.filter((x) => !teamSpecies.has(baseSpecies(x.t.r.id)));
  type Row = (typeof perThreat)[number];
  // Show a Pokémon and its Shadow form as one entry ("Charjabug (+ Shadow)").
  const toInfo = (rows: Row[]): ThreatInfo[] => {
    const out: (ThreatInfo & { forms: number })[] = [];
    for (const x of rows) {
      const key = x.t.r.id.replace(/_shadow$/, "");
      const prev = out.find((o) => o.id === key);
      if (prev) {
        if (prev.forms++ === 1) prev.name = `${name(key)} (+ Shadow)`;
        continue;
      }
      out.push({ id: key, name: name(x.t.r.id), best: x.best, forms: 1 });
    }
    return out.slice(0, 5).map(({ forms: _forms, ...rest }) => rest);
  };

  const sharedWeaknesses = ctx.penaltyTypes
    .map((p) => p.type)
    .filter((type) => {
      const mults = members.map((c) => effectiveness(type, c.types));
      return mults.filter((m) => m > 1).length >= 2 && !mults.some((m) => m < 1);
    });

  return {
    members,
    rating: clamp(Math.round(parts.raw * ctx.scale), 0, 100),
    breakdown: {
      quality: Math.round(parts.quality),
      coverage: Math.round(parts.coverage),
      beaten: perThreat.filter((x) => x.best > 0.5).length,
      threatCount: ctx.threats.length,
      penalty: Math.round(parts.penalty),
    },
    strongAgainst: toInfo(
      listed.filter((x) => x.best >= 0.6).sort((a, b) => b.best * b.t.weight - a.best * a.t.weight),
    ),
    toughest: toInfo(
      listed.filter((x) => x.best < 0.5).sort((a, b) => (0.5 - b.best) * b.t.weight - (0.5 - a.best) * a.t.weight),
    ),
    sharedWeaknesses,
  };
}

/** Rate a specific set of members. */
export function rateTeam(ctx: LeagueContext, members: Candidate[]): TeamResult {
  const env = makeEnv(ctx, members);
  return describe(ctx, env, members.map((_, i) => i));
}

/**
 * Keep the strongest candidates per species, highest score first: up to 2 owned
 * copies (different owned Pokémon), and 1 for suggestions or wild catches.
 */
function dedupe(pool: Candidate[]): Candidate[] {
  const sorted = [...pool].sort((a, b) => b.score - a.score);
  const count = new Map<string, number>();
  const out: Candidate[] = [];
  for (const c of sorted) {
    const owned = c.source === "owned";
    const k = `${owned ? "o" : "x"}:${c.id}`;
    const n = count.get(k) ?? 0;
    if (n >= (owned ? 2 : 1)) continue;
    count.set(k, n + 1);
    out.push(c);
  }
  return out;
}

/** Highest-rated team from the pool. `maxNew` limits how many non-owned Pokémon it may contain. */
export function bestTeam(
  ctx: LeagueContext,
  rawPool: Candidate[],
  opts: { maxNew?: number } = {},
): TeamResult | null {
  const pool = dedupe(rawPool).slice(0, SEARCH_POOL);
  const res = search(ctx, pool, { maxNew: opts.maxNew ?? 3 });
  return res ? describe(ctx, res.env, res.idx) : null;
}

/** Top-ranked Pokémon the user doesn't own that would raise their best team's rating the most. */
export function bestAdditions(
  ctx: LeagueContext,
  ownedPool: Candidate[],
  currentRating: number,
  count = 5,
): Addition[] {
  const owned = dedupe(ownedPool).slice(0, 20);
  if (!owned.length) return [];
  const ownedSpecies = new Set(ownedPool.map((c) => baseSpecies(c.id)));
  const out: Addition[] = [];
  for (const c of metaCandidates(ctx, ownedSpecies)) {
    const res = search(ctx, [c, ...owned], { maxNew: 1, mustInclude: 0 });
    if (!res) continue;
    const team = describe(ctx, res.env, res.idx);
    out.push({
      candidate: c,
      teamRating: team.rating,
      gain: team.rating - currentRating,
      partners: team.members.filter((m) => m !== c),
    });
  }
  return out.sort((a, b) => b.teamRating - a.teamRating || b.candidate.score - a.candidate.score).slice(0, count);
}

function clamp(x: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, x));
}
