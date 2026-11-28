import { useState } from "react";
import type { League } from "../lib/types";

function cpLabel(cp: number) {
  return cp >= 10000 ? "No CP limit" : `${cp.toLocaleString("en-US")} CP`;
}

function leagueTone(l: League) {
  if (l.group === "cup") return "cup";
  if (l.cp <= 1500) return "great";
  if (l.cp <= 2500) return "ultra";
  return "master";
}

interface Props {
  leagues: League[];
  current: League;
  onChange: (key: string) => void;
}

export function LeaguePicker({ leagues, current, onChange }: Props) {
  const [showAllRules, setShowAllRules] = useState(false);
  const main = leagues.filter((l) => l.group === "main");
  const cups = leagues.filter((l) => l.group === "cup");
  const isCup = current.group === "cup";
  // The CP rule is already shown on the chosen league, so list the rest.
  const rules = current.rules.filter((r) => !/^(Pokémon|Pokemon) must be at or below|^No CP limit/i.test(r));
  const RULES_SHOWN = 3;

  return (
    <section className="league-card" aria-labelledby="league-heading">
      <h2 id="league-heading" className="sr-only">
        Choose a league
      </h2>
      <div className="league-row">
        <div className="league-tabs" role="radiogroup" aria-label="GO Battle League">
          {main.map((l) => (
            <button
              key={l.key}
              type="button"
              role="radio"
              aria-checked={current.key === l.key}
              className={`league-tab ${leagueTone(l)}${current.key === l.key ? " selected" : ""}`}
              onClick={() => onChange(l.key)}
            >
              <span className="league-dot" aria-hidden="true" />
              <span className="league-name">{l.title}</span>
              <span className="league-cp">{cpLabel(l.cp)}</span>
            </button>
          ))}
        </div>
        {cups.length > 0 && (
          <label className={`cup-select${isCup ? " selected" : ""}`}>
            <span className="cup-label">Seasonal &amp; special cups</span>
            <select value={isCup ? current.key : ""} onChange={(e) => e.target.value && onChange(e.target.value)}>
              <option value="" disabled>
                Choose a cup…
              </option>
              {cups.map((l) => (
                <option key={l.key} value={l.key}>
                  {l.title} · {cpLabel(l.cp)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="league-summary">
        <strong>{current.title}</strong>
        <span className={`cp-chip ${leagueTone(current)}`}>{cpLabel(current.cp)}</span>
        {rules.length === 0 && <span className="muted">All Pokémon under the CP limit are allowed.</span>}
      </div>
      {rules.length > 0 && (
        <>
          <ul className={`rules${showAllRules ? " expanded" : ""}`}>
            {(showAllRules ? rules : rules.slice(0, RULES_SHOWN)).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          {(rules.length > RULES_SHOWN || rules.some((r) => r.length > 140)) && (
            <button type="button" className="link" onClick={() => setShowAllRules((v) => !v)}>
              {showAllRules ? "Show fewer rules" : `Show all rules (${rules.length})`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
