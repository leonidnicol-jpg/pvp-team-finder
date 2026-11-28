# PvP Team Finder (Pokémon GO)

A static website that recommends three Pokémon GO PvP teams for a chosen league:

1. **Your best team**: only Pokémon the user owns, exactly as entered (not evolved). IVs are optional.
2. **Best upgrade**: the user's Pokémon plus up to 1 or 2 new ones (the user picks; saved in the
   browser), and a list of the best single additions.
3. **Catch it now**: built from current wild spawns and their evolutions, with no Elite TM moves.

Each team gets a rating out of 100 with a breakdown. Rankings data comes from
[PvPoke](https://github.com/pvpoke/pvpoke) (MIT license).

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run data` | Download the latest PvPoke data into `public/data` |
| `npm run sprites` | Download pictures for any Pokémon that don't have one yet (run after `data`) |
| `npm run dev` | Run locally at http://localhost:5173 |
| `npm test` | Run the tests |
| `npm run build` | Check `spawns.json`, then build the site into `dist/` |

## Updating wild spawns

Edit `public/data/spawns.json`:

```json
{
  "sample": false,
  "updated": "2026-12-01",
  "spawns": ["machop", "stunfisk_galarian", "marill"]
}
```

- Use PvPoke species ids: lowercase, with `_` before forms (`stunfisk_galarian`, `marowak_alolan`).
- Run `npm run check-spawns`. It lists any unknown ids and suggests the correct ones.
- List only what spawns. Evolutions are added automatically.
- Set `"sample": false` once the list is real. While it's `true`, the site shows a warning.

## Updating PvPoke data

Run `npm run data`. It fetches PvPoke's GitHub repository, not the live site. New seasonal cups
appear automatically when PvPoke adds them. On GitHub, `.github/workflows/deploy.yml` does this
every Monday and commits the new data; the host (Vercel / Netlify) then rebuilds the site.

## Pokémon pictures

`npm run sprites` downloads "Pokémon HOME" renders from
[PokéAPI's sprite collection](https://github.com/PokeAPI/sprites) and shrinks them to 128×128 WebP
files in `public/sprites/` (about 9 MB for all 1,100+ forms). `public/data/sprites.json` maps each
PvPoke species id to its picture. Regional, Mega and other forms get their own picture. Shadow
Pokémon use the regular picture and the site adds a purple glow.

Only missing pictures are downloaded, so re-running it after new Pokémon are added is quick.

**Currently off** (for ad-network approval): `SHOW_POKEMON_IMAGES = false` and `public/sprites/` is
deleted, so no copyrighted images are deployed. To turn them back on, set it to `true` and run
`npm run sprites`.

When off (`SHOW_POKEMON_IMAGES = false` in `src/lib/config.ts`), Every picture
becomes a type-coloured circle with the Pokémon's initial. The site also does this automatically for
any Pokémon without a picture.

## How ratings work

`src/lib/team.ts`. **100 = the strongest team the site can build for that league** from its top 40
ranked Pokémon. Every other team is scored relative to it.

- **Pokémon strength (35%)**: average PvPoke score of the members, adjusted for the user's IVs.
- **Meta coverage (65%)**: for each of the league's top 50 Pokémon, how well the team answers it:
  60% the best member's matchup, 25% the second-best, 15% the third. Weighted toward higher-ranked
  threats. Counting the 2nd and 3rd stops one-trick picks from looking good.
- **Penalty**: up to −20 when 2+ members share a weakness to a common attacking type and nobody
  resists it.

Team rules: no duplicate species. Owned Pokémon are used exactly as entered (never auto-evolved);
only the "Catch it now" team suggests evolving fresh catches.

PvPoke publishes only each Pokémon's 5 best and 5 worst matchups. Other matchups are estimated
from type effectiveness and the score gap. Ratings are estimates, not battle simulations.

## Ads

`src/components/AdSlot.tsx` marks where ads go. They're hidden unless you build with
`VITE_ADS_ENABLED=true`. Add your ad network's snippet there and in `index.html`.

## Legal notes

- PvPoke code and data: MIT license. Keep `public/PVPOKE_LICENSE.txt` and the footer credit.
- This is an unofficial fan site. Keep the non-affiliation notice and don't use Pokémon logos.
- Pokémon pictures are © Nintendo / Creatures / GAME FREAK / The Pokémon Company and are not
  licensed. Many fan sites with ads use them and The Pokémon Company usually tolerates this, but
  it is a risk. If you ever get a takedown request, set `SHOW_POKEMON_IMAGES = false` (see above)
  and delete `public/sprites/`. Keep the image credit in the footer while they're shown.
- Don't use ScrapedDuck or Leek Duck data on a site with ads. Their terms forbid it.
