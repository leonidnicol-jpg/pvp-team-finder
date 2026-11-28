// Downloads PvPoke's open-source data (MIT license) from GitHub and writes
// compact JSON files into public/data for the static site.
//
// Usage: npm run data
//
// Source: https://github.com/pvpoke/pvpoke (src/data/...)
// We read the GitHub repo, not the live pvpoke.com site.

import { mkdir, writeFile, rm } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "data");
const REPO = "pvpoke/pvpoke";
const BRANCH = "master";
const RAW = `https://raw.githubusercontent.com/${REPO}/${BRANCH}`;

// The three main leagues are not listed in gamemaster "formats"; their
// rankings live under the "all" cup.
const MAIN_LEAGUES = [
  { cup: "all", cp: 1500, title: "Great League", rules: ["Pokémon must be at or below 1,500 CP."] },
  { cup: "all", cp: 2500, title: "Ultra League", rules: ["Pokémon must be at or below 2,500 CP."] },
  { cup: "all", cp: 10000, title: "Master League", rules: ["No CP limit."] },
];

const TOP_MOVES = 4; // how many move-usage entries to keep per Pokémon

async function getJson(url) {
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.json();
}

async function getText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.text();
}

function compactPokemon(p) {
  const out = {
    id: p.speciesId,
    name: p.speciesName,
    dex: p.dex,
    types: p.types.filter((t) => t && t !== "none"),
    base: [p.baseStats.atk, p.baseStats.def, p.baseStats.hp],
    fast: p.fastMoves ?? [],
    charged: p.chargedMoves ?? [],
  };
  const elite = [...(p.eliteMoves ?? []), ...(p.legacyMoves ?? [])];
  if (elite.length) out.elite = [...new Set(elite)];
  if (p.tags?.length) out.tags = p.tags;
  if (p.family?.parent) out.parent = p.family.parent;
  if (p.family?.evolutions?.length) out.evolutions = p.family.evolutions;
  // PvPoke's default PvP IVs per league: [level, atk, def, hp]
  const def = {};
  for (const cp of [1500, 2500]) {
    const d = p.defaultIVs?.[`cp${cp}`];
    if (Array.isArray(d) && d.length === 4) def[cp] = d;
  }
  if (Object.keys(def).length) out.def = def;
  return out;
}

function compactMove(m) {
  return {
    name: m.name,
    type: m.type,
    power: m.power,
    energy: m.energy,
    energyGain: m.energyGain,
    turns: m.turns ?? 1,
  };
}

function compactRanking(r) {
  const top = (list) =>
    (list ?? []).slice(0, TOP_MOVES).map((m) => m.moveId);
  return {
    id: r.speciesId,
    score: r.score,
    moveset: r.moveset,
    fastUse: top(r.moves?.fastMoves),
    chargedUse: top(r.moves?.chargedMoves),
    wins: (r.matchups ?? []).map((m) => [m.opponent, m.rating]),
    losses: (r.counters ?? []).map((m) => [m.opponent, m.rating]),
  };
}

const TAG_NAMES = {
  shadow: "Shadow", mega: "Mega", legendary: "Legendary", mythical: "Mythical", ultrabeast: "Ultra Beast",
};

function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function cpRule(cp) {
  return cp >= 10000 ? "No CP limit." : `Pokémon must be at or below ${cp.toLocaleString("en-US")} CP.`;
}

/** Readable rules from PvPoke's cup include/exclude filters (used when a format has no rules text). */
function rulesFromCup(cupDef, cp, nameById) {
  const rules = [cpRule(cp)];
  if (!cupDef) return rules;
  // List names, folding "X (Shadow)" / "X (Mega)" into "X" only when X itself is in the same list
  // (so a ban on just Mega Greninja still reads "Greninja (Mega)").
  const names = (ids) => {
    const set = new Set(ids);
    const out = [];
    for (const id of ids) {
      const base = id.replace(/_(shadow|mega|mega_x|mega_y|primal)$/, "");
      if (base !== id && set.has(base)) continue;
      const n = nameById.get(id) ?? id;
      if (!out.includes(n)) out.push(n);
    }
    return out.join(", ");
  };
  const get = (list, type) => (list ?? []).filter((x) => x.filterType === type && x.values?.length).flatMap((x) => x.values);
  const incTypes = get(cupDef.include, "type");
  const incIds = get(cupDef.include, "id");
  const incTags = get(cupDef.include, "tag");
  if (incTypes.length) rules.push(`Allowed types: ${incTypes.map(cap).join(", ")}.`);
  if (incTags.length) rules.push(`Allowed categories: ${incTags.map((t) => TAG_NAMES[t] ?? cap(t)).join(", ")}.`);
  if (incIds.length) {
    rules.push(incTypes.length || incTags.length
      ? `Also allowed: ${names(incIds)}.`
      : `Only these Pokémon are allowed: ${names(incIds)}.`);
  }
  const exTags = get(cupDef.exclude, "tag");
  const exTypes = get(cupDef.exclude, "type");
  const exIds = get(cupDef.exclude, "id");
  if (exTags.length) rules.push(`Not allowed: ${exTags.map((t) => TAG_NAMES[t] ?? cap(t)).join(", ")} Pokémon.`);
  if (exTypes.length) rules.push(`Banned types: ${exTypes.map(cap).join(", ")}.`);
  if (exIds.length) rules.push(`Banned Pokémon: ${names(exIds)}.`);
  if (get(cupDef.exclude, "move").length) rules.push("Some moves are banned.");
  if (get(cupDef.include, "evolution").length || get(cupDef.exclude, "evolution").length) {
    rules.push("Special evolution-stage rules apply.");
  }
  return rules;
}

async function main() {
  console.log(`Fetching gamemaster from ${REPO}…`);
  const gm = await getJson(`${RAW}/src/data/gamemaster.json`);
  if (!gm) throw new Error("gamemaster.json not found");

  const commit = await getJson(
    `https://api.github.com/repos/${REPO}/commits/${BRANCH}`,
  ).catch(() => null);

  const pokemon = gm.pokemon
    .filter((p) => p.released !== false)
    .map(compactPokemon);
  const nameById = new Map(gm.pokemon.map((p) => [p.speciesId, p.speciesName]));
  const moves = Object.fromEntries(gm.moves.map((m) => [m.moveId, compactMove(m)]));

  // Seasonal / special formats PvPoke currently shows.
  const seasonal = gm.formats
    .filter((f) => f.cup !== "custom" && f.showFormat !== false && !f.hideRankings)
    .map((f) => ({
      cup: f.cup,
      cp: f.cp,
      title: f.title,
      rules: f.rules?.length ? f.rules : rulesFromCup(gm.cups.find((c) => c.name === f.cup), f.cp, nameById),
    }));

  await rm(join(OUT, "rankings"), { recursive: true, force: true });
  await mkdir(join(OUT, "rankings"), { recursive: true });

  const leagues = [];
  for (const [group, list] of [["main", MAIN_LEAGUES], ["cup", seasonal]]) {
    for (const l of list) {
      const key = `${l.cup}-${l.cp}`;
      if (leagues.some((x) => x.key === key)) continue;
      const url = `${RAW}/src/data/rankings/${l.cup}/overall/rankings-${l.cp}.json`;
      const rankings = await getJson(url);
      if (!rankings?.length) {
        console.warn(`  skip ${l.title} (${key}): no rankings`);
        continue;
      }
      await writeFile(
        join(OUT, "rankings", `${key}.json`),
        JSON.stringify(rankings.map(compactRanking)),
      );
      leagues.push({ key, cup: l.cup, cp: l.cp, title: l.title, group, rules: l.rules ?? [] });
      console.log(`  ${l.title} (${key}): ${rankings.length} ranked`);
    }
  }

  const license = await getText(`${RAW}/LICENSE`);

  await writeFile(join(OUT, "pokemon.json"), JSON.stringify(pokemon));
  await writeFile(join(OUT, "moves.json"), JSON.stringify(moves));
  await writeFile(join(OUT, "leagues.json"), JSON.stringify(leagues, null, 1));
  await writeFile(
    join(OUT, "meta.json"),
    JSON.stringify(
      {
        fetchedAt: new Date().toISOString(),
        source: `https://github.com/${REPO}`,
        commit: commit?.sha ?? null,
        gamemasterTimestamp: gm.timestamp ?? null,
      },
      null,
      1,
    ),
  );
  await writeFile(join(ROOT, "public", "PVPOKE_LICENSE.txt"), license);

  console.log(`Done: ${pokemon.length} Pokémon, ${Object.keys(moves).length} moves, ${leagues.length} leagues.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
