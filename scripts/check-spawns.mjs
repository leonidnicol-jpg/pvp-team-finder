// Validates public/data/spawns.json against the Pokémon list from PvPoke.
// Run: npm run check-spawns   (also runs automatically before `npm run build`)
import { readFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "data");
const pokemon = JSON.parse(await readFile(join(DATA, "pokemon.json"), "utf8"));
const spawns = JSON.parse(await readFile(join(DATA, "spawns.json"), "utf8"));
const ids = new Set(pokemon.map((p) => p.id));

const bad = spawns.spawns.filter((id) => !ids.has(id));
if (bad.length) {
  console.error("Unknown Pokémon ids in spawns.json:");
  for (const id of bad) {
    const guess = pokemon
      .filter((p) => p.id.includes(id.split("_")[0]) || p.name.toLowerCase().includes(id.toLowerCase()))
      .slice(0, 5)
      .map((p) => p.id);
    console.error(`  "${id}"${guess.length ? `  → did you mean: ${guess.join(", ")}` : ""}`);
  }
  process.exit(1);
}
if (spawns.sample) console.warn("⚠ spawns.json is marked as SAMPLE data (\"sample\": true).");
console.log(`spawns.json OK: ${spawns.spawns.length} Pokémon, updated ${spawns.updated}.`);
