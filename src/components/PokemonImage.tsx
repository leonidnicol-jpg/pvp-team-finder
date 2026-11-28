import { createContext, useContext, useState } from "react";
import { SHOW_POKEMON_IMAGES } from "../lib/config";
import type { GameData } from "../lib/types";
import { typeColor } from "./TypeBadge";

/** Game data for components that draw Pokémon pictures. */
export const GameDataContext = createContext<GameData | null>(null);

interface Props {
  id: string; // PvPoke species id
  size?: number;
  /** Text for screen readers. Leave empty when the name is already shown next to the picture. */
  alt?: string;
  className?: string;
}

/**
 * A Pokémon picture. Shadow Pokémon get a purple glow. Without a picture (or with
 * SHOW_POKEMON_IMAGES off) it falls back to a type-coloured circle with the initial.
 */
export function PokemonImage({ id, size = 48, alt = "", className = "" }: Props) {
  const data = useContext(GameDataContext);
  const [failedId, setFailedId] = useState<string | null>(null);
  const p = data?.pokemonById.get(id);
  const spriteId = data?.sprites[id];
  const classes = `poke-img${id.endsWith("_shadow") ? " is-shadow" : ""}${className ? ` ${className}` : ""}`;

  if (!SHOW_POKEMON_IMAGES || spriteId === undefined || failedId === id) {
    const t1 = p?.types[0] ?? "normal";
    const t2 = p?.types[1] ?? t1;
    return (
      <span
        className={`${classes} poke-fallback`}
        style={{
          width: size,
          height: size,
          fontSize: size * 0.42,
          background: `linear-gradient(135deg, ${typeColor(t1)}, ${typeColor(t2)})`,
        }}
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      >
        {(p?.name ?? id).charAt(0)}
      </span>
    );
  }

  return (
    <span className={classes} style={{ width: size, height: size }}>
      <img
        src={`${import.meta.env.BASE_URL}sprites/${spriteId}.webp`}
        alt={alt}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setFailedId(id)}
      />
    </span>
  );
}
