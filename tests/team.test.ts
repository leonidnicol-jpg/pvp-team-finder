import { describe, expect, test } from "vitest";
import { loadData, loadRankings } from "./helpers";
import {
  baseSpecies, bestAdditions, bestTeam, makeContext, metaCandidates, ownedCandidates, rateTeam, wildCandidates,
} from "../src/lib/team";

const data = loadData();
const great = data.leagues.find((l) => l.key === "all-1500")!;
const ctx = makeContext(data, great, loadRankings(great));

describe("team building (Great League)", () => {
  test("the meta team is 3 distinct species and defines 100", () => {
    const t = bestTeam(ctx, metaCandidates(ctx))!;
    expect(t.members).toHaveLength(3);
    expect(new Set(t.members.map((m) => baseSpecies(m.id))).size).toBe(3);
    expect(t.rating).toBe(100);
  });

  test("rateTeam agrees with the search", () => {
    const t = bestTeam(ctx, metaCandidates(ctx))!;
    expect(rateTeam(ctx, t.members).rating).toBe(t.rating);
  });

  test("owned Pokémon include their evolutions with the same IVs", () => {
    const c = ownedCandidates(ctx, [{ uid: "a", id: "marill", ivs: [0, 15, 15] }]);
    const azu = c.find((x) => x.id === "azumarill");
    expect(azu?.evolveFrom).toBe("Marill");
    expect(azu?.ivs).toEqual([0, 15, 15]);
    expect(azu?.cp).toBeLessThanOrEqual(1500);
  });

  test("one owned Pokémon fills at most one slot", () => {
    // A single Eevee can't become Umbreon AND Sylveon AND Espeon.
    const t = bestTeam(ctx, ownedCandidates(ctx, [{ uid: "e", id: "eevee" }]))!;
    expect(t.members).toHaveLength(1);
    const two = bestTeam(ctx, ownedCandidates(ctx, [{ uid: "e1", id: "eevee" }, { uid: "e2", id: "eevee" }]))!;
    expect(two.members).toHaveLength(2);
    expect(new Set(two.members.map((m) => m.ownedUid)).size).toBe(2);
  });

  test("bad IVs lower the score", () => {
    const [good] = ownedCandidates(ctx, [{ uid: "a", id: "azumarill", ivs: [0, 15, 15] }]);
    const [bad] = ownedCandidates(ctx, [{ uid: "b", id: "azumarill", ivs: [15, 0, 0] }]);
    expect(good.score).toBeGreaterThan(bad.score);
  });

  test("a weak collection rates below the meta team", () => {
    const owned = ownedCandidates(ctx, [
      { uid: "1", id: "furret" }, { uid: "2", id: "raticate" }, { uid: "3", id: "butterfree" },
    ]);
    expect(bestTeam(ctx, owned)!.rating).toBeLessThan(80);
  });

  test("upgrade keeps an owned Pokémon; additions are species the user lacks", () => {
    const ownedList = [{ uid: "1", id: "snorlax" }, { uid: "2", id: "gengar" }];
    const owned = ownedCandidates(ctx, ownedList);
    const t = bestTeam(ctx, [...owned, ...metaCandidates(ctx, new Set(["snorlax", "gengar"]))], { maxNew: 2 })!;
    expect(t.members.some((m) => m.source === "owned")).toBe(true);
    const adds = bestAdditions(ctx, owned, bestTeam(ctx, owned)!.rating);
    expect(adds.length).toBeGreaterThan(0);
    for (const a of adds) {
      expect(a.candidate.source).toBe("meta");
      expect(["snorlax", "gengar"]).not.toContain(baseSpecies(a.candidate.id));
    }
  });

  test("strong/struggles lists skip mirror matches", () => {
    const t = bestTeam(ctx, metaCandidates(ctx))!;
    const mine = new Set(t.members.map((m) => baseSpecies(m.id)));
    for (const x of [...t.strongAgainst, ...t.toughest]) expect(mine.has(baseSpecies(x.id))).toBe(false);
  });

  test("wild team never uses shadows or Elite TM moves", () => {
    const wild = wildCandidates(ctx, ["machop", "bulbasaur", "marill"]);
    expect(wild.some((c) => c.id === "machamp" && c.evolveFrom === "Machop")).toBe(true);
    for (const c of wild) {
      expect(c.id).not.toMatch(/_shadow$/);
      expect(c.eliteMoves).toEqual([]);
    }
  });

  test("suggestions say how to get special Pokémon", () => {
    const shadow = metaCandidates(ctx).find((c) => c.id.endsWith("_shadow"));
    if (shadow) expect(shadow.obtain).toMatch(/Shadow/);
  });

  test("ineligible Pokémon are left out", () => {
    const spectral = data.leagues.find((l) => l.cup === "spectral");
    if (!spectral) return;
    const sctx = makeContext(data, spectral, loadRankings(spectral));
    // Spectral Cup excludes Normal types.
    expect(ownedCandidates(sctx, [{ uid: "1", id: "snorlax" }])).toEqual([]);
  });
});

describe("Pokémon to add (1 or 2)", () => {
  test("the upgrade team respects the limit", () => {
    const owned = ownedCandidates(ctx, [
      { uid: "1", id: "snorlax" }, { uid: "2", id: "gengar" }, { uid: "3", id: "pidgey" },
    ]);
    const meta = metaCandidates(ctx, new Set(["snorlax", "gengar", "pidgey"]));
    for (const maxNew of [1, 2]) {
      const t = bestTeam(ctx, [...owned, ...meta], { maxNew })!;
      expect(t.members).toHaveLength(3);
      expect(t.members.filter((m) => m.source !== "owned").length).toBeLessThanOrEqual(maxNew);
    }
    const one = bestTeam(ctx, [...owned, ...meta], { maxNew: 1 })!;
    const two = bestTeam(ctx, [...owned, ...meta], { maxNew: 2 })!;
    expect(two.rating).toBeGreaterThanOrEqual(one.rating);
  });
});
