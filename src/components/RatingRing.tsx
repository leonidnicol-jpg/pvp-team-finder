export function ratingTier(r: number): { tier: string; label: string } {
  if (r >= 90) return { tier: "excellent", label: "Excellent" };
  if (r >= 75) return { tier: "strong", label: "Strong" };
  if (r >= 55) return { tier: "decent", label: "Decent" };
  if (r >= 35) return { tier: "weak", label: "Weak" };
  return { tier: "poor", label: "Very weak" };
}

/** Circular 0-100 meter with the number in the middle and a verdict underneath. */
export function RatingRing({ value, size = 88, showLabel = true }: { value: number; size?: number; showLabel?: boolean }) {
  const { tier, label } = ratingTier(value);
  const stroke = size >= 70 ? 8 : 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className={`rating-ring ${tier}`} role="img" aria-label={`Rating ${value} out of 100: ${label}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle className="track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} fill="none" />
        <circle
          className="arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${(c * Math.max(value, 1)) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="value" fontSize={size * 0.32}>
          {value}
        </text>
      </svg>
      {showLabel && <span className="verdict">{label}</span>}
    </div>
  );
}
