// Shapes of the compact JSON files in public/data (written by scripts/fetch-data.mjs).

export interface Pokemon {
  id: string;
  name: string;
  dex: number;
  types: string[];
  base: [number, number, number]; // atk, def, hp
  fast: string[];
  charged: string[];
  elite?: string[]; // Elite TM / legacy moves
  tags?: string[];
  parent?: string;
  evolutions?: string[];
  /** PvPoke's default PvP IVs per CP cap ("1500", "2500"): [level, atk, def, hp] */
  def?: Record<string, [number, number, number, number]>;
}

export interface Move {
  name: string;
  type: string;
  power: number;
  energy: number;
  energyGain: number;
  turns: number;
}

export interface League {
  key: string;
  cup: string;
  cp: number;
  title: string;
  group: "main" | "cup";
  rules: string[];
}

export interface Ranking {
  id: string;
  score: number;
  moveset: string[]; // [fast, charged1, charged2]
  fastUse: string[];
  chargedUse: string[];
  wins: [string, number][]; // best matchups, rating 0-1000 (500 = even)
  losses: [string, number][]; // worst matchups
}

export interface Spawns {
  sample?: boolean;
  updated: string;
  label?: string;
  spawns: string[];
}

export type IVs = [number, number, number];

export interface OwnedEntry {
  uid: string;
  id: string;
  ivs?: IVs;
  /** IVs while the user is still typing (not all three filled in yet). */
  draft?: (number | null)[];
}

export interface GameData {
  pokemon: Pokemon[];
  pokemonById: Map<string, Pokemon>;
  moves: Record<string, Move>;
  leagues: League[];
  spawns: Spawns;
  meta: { fetchedAt: string; commit: string | null };
  /** PvPoke species id → picture file id in public/sprites (missing = no picture). */
  sprites: Record<string, number>;
}
