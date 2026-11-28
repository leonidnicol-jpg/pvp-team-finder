// CP / stat-product math for judging how good a Pokémon's IVs are in a league.
import type { IVs } from "./types";

// CP multipliers for levels 1, 1.5, … 51 (same table PvPoke uses).
export const CPM = [
  0.0939999967813491, 0.135137430784308, 0.166397869586944, 0.192650914456886, 0.215732470154762,
  0.236572655026622, 0.255720049142837, 0.27353038110077, 0.29024988412857, 0.306057381335773,
  0.321087598800659, 0.335445032295077, 0.349212676286697, 0.36245774877879, 0.375235587358474,
  0.387592411085168, 0.399567276239395, 0.41119354951725, 0.422500014305114, 0.432926413410414,
  0.443107545375824, 0.453059953871985, 0.46279838681221, 0.472336077786704, 0.481684952974319,
  0.490855810259008, 0.499858438968658, 0.508701756943992, 0.517393946647644, 0.525942508771329,
  0.534354329109191, 0.542635762230353, 0.550792694091796, 0.558830599438087, 0.566754519939422,
  0.574569148039264, 0.582278907299041, 0.589887911977272, 0.59740000963211, 0.604823657502073,
  0.61215728521347, 0.61940411056605, 0.626567125320434, 0.633649181622743, 0.640652954578399,
  0.647580963301656, 0.654435634613037, 0.661219263506722, 0.667934000492096, 0.674581899290818,
  0.681164920330047, 0.687684905887771, 0.694143652915954, 0.700542893277978, 0.706884205341339,
  0.713169102333341, 0.719399094581604, 0.725575616972598, 0.731700003147125, 0.734741011137376,
  0.737769484519958, 0.740785574597326, 0.743789434432983, 0.746781208702482, 0.749761044979095,
  0.752729105305821, 0.75568550825119, 0.758630366519684, 0.761563837528228, 0.764486065255226,
  0.767397165298461, 0.77029727397159, 0.77318650484085, 0.776064945942412, 0.778932750225067,
  0.781790064808426, 0.784636974334716, 0.787473583646825, 0.790300011634826, 0.792803950958807,
  0.795300006866455, 0.79780392148697, 0.800300002098083, 0.802803892322847, 0.805299997329711,
  0.807803863460723, 0.81029999256134, 0.812803834895026, 0.815299987792968, 0.817803806620319,
  0.820299983024597, 0.822803778631297, 0.825299978256225, 0.827803750922782, 0.830299973487854,
  0.832803753381377, 0.835300028324127, 0.837803755931569, 0.840300023555755, 0.842803729034748,
  0.845300018787384,
];

const MAX_LEVEL = 50;

export interface LeagueStats {
  level: number;
  cp: number;
  product: number; // atk * def * floor(hp)
}

export function calcCP(base: [number, number, number], ivs: IVs, cpm: number): number {
  const [a, d, h] = base;
  const cp = Math.floor(((a + ivs[0]) * Math.sqrt(d + ivs[1]) * Math.sqrt(h + ivs[2]) * cpm * cpm) / 10);
  return Math.max(cp, 10);
}

/** Highest level (≤ 50) that fits under the CP cap, and the stat product there. */
export function statsUnderCap(base: [number, number, number], ivs: IVs, cap: number): LeagueStats {
  const maxIdx = (MAX_LEVEL - 1) * 2;
  let i = maxIdx;
  if (cap < 10000 && calcCP(base, ivs, CPM[maxIdx]) > cap) {
    // CP rises with level, so binary-search the highest level that still fits.
    let lo = 0;
    let hi = maxIdx;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (calcCP(base, ivs, CPM[mid]) <= cap) lo = mid;
      else hi = mid - 1;
    }
    i = lo;
  }
  const cpm = CPM[i];
  const atk = (base[0] + ivs[0]) * cpm;
  const def = (base[1] + ivs[1]) * cpm;
  const hp = Math.max(Math.floor((base[2] + ivs[2]) * cpm), 10);
  return { level: i / 2 + 1, cp: calcCP(base, ivs, cpm), product: atk * def * hp };
}

const bestCache = new Map<string, number>();

/** Best possible stat product for a species in a league (over all 4096 IV spreads). */
export function bestProduct(base: [number, number, number], cap: number): number {
  const key = `${base.join(",")}@${cap}`;
  const hit = bestCache.get(key);
  if (hit !== undefined) return hit;
  let best = 0;
  if (cap >= 10000) {
    best = statsUnderCap(base, [15, 15, 15], cap).product;
  } else {
    for (let a = 0; a <= 15; a++)
      for (let d = 0; d <= 15; d++)
        for (let h = 0; h <= 15; h++) {
          const p = statsUnderCap(base, [a, d, h], cap).product;
          if (p > best) best = p;
        }
  }
  bestCache.set(key, best);
  return best;
}

/** IV quality in this league: 1.0 = best possible spread. */
export function ivRatio(base: [number, number, number], ivs: IVs, cap: number): number {
  return statsUnderCap(base, ivs, cap).product / bestProduct(base, cap);
}
