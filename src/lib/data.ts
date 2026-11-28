import type { GameData, League, OwnedEntry, Pokemon, Ranking } from "./types";

const BASE = `${import.meta.env.BASE_URL}data/`;

async function getJson<T>(file: string): Promise<T> {
  const res = await fetch(BASE + file);
  if (!res.ok) throw new Error(`Could not load ${file} (${res.status})`);
  return res.json() as Promise<T>;
}

export async function loadGameData(): Promise<GameData> {
  const [pokemon, moves, leagues, spawns, meta, sprites] = await Promise.all([
    getJson<Pokemon[]>("pokemon.json"),
    getJson<GameData["moves"]>("moves.json"),
    getJson<League[]>("leagues.json"),
    getJson<GameData["spawns"]>("spawns.json"),
    getJson<GameData["meta"]>("meta.json"),
    // Pictures are optional: without sprites.json the site shows coloured circles instead.
    getJson<GameData["sprites"]>("sprites.json").catch(() => ({})),
  ]);
  return { pokemon, pokemonById: new Map(pokemon.map((p) => [p.id, p])), moves, leagues, spawns, meta, sprites };
}

const rankingCache = new Map<string, Promise<Ranking[]>>();

export function loadRankings(league: League): Promise<Ranking[]> {
  let p = rankingCache.get(league.key);
  if (!p) {
    p = getJson<Ranking[]>(`rankings/${league.key}.json`);
    p.catch(() => rankingCache.delete(league.key));
    rankingCache.set(league.key, p);
  }
  return p;
}

// ---------- browser storage ----------
// Storage can be unavailable (privacy modes, blocked cookies), so every access is guarded:
// the site still works, it just won't remember anything.

const OWNED_KEY = "pvp-team-finder:owned";
const LEAGUE_KEY = "pvp-team-finder:league";
const ADD_COUNT_KEY = "pvp-team-finder:addCount";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore: storage full or unavailable
  }
}

export function loadOwned(): OwnedEntry[] {
  try {
    const raw = JSON.parse(read(OWNED_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((o) => typeof o?.id === "string" && typeof o?.uid === "string")
      .map((o) => {
        const ivsOk =
          Array.isArray(o.ivs) && o.ivs.length === 3 && o.ivs.every((v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 15);
        return ivsOk ? { uid: o.uid, id: o.id, ivs: o.ivs } : { uid: o.uid, id: o.id };
      });
  } catch {
    return [];
  }
}

export function saveOwned(list: OwnedEntry[]) {
  // Half-typed IVs (draft) aren't worth keeping.
  write(OWNED_KEY, JSON.stringify(list.map(({ uid, id, ivs }) => (ivs ? { uid, id, ivs } : { uid, id }))));
}

export function loadLeagueKey(): string | null {
  return read(LEAGUE_KEY);
}

export function saveLeagueKey(key: string) {
  write(LEAGUE_KEY, key);
}

/** How many new Pokémon the "Best upgrade" team may add (default 2). */
export function loadAddCount(): 1 | 2 {
  return read(ADD_COUNT_KEY) === "1" ? 1 : 2;
}

export function saveAddCount(n: 1 | 2) {
  write(ADD_COUNT_KEY, String(n));
}
