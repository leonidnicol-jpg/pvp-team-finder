import type { ReactNode } from "react";
import type { Addition, Candidate, TeamResult, ThreatInfo } from "../lib/team";
import type { GameData } from "../lib/types";
import { Icon, type IconName } from "./Icon";
import { PokemonImage } from "./PokemonImage";
import { RatingRing, ratingTier } from "./RatingRing";
import { TypeBadge, TypeBadges, typeColor } from "./TypeBadge";

const SOURCE_LABEL = { owned: "Yours", meta: "Get this", wild: "Catch" } as const;

function memberNotes(c: Candidate): string[] {
  const notes: string[] = [];
  if (c.source === "owned" && c.evolveFrom) notes.push(`Evolve your ${c.evolveFrom}`);
  if (c.source === "wild") notes.push(c.evolveFrom ? `Catch ${c.evolveFrom}, then evolve` : "Catch it in the wild");
  if (c.cp !== undefined) {
    notes.push(`Power up to level ${c.level} (${c.cp.toLocaleString("en-US")} CP)${c.xl ? ", needs XL Candy" : ""}`);
  } else if (c.xl) {
    notes.push(`Needs XL Candy (about level ${c.level})`);
  }
  if (c.obtain) notes.push(c.obtain);
  if (c.altMoves) notes.push("Regular moves shown: the best ones need an Elite TM");
  return notes;
}

function Member({ c, data }: { c: Candidate; data: GameData }) {
  const [fast, ...charged] = c.moveset;
  const c1 = typeColor(c.types[0]);
  const c2 = typeColor(c.types[1] ?? c.types[0]);
  const move = (id: string, fastMove: boolean) => {
    const m = data.moves[id];
    const elite = c.eliteMoves.includes(id);
    return (
      <li key={id}>
        <span className="move-dot" style={{ background: typeColor(m?.type ?? "normal") }} aria-hidden="true" />
        <span className="move-name">{m?.name ?? id}</span>
        {elite && (
          <span className="elite" title="Needs an Elite TM, or a Pokémon that already knows it">
            Elite TM
          </span>
        )}
        {fastMove && <span className="move-kind">Fast</span>}
      </li>
    );
  };
  return (
    <li className="member" style={{ ["--t1" as string]: c1, ["--t2" as string]: c2 }}>
      <div className="member-band" aria-hidden="true" />
      <div className="member-top">
        <div className="member-art">
          <PokemonImage id={c.id} size={84} />
        </div>
        <div className="member-id">
          <span className={`pill source-${c.source}`}>{SOURCE_LABEL[c.source]}</span>
          <h4>{c.name}</h4>
          <TypeBadges types={c.types} small />
        </div>
      </div>
      <dl className="member-stats">
        <div>
          <dt>Rank</dt>
          <dd>#{c.rank}</dd>
        </div>
        <div title={c.score !== c.baseScore ? `PvPoke score ${c.baseScore}, adjusted for IVs/moves` : "PvPoke score"}>
          <dt>Score</dt>
          <dd>{c.score}</dd>
        </div>
        {c.ivPct !== undefined && (
          <div title="Stat product compared with the best possible IVs for this league">
            <dt>IVs</dt>
            <dd>{c.ivPct}%</dd>
          </div>
        )}
      </dl>
      <ul className="moves" aria-label="Moves">
        {move(fast, true)}
        {charged.map((m) => move(m, false))}
      </ul>
      {memberNotes(c).length > 0 && (
        <ul className="member-notes">
          {memberNotes(c).map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Stat({ label, value, max, display, hint }: { label: string; value: number; max: number; display: string; hint: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="stat" title={hint}>
      <div className="stat-top">
        <span>{label}</span>
        <strong>{display}</strong>
      </div>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Chips({ items, tone }: { items: ThreatInfo[]; tone: "good" | "bad" }) {
  return (
    <ul className={`chips ${tone}`}>
      {items.map((t) => (
        <li key={t.id}>
          <PokemonImage id={t.id} size={24} />
          {t.name}
        </li>
      ))}
    </ul>
  );
}

interface Props {
  id: string;
  icon: IconName;
  tone: "mine" | "upgrade" | "wild";
  title: string;
  subtitle: string;
  team: TeamResult | null;
  data: GameData;
  empty: ReactNode;
  missingSlot: string;
  additions?: Addition[];
  /** Extra controls shown under the card header (e.g. the "Pokémon to add" switch). */
  controls?: ReactNode;
  /** Never show a score for this card (used for the wild team). */
  unrated?: boolean;
  /** Show ratings/gains in the additions list (only meaningful once the user's own team is complete). */
  additionScores?: boolean;
}

/** A score only means something for a full team of 3. */
export function isComplete(team: TeamResult | null): boolean {
  return !!team && team.members.length >= 3;
}

export function TeamCard({
  id, icon, tone, title, subtitle, team, data, empty, missingSlot, additions, controls, unrated, additionScores,
}: Props) {
  const scored = isComplete(team) && !unrated;
  return (
    <article className={`team-card ${tone}`} id={id} aria-labelledby={`${id}-title`}>
      <header className="team-head">
        <div className="team-icon" aria-hidden="true">
          <Icon name={icon} size={22} />
        </div>
        <div className="team-titles">
          <h3 id={`${id}-title`}>{title}</h3>
          <p>{subtitle}</p>
        </div>
        {scored && team && <RatingRing value={team.rating} />}
      </header>
      {controls}

      {!team ? (
        <div className="empty-state">{empty}</div>
      ) : (
        <>
          <ul className="member-grid">
            {team.members.map((c) => (
              <Member key={c.key} c={c} data={data} />
            ))}
            {Array.from({ length: 3 - team.members.length }, (_, i) => (
              <li key={`empty-${i}`} className="member empty-slot">
                <Icon name="plus" size={22} />
                <span>{missingSlot}</span>
              </li>
            ))}
          </ul>

          {!unrated && !isComplete(team) && (
            <p className="rating-hint">
              <Icon name="info" size={15} /> The team gets a rating once it has 3 Pokémon.
            </p>
          )}

          {scored && (
          <div className="team-stats">
            <Stat
              label="Pokémon strength"
              value={team.breakdown.quality}
              max={100}
              display={String(team.breakdown.quality)}
              hint="Average PvPoke score of the three Pokémon (adjusted for IVs)"
            />
            <Stat
              label="Meta coverage"
              value={team.breakdown.coverage}
              max={100}
              display={`${team.breakdown.coverage}%`}
              hint="How well the team handles the league's top 50 Pokémon, weighted toward the most common ones"
            />
            <Stat
              label="Top Pokémon beaten"
              value={team.breakdown.beaten}
              max={team.breakdown.threatCount}
              display={`${team.breakdown.beaten} / ${team.breakdown.threatCount}`}
              hint="Top-ranked Pokémon that at least one team member is favoured against"
            />
          </div>
          )}

          <div className="matchups">
            {team.strongAgainst.length > 0 && (
              <div>
                <h4>
                  <Icon name="check" size={15} /> Strong against
                </h4>
                <Chips items={team.strongAgainst} tone="good" />
              </div>
            )}
            {team.toughest.length > 0 && (
              <div>
                <h4>
                  <Icon name="alert" size={15} /> Watch out for
                </h4>
                <Chips items={team.toughest} tone="bad" />
              </div>
            )}
            {team.sharedWeaknesses.length > 0 && (
              <div>
                <h4>
                  <Icon name="alert" size={15} /> Shared weakness
                </h4>
                <span className="types">
                  {team.sharedWeaknesses.map((t) => (
                    <TypeBadge key={t} type={t} small />
                  ))}
                </span>
                {scored && team.breakdown.penalty > 0 && (
                  <span className="muted small"> (−{team.breakdown.penalty} points)</span>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {additions && additions.length > 0 && (
        <section className="additions" aria-label="Best Pokémon to add">
          <h4>Best Pokémon to add</h4>
          <p className="muted small">Each paired with your two best partners for it.</p>
          <ol>
            {additions.map((a, i) => (
              <li key={a.candidate.key}>
                <span className="add-rank">{i + 1}</span>
                <PokemonImage id={a.candidate.id} size={48} />
                <div className="add-main">
                  <div className="add-name">
                    <strong>{a.candidate.name}</strong>
                    <TypeBadges types={a.candidate.types} small />
                  </div>
                  <span className="muted small">
                    with {a.partners.map((p) => p.name).join(" + ")}
                    {a.candidate.obtain ? ` · ${a.candidate.obtain}` : ""}
                  </span>
                </div>
                {additionScores && a.partners.length >= 2 && (
                  <>
                    <span className={`mini-rating ${ratingTier(a.teamRating).tier}`} title="Team rating with this Pokémon">
                      {a.teamRating}
                    </span>
                    {a.gain > 0 && <span className="gain">+{a.gain}</span>}
                  </>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );
}
