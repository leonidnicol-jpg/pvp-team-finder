export const TYPE_COLORS: Record<string, string> = {
  normal: "#9fa19f", fire: "#e62829", water: "#2980ef", electric: "#f2c31b", grass: "#3fa129",
  ice: "#3dc7ef", fighting: "#ff8000", poison: "#9141cb", ground: "#915121", flying: "#81b9ef",
  psychic: "#ef4179", bug: "#91a119", rock: "#afa981", ghost: "#704170", dragon: "#5060e1",
  dark: "#50413f", steel: "#60a1b8", fairy: "#ef70ef",
};

export function typeColor(type: string): string {
  return TYPE_COLORS[type] ?? "#888";
}

/** Dark or white text, whichever reads better on the type's colour. */
function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.3 ? "#16181d" : "#ffffff";
}

export function TypeBadge({ type, small }: { type: string; small?: boolean }) {
  const bg = typeColor(type);
  return (
    <span className={`type-badge${small ? " small" : ""}`} style={{ background: bg, color: textOn(bg) }}>
      {type}
    </span>
  );
}

export function TypeBadges({ types, small }: { types: string[]; small?: boolean }) {
  return (
    <span className="types">
      {types.map((t) => (
        <TypeBadge key={t} type={t} small={small} />
      ))}
    </span>
  );
}
