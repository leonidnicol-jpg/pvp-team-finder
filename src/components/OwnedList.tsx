import { useId, useMemo, useState } from "react";
import type { Candidate } from "../lib/team";
import type { GameData, IVs, OwnedEntry, Pokemon } from "../lib/types";
import { Icon } from "./Icon";
import { PokemonImage } from "./PokemonImage";
import { SHOW_POKEMON_IMAGES } from "../lib/config";
import { TypeBadges } from "./TypeBadge";

interface Props {
  data: GameData;
  owned: OwnedEntry[];
  onChange: (list: OwnedEntry[]) => void;
  /** Best use of each owned Pokémon in the current league (null = not ranked). Undefined while calculating. */
  status?: Record<string, Candidate | null>;
  leagueTitle: string;
}

const MAX_SUGGESTIONS = 8;
const EXAMPLE: OwnedEntry[] = [
  { uid: "ex1", id: "marill", ivs: [0, 15, 15] },
  { uid: "ex2", id: "meditite" },
  { uid: "ex3", id: "skarmory" },
  { uid: "ex4", id: "lanturn" },
  { uid: "ex5", id: "swampert" },
  { uid: "ex6", id: "gengar" },
];

function search(pokemon: Pokemon[], q: string): Pokemon[] {
  const query = q.trim().toLowerCase();
  if (!query) return [];
  const starts: Pokemon[] = [];
  const contains: Pokemon[] = [];
  for (const p of pokemon) {
    if (/_mega|_primal/.test(p.id)) continue; // you own the base form; Mega/Primal is temporary
    const name = p.name.toLowerCase();
    if (name.startsWith(query)) starts.push(p);
    else if (name.includes(query) || String(p.dex) === query) contains.push(p);
  }
  return [...starts, ...contains].slice(0, MAX_SUGGESTIONS);
}

function newUid() {
  return Math.random().toString(36).slice(2, 10);
}

function StatusLine({ entry, best, leagueTitle }: { entry: OwnedEntry; best: Candidate | null | undefined; leagueTitle: string }) {
  if (best === undefined) return null;
  if (best === null) {
    return <span className="owned-status off">Not ranked in {leagueTitle} (not allowed or too weak)</span>;
  }
  const parts = [best.id !== entry.id ? `Evolves into ${best.name} (#${best.rank})` : `Ranked #${best.rank}`];
  if (best.ivPct !== undefined) parts.push(`IVs ${best.ivPct}% of best`);
  return <span className="owned-status on">{parts.join(" · ")}</span>;
}

export function OwnedList({ data, owned, onChange, status, leagueTitle }: Props) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const results = useMemo(() => search(data.pokemon, query), [data.pokemon, query]);
  const listId = useId();

  const add = (p: Pokemon) => {
    onChange([...owned, { uid: newUid(), id: p.id }]);
    setQuery("");
    setActive(0);
  };

  const setIV = (uid: string, index: number, raw: string) => {
    onChange(
      owned.map((o) => {
        if (o.uid !== uid) return o;
        const ivs: (number | null)[] = o.ivs ? [...o.ivs] : [...(o.draft ?? [null, null, null])];
        const n = raw === "" ? null : Math.max(0, Math.min(15, Math.round(Number(raw))));
        ivs[index] = n !== null && Number.isFinite(n) ? n : null;
        // IVs only count once all three are filled in.
        return ivs.every((v) => v !== null)
          ? { uid: o.uid, id: o.id, ivs: ivs as IVs }
          : { uid: o.uid, id: o.id, draft: ivs };
      }),
    );
  };

  return (
    <section className="panel owned-panel" aria-labelledby="owned-heading">
      <div className="panel-head">
        <h2 id="owned-heading">
          Your Pokémon {owned.length > 0 && <span className="count">{owned.length}</span>}
        </h2>
        {owned.length > 0 && (
          <button type="button" className="link" onClick={() => confirm("Remove all your Pokémon?") && onChange([])}>
            Clear all
          </button>
        )}
      </div>

      <div className="search">
        <Icon name="search" className="search-icon" />
        <input
          type="search"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-activedescendant={results[active] ? `${listId}-${results[active].id}` : undefined}
          aria-label="Search Pokémon to add"
          placeholder="Add a Pokémon, e.g. Medicham"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, results.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && results[active]) add(results[active]);
            else if (e.key === "Escape") setQuery("");
          }}
        />
        {results.length > 0 && (
          <ul className="suggestions" role="listbox" id={listId}>
            {results.map((p, i) => (
              <li
                key={p.id}
                id={`${listId}-${p.id}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? "active" : ""}
                onMouseDown={(e) => {
                  e.preventDefault();
                  add(p);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <PokemonImage id={p.id} size={34} />
                <span className="sugg-name">
                  {p.name} <span className="dex">#{p.dex}</span>
                </span>
                <TypeBadges types={p.types} small />
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="muted small">
        IVs are optional (Attack / Defense / HP, 0–15) but make scores more accurate. Evolutions are considered
        automatically.
      </p>

      {owned.length === 0 ? (
        <div className="empty-state compact">
          {SHOW_POKEMON_IMAGES && (
          <div className="empty-art" aria-hidden="true">
            <PokemonImage id="azumarill" size={56} />
            <PokemonImage id="medicham" size={64} />
            <PokemonImage id="skarmory" size={56} />
          </div>
          )}
          <p>Add the Pokémon you have to see your best team.</p>
          <button type="button" className="button secondary" onClick={() => onChange(EXAMPLE.map((e) => ({ ...e, uid: newUid() })))}>
            Try an example collection
          </button>
        </div>
      ) : (
        <ul className="owned">
          {owned.map((o) => {
            const p = data.pokemonById.get(o.id);
            const vals = o.ivs ?? o.draft ?? [null, null, null];
            const name = p?.name ?? o.id;
            return (
              <li key={o.uid}>
                <PokemonImage id={o.id} size={52} className="owned-img" />
                <div className="owned-main">
                  <div className="owned-name">
                    <strong>{name}</strong>
                    {p && <TypeBadges types={p.types} small />}
                  </div>
                  <StatusLine entry={o} best={status ? (status[o.uid] ?? null) : undefined} leagueTitle={leagueTitle} />
                </div>
                <div className="ivs" role="group" aria-label={`${name} IVs (optional)`}>
                  {(["Atk", "Def", "HP"] as const).map((label, i) => (
                    <label key={label}>
                      <span>{label}</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={15}
                        placeholder="–"
                        aria-label={`${name} ${label} IV`}
                        value={vals[i] ?? ""}
                        onChange={(e) => setIV(o.uid, i, e.target.value)}
                      />
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Remove ${name}`}
                  onClick={() => onChange(owned.filter((x) => x.uid !== o.uid))}
                >
                  <Icon name="close" size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
