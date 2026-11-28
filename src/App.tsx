import { useEffect, useMemo, useState } from "react";
import {
  loadAddCount, loadGameData, loadLeagueKey, loadOwned, loadRankings, saveAddCount, saveLeagueKey, saveOwned,
} from "./lib/data";
import {
  baseSpecies, bestAdditions, bestTeam, makeContext, metaCandidates, ownedCandidates, wildCandidates,
  type Addition, type Candidate, type TeamResult,
} from "./lib/team";
import type { GameData, League, OwnedEntry, Ranking } from "./lib/types";
import { AdSlot } from "./components/AdSlot";
import { Icon, Logo, type IconName } from "./components/Icon";
import { LeaguePicker } from "./components/LeaguePicker";
import { OwnedList } from "./components/OwnedList";
import { RatingRing } from "./components/RatingRing";
import { SpawnPanel } from "./components/SpawnPanel";
import { isComplete, TeamCard } from "./components/TeamCard";
import { GameDataContext, PokemonImage } from "./components/PokemonImage";
import { typeColor } from "./components/TypeBadge";
import { SHOW_POKEMON_IMAGES } from "./lib/config";

interface Results {
  leagueKey: string;
  mine: TeamResult | null;
  upgrade: TeamResult | null;
  additions: Addition[];
  wild: TeamResult | null;
  status: Record<string, Candidate | null>;
  addCount: 1 | 2; // new Pokémon the upgrade team was allowed
}

function compute(
  data: GameData,
  league: League,
  rankings: Ranking[],
  owned: OwnedEntry[],
  addCount: 1 | 2,
): Results {
  const ctx = makeContext(data, league, rankings);
  const ownedPool = ownedCandidates(ctx, owned);

  // How each owned Pokémon does in this league (null = not ranked).
  const status: Record<string, Candidate | null> = {};
  for (const o of owned) status[o.uid] = null;
  for (const c of ownedPool) {
    const cur = status[c.ownedUid!];
    if (!cur || c.score > cur.score) status[c.ownedUid!] = c;
  }

  const mine = bestTeam(ctx, ownedPool);
  const ownedSpecies = new Set(ownedPool.map((c) => baseSpecies(c.id)));
  const upgrade = bestTeam(ctx, [...ownedPool, ...metaCandidates(ctx, ownedSpecies)], {
    maxNew: ownedPool.length ? addCount : 3,
  });
  const additions = mine ? bestAdditions(ctx, ownedPool, mine.rating) : [];
  const wild = bestTeam(ctx, wildCandidates(ctx, data.spawns.spawns));
  return { leagueKey: league.key, mine, upgrade, additions, wild, status, addCount };
}

function AddCountPicker({
  value,
  onChange,
  team,
}: {
  value: 1 | 2;
  onChange: (n: 1 | 2) => void;
  team: TeamResult | null;
}) {
  const added = team ? team.members.filter((m) => m.source !== "owned").length : 0;
  let note: string | null = null;
  if (team && added === 0) note = "Your own team is already the best option here.";
  else if (team && added < value) note = "A second new Pokémon wouldn't raise the rating.";
  return (
    <div className="add-count">
      <span id="add-count-label" className="add-count-label">
        Pokémon to add
      </span>
      <div className="segmented" role="radiogroup" aria-labelledby="add-count-label">
        {([1, 2] as const).map((n) => (
          <label key={n} className={value === n ? "on" : ""}>
            <input type="radio" name="add-count" value={n} checked={value === n} onChange={() => onChange(n)} />
            <span>{n}</span>
          </label>
        ))}
      </div>
      {note && <span className="muted small">{note}</span>}
    </div>
  );
}

function SummaryItem({
  href,
  title,
  team,
  icon,
  tone,
  rated = true,
}: {
  href: string;
  title: string;
  team: TeamResult | null;
  icon: IconName;
  tone: "mine" | "upgrade" | "wild";
  rated?: boolean;
}) {
  const showRing = rated && isComplete(team);
  const missing = team && rated && !isComplete(team) ? 3 - team.members.length : 0;
  const names = team ? team.members.map((m) => m.name).join(", ") : "";
  return (
    <a className={`summary-item ${tone}`} href={href} title={names || undefined}>
      {showRing && team ? (
        <RatingRing value={team.rating} size={52} showLabel={false} />
      ) : (
        <span className="summary-icon" aria-hidden="true">
          <Icon name={icon} size={22} />
        </span>
      )}
      <span className="summary-text">
        <strong>{title}</strong>
        {team ? (
          <span className="summary-team">
            <span className="summary-faces" aria-label={names}>
              {team.members.map((m) => (
                <PokemonImage key={m.key} id={m.id} size={30} />
              ))}
            </span>
            {missing > 0 && <span className="summary-hint">Add {missing} more for a rating</span>}
          </span>
        ) : (
          <span className="summary-hint">No team yet</span>
        )}
      </span>
    </a>
  );
}

/** The league's current top 3, shown in the header (#1 in the middle). */
function Showcase({ data, league, top }: { data: GameData; league: League; top: Ranking[] }) {
  if (top.length < 3) return <div className="showcase" aria-hidden="true" />;
  const order = [top[1], top[0], top[2]];
  return (
    <figure className="showcase">
      <div className="orbs">
        {order.map((r) => {
          const p = data.pokemonById.get(r.id);
          const t1 = p?.types[0] ?? "normal";
          const t2 = p?.types[1] ?? t1;
          const rank = top.indexOf(r) + 1;
          return (
            <div
              key={r.id}
              className={`orb orb-${rank}`}
              style={{ ["--t1" as string]: typeColor(t1), ["--t2" as string]: typeColor(t2) }}
            >
              <PokemonImage id={r.id} size={rank === 1 ? 128 : 92} alt={p?.name ?? r.id} />
              <span className="orb-label">
                <b>#{rank}</b> {p?.name ?? r.id}
              </span>
            </div>
          );
        })}
      </div>
      <figcaption>Top of the {league.title} rankings right now</figcaption>
    </figure>
  );
}

function Skeleton() {
  return (
    <div className="teams" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="team-card skeleton">
          <div className="sk sk-title" />
          <div className="sk-grid">
            <div className="sk sk-tile" />
            <div className="sk sk-tile" />
            <div className="sk sk-tile" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [data, setData] = useState<GameData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [leagueKey, setLeagueKey] = useState<string>(() => loadLeagueKey() ?? "all-1500");
  const [rankings, setRankings] = useState<{ key: string; list: Ranking[] } | null>(null);
  const [owned, setOwned] = useState<OwnedEntry[]>(loadOwned);
  const [results, setResults] = useState<Results | null>(null);
  const [addCount, setAddCount] = useState<1 | 2>(loadAddCount);

  useEffect(() => {
    loadGameData().then(setData, (e) => setError(String(e)));
  }, []);

  const league: League | undefined = useMemo(
    () => data?.leagues.find((l) => l.key === leagueKey) ?? data?.leagues[0],
    [data, leagueKey],
  );

  useEffect(() => {
    if (!league) return;
    document.title = `${league.title} team builder · PvP Team Finder`;
    let cancelled = false;
    loadRankings(league).then(
      (list) => !cancelled && setRankings({ key: league.key, list }),
      (e) => !cancelled && setError(String(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [league]);

  useEffect(() => saveOwned(owned), [owned]);

  // Re-run the search only when something that affects it changes (not on half-typed IVs).
  const ownedKey = JSON.stringify(owned.map((o) => [o.uid, o.id, o.ivs]));

  useEffect(() => {
    if (!data || !league || rankings?.key !== league.key) return;
    // Let the browser paint the loading state before the search runs.
    const timer = setTimeout(() => setResults(compute(data, league, rankings.list, owned, addCount)), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, league, rankings, ownedKey, addCount]);

  if (error) {
    return (
      <div className="page">
        <p className="notice error">Something went wrong loading the data: {error}</p>
      </div>
    );
  }
  if (!data || !league) {
    return (
      <div className="page">
        <p className="loading">Loading Pokémon data…</p>
      </div>
    );
  }

  const ready = results && results.leagueKey === league.key && rankings?.key === league.key ? results : null;
  const hasOwned = owned.length > 0;

  const top3 = rankings?.key === league.key ? rankings.list.slice(0, 3) : [];

  return (
    <GameDataContext.Provider value={data}>
      <header className="hero">
        <div className="hero-inner">
          <div className="brand">
            <Logo />
            <span>PvP Team Finder</span>
          </div>
          <div className={`hero-grid${SHOW_POKEMON_IMAGES ? "" : " no-showcase"}`}>
            <div className="hero-text">
              <h1>Build a winning team for GO Battle League</h1>
              <p>
                Pick a league and add the Pokémon you have. You get three teams: your best, the best upgrade,
                and one you can catch right now.
              </p>
              <ol className="steps" aria-label="How it works">
                <li>
                  <span>1</span>Pick a league or cup
                </li>
                <li>
                  <span>2</span>Add the Pokémon you own
                </li>
                <li>
                  <span>3</span>Compare the three teams
                </li>
              </ol>
            </div>
            {SHOW_POKEMON_IMAGES && <Showcase data={data} league={league} top={top3} />}
          </div>
        </div>
      </header>

      <div className="page">
        <LeaguePicker
          key={league.key}
          leagues={data.leagues}
          current={league}
          onChange={(key) => {
            setLeagueKey(key);
            saveLeagueKey(key);
          }}
        />

        <div className="layout">
          <aside className="sidebar">
            <OwnedList
              data={data}
              owned={owned}
              onChange={setOwned}
              status={ready?.status}
              leagueTitle={league.title}
            />
            <SpawnPanel data={data} />
            <AdSlot id="sidebar" />
          </aside>

          <main aria-busy={!ready} aria-live="polite">
            {!ready ? (
              <Skeleton />
            ) : (
              <>
                <nav className="summary" aria-label="Teams">
                  <SummaryItem href="#team-mine" title="Your best team" team={ready.mine} icon="bag" tone="mine" />
                  <SummaryItem
                    href="#team-upgrade"
                    title={hasOwned ? "Best upgrade" : "Best possible"}
                    team={ready.upgrade}
                    icon="up"
                    tone="upgrade"
                  />
                  <SummaryItem href="#team-wild" title="Catch it now" team={ready.wild} icon="leaf" tone="wild" rated={false} />
                </nav>

                <div className="teams">
                  <TeamCard
                    id="team-mine"
                    icon="bag"
                    tone="mine"
                    title="Your best team"
                    subtitle="Only the Pokémon you own, exactly as you added them."
                    team={ready.mine}
                    data={data}
                    missingSlot="Add more Pokémon to fill this slot"
                    empty={
                      hasOwned ? (
                        <p>None of your Pokémon are ranked in {league.title}. Try another league or add more Pokémon.</p>
                      ) : (
                        <>
                          {SHOW_POKEMON_IMAGES && <PokemonImage id="snorlax" size={96} className="sleepy" />}
                          <p>
                            Add the Pokémon you have under "Your Pokémon" to see your best team and what to add next.
                          </p>
                        </>
                      )
                    }
                  />
                  <TeamCard
                    id="team-upgrade"
                    icon="up"
                    tone="upgrade"
                    title={hasOwned ? "Best upgrade" : "Best possible team"}
                    subtitle={
                      hasOwned
                        ? `Your Pokémon plus up to ${ready.addCount === 1 ? "1 new one" : "2 new ones"} worth getting.`
                        : "The strongest team for this league. Add your Pokémon to see upgrades for you."
                    }
                    team={ready.upgrade}
                    data={data}
                    missingSlot={
                      !hasOwned
                        ? "No more eligible Pokémon"
                        : ready.addCount === 1
                          ? "Allow 2 new Pokémon, or add more of yours, to fill this slot"
                          : "Add more of your Pokémon to fill this slot"
                    }
                    empty={<p>No team found for this league.</p>}
                    additions={ready.additions}
                    additionScores={isComplete(ready.mine)}
                    controls={
                      hasOwned && (
                        <AddCountPicker
                          value={addCount}
                          onChange={(n) => {
                            setAddCount(n);
                            saveAddCount(n);
                          }}
                          team={ready.addCount === addCount ? ready.upgrade : null}
                        />
                      )
                    }
                  />
                  <AdSlot id="between-teams" />
                  <TeamCard
                    id="team-wild"
                    icon="leaf"
                    tone="wild"
                    title="Catch it now"
                    subtitle="From the boosted spawns and their evolutions, with regular moves (no Elite TMs). Assumes you catch ones with good IVs."
                    team={ready.wild}
                    data={data}
                    missingSlot="No more boosted spawns are allowed here"
                    empty={<p>None of the boosted spawns are allowed in {league.title}.</p>}
                    unrated
                  />
                </div>
              </>
            )}

            <details className="method">
              <summary>
                <Icon name="info" size={16} /> How ratings work
              </summary>
              <p>
                <strong>100 is the strongest team we found for this league</strong> from its top-ranked Pokémon. Other
                teams are scored relative to it.
              </p>
              <ul>
                <li>
                  <strong>Pokémon strength (35%)</strong>: the average PvPoke ranking score of the three Pokémon,
                  adjusted for the IVs you enter.
                </li>
                <li>
                  <strong>Meta coverage (65%)</strong>: how well the team handles each of the league's top 50
                  Pokémon, weighted toward the most common ones. The best answer counts most, but the other two
                  members count too, since you can't always switch.
                </li>
                <li>
                  <strong>Shared weaknesses</strong>: points come off when two or more members are weak to a common
                  attacking type and nobody resists it.
                </li>
              </ul>
              <p>
                Only full teams of 3 get a rating. The "Catch it now" team isn't rated: it shows what you can build
                from today's boosted spawns.
              </p>
              <p className="muted">
                PvPoke publishes each Pokémon's 5 best and 5 worst matchups. The rest are estimated from move types and
                ranking scores, so ratings are a guide, not a battle simulation.
              </p>
            </details>
          </main>
        </div>
      </div>

      <footer className="site-footer">
        <div className="footer-inner">
          <p>
            Rankings and Pokémon data from{" "}
            <a href="https://pvpoke.com" target="_blank" rel="noreferrer">
              PvPoke
            </a>{" "}
            (<a href="./PVPOKE_LICENSE.txt">MIT license</a>, © pvpoke / PvPoke LLC), via its{" "}
            <a href="https://github.com/pvpoke/pvpoke" target="_blank" rel="noreferrer">
              open-source repository
            </a>
            . Data updated {new Date(data.meta.fetchedAt).toLocaleDateString()}.
          </p>
          {SHOW_POKEMON_IMAGES && (
            <p>
              Pokémon images © Nintendo, Creatures Inc., GAME FREAK inc. and The Pokémon Company, from{" "}
              <a href="https://github.com/PokeAPI/sprites" target="_blank" rel="noreferrer">
                PokéAPI's sprite collection
              </a>
              .
            </p>
          )}
          <p>
            Your Pokémon list is saved only in this browser and is never sent anywhere. The site counts visits
            anonymously with Vercel Analytics (no cookies).
          </p>
          <p>
            Unofficial fan site. Not affiliated with, endorsed by, or connected to Niantic, Nintendo, The Pokémon
            Company, Game Freak, or PvPoke. Pokémon and Pokémon GO are trademarks of their respective owners.
          </p>
        </div>
      </footer>
    </GameDataContext.Provider>
  );
}
