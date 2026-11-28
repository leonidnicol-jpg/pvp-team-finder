import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { GameData, League, Pokemon, Ranking } from "../src/lib/types";

const DATA = join(__dirname, "..", "public", "data");
const read = (f: string) => JSON.parse(readFileSync(join(DATA, f), "utf8"));

export function loadData(): GameData {
  const pokemon: Pokemon[] = read("pokemon.json");
  return {
    pokemon,
    pokemonById: new Map(pokemon.map((p) => [p.id, p])),
    moves: read("moves.json"),
    leagues: read("leagues.json"),
    spawns: read("spawns.json"),
    meta: read("meta.json"),
    sprites: existsSync(join(DATA, "sprites.json")) ? read("sprites.json") : {},
  };
}

export function loadRankings(league: League): Ranking[] {
  return read(`rankings/${league.key}.json`);
}
