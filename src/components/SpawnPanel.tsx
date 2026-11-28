import type { GameData } from "../lib/types";
import { Icon } from "./Icon";
import { PokemonImage } from "./PokemonImage";

function formatDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function SpawnPanel({ data }: { data: GameData }) {
  const { spawns } = data;
  return (
    <section className="panel spawns-panel" aria-labelledby="spawns-heading">
      <div className="panel-head">
        <h2 id="spawns-heading">
          <Icon name="sparkle" size={16} /> Boosted spawns
        </h2>
        <span className="muted small">Updated {formatDate(spawns.updated)}</span>
      </div>
      {spawns.sample && <p className="notice">{spawns.label ?? "Sample spawn list, not the current spawns."}</p>}
      {spawns.spawns.length === 0 ? (
        <p className="muted">No boosted spawns listed right now.</p>
      ) : (
        <ul className="spawn-chips">
          {spawns.spawns.map((id) => {
            const p = data.pokemonById.get(id);
            return (
              <li key={id}>
                <PokemonImage id={id} size={30} />
                {p?.name ?? id}
              </li>
            );
          })}
        </ul>
      )}
      <p className="muted small">
        These spawn more often everywhere. Other Pokémon also appear depending on your area. Evolutions are included in
        the wild team.
      </p>
    </section>
  );
}
