// Small line icons (24×24, drawn with the current text colour).

const PATHS: Record<string, string[]> = {
  search: ["M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z", "M20 20l-4-4"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  bag: ["M5 8h14l-1.2 12H6.2z", "M9 8V7a3 3 0 0 1 6 0v1"],
  up: ["M3 17l6-6 4 4 8-8", "M15 7h6v6"],
  leaf: ["M4 20c0-9 6.5-15 16-16-1 9.5-7 16-16 16z", "M4 20l9-9"],
  info: ["M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z", "M12 16v-5", "M12 8h.01"],
  plus: ["M12 5v14", "M5 12h14"],
  check: ["M5 12l5 5 9-10"],
  alert: ["M12 3l10 18H2z", "M12 10v4", "M12 17.5h.01"],
  sparkle: ["M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z"],
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Site logo: a shield with a lightning bolt (original artwork). */
export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffd75e" />
          <stop offset="1" stopColor="#ff8a3d" />
        </linearGradient>
      </defs>
      <path d="M16 2l11 4v9c0 7-4.6 12.2-11 15C9.6 27.2 5 22 5 15V6z" fill="url(#logo-g)" />
      <path d="M17.5 8l-6 9h4.2l-1.4 7 6.2-9.4h-4.3z" fill="#2a1f5c" />
    </svg>
  );
}
