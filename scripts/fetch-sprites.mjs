// Downloads a small picture for every Pokémon in public/data/pokemon.json.
//
// Usage: npm run sprites   (run after `npm run data`; only missing pictures are downloaded)
//
// Pictures come from PokéAPI's sprite collection (https://github.com/PokeAPI/sprites),
// "Pokémon HOME" renders, shrunk to 128×128 WebP. The artwork itself is
// © Nintendo / Creatures Inc. / GAME FREAK inc. / The Pokémon Company.
//
// Output:
//   public/sprites/<pokeapi id>.webp
//   public/data/sprites.json   { "<pvpoke species id>": <pokeapi id> }

import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "public", "data");
const OUT = join(ROOT, "public", "sprites");
const SPRITES = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon";
const SOURCES = [`${SPRITES}/other/home`, `${SPRITES}/other/official-artwork`, SPRITES];
const SIZE = 128;
const CONCURRENCY = 8;

// PvPoke form suffixes → PokéAPI form names
const REGIONS = [
  ["_alolan", "-alola"],
  ["_galarian", "-galar"],
  ["_hisuian", "-hisui"],
  ["_paldean", "-paldea"],
];

/** PokéAPI names to try for a PvPoke species id, most specific first. */
function candidateNames(speciesId) {
  let n = speciesId.replace(/_shadow$/, ""); // Shadow Pokémon look the same; the site adds a glow
  for (const [a, b] of REGIONS) n = n.replace(a, b);
  n = n.replace(/_/g, "-");
  const parts = n.split("-");
  const out = [];
  // e.g. necrozma-dawn-wings → necrozma-dawn → necrozma
  for (let k = parts.length; k >= 1; k--) out.push(parts.slice(0, k).join("-"));
  return out;
}

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function fetchWithRetry(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await new Promise((r) => setTimeout(r, 500 * i));
    }
  }
}

async function makeSprite(pokeapiId) {
  const file = join(OUT, `${pokeapiId}.webp`);
  if (await exists(file)) return true;
  for (const base of SOURCES) {
    const buf = await fetchWithRetry(`${base}/${pokeapiId}.png`);
    if (!buf) continue;
    const inner = SIZE - 8;
    await sharp(buf)
      .trim({ threshold: 1 }) // drop empty transparent margins so every Pokémon fills the frame
      .resize(inner, inner, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .extend({ top: 4, bottom: 4, left: 4, right: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 82, effort: 5 })
      .toFile(file);
    return true;
  }
  return false;
}

async function main() {
  const pokemon = JSON.parse(await readFile(join(DATA, "pokemon.json"), "utf8"));
  await mkdir(OUT, { recursive: true });

  console.log("Fetching the PokéAPI Pokémon list…");
  const list = await (await fetch("https://pokeapi.co/api/v2/pokemon?limit=5000")).json();
  const idByName = new Map(
    list.results.map((r) => [r.name, Number(r.url.match(/\/pokemon\/(\d+)\/?$/)[1])]),
  );

  // Map every PvPoke species to a PokéAPI id (form-specific when possible, else the species' default).
  const mapping = {};
  for (const p of pokemon) {
    const name = candidateNames(p.id).find((n) => idByName.has(n));
    mapping[p.id] = name ? idByName.get(name) : p.dex;
  }

  const ids = [...new Set(Object.values(mapping))];
  console.log(`${pokemon.length} Pokémon → ${ids.length} pictures`);

  const missing = new Set();
  let done = 0;
  const queue = [...ids];
  async function worker() {
    while (queue.length) {
      const id = queue.shift();
      try {
        if (!(await makeSprite(id))) missing.add(id);
      } catch (e) {
        console.warn(`  failed ${id}: ${e.message}`);
        missing.add(id);
      }
      if (++done % 100 === 0) console.log(`  ${done}/${ids.length}`);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const sprites = Object.fromEntries(Object.entries(mapping).filter(([, id]) => !missing.has(id)));
  await writeFile(join(DATA, "sprites.json"), JSON.stringify(sprites));
  console.log(`Done: ${Object.keys(sprites).length} Pokémon have pictures, ${missing.size} pictures unavailable.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
