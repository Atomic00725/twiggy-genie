const MARKS = {
  veg: { color: "#14813f", label: "Vegetarian" },
  egg: { color: "#d99400", label: "Contains egg" },
  nonveg: { color: "#a3341c", label: "Not vegetarian" },
};
export type VegType = keyof typeof MARKS;

/** The mark that Indian food packets carry: a green dot for veg, a brown triangle for non-veg. */
export function DietMark({ type }: { type: VegType }) {
  const { color, label } = MARKS[type];
  return (
    <svg width="17" height="17" viewBox="0 0 17 17" role="img" aria-label={label} style={{ flex: "none" }}>
      <rect x="1" y="1" width="15" height="15" rx="2" fill="#fff" stroke={color} strokeWidth="1.8" />
      {type === "nonveg" ? <path d="M8.5 4.2L13 12.4H4Z" fill={color} /> : <circle cx="8.5" cy="8.5" r="4" fill={color} />}
    </svg>
  );
}

/** One small chili for every level of heat. */
export function Spice({ level }: { level: number }) {
  if (level === 0) return null;
  return (
    <svg width={level * 9 + 2} height="13" viewBox={`0 0 ${level * 9 + 2} 13`} role="img" aria-label={`Spice level ${level} of 5`}>
      {Array.from({ length: level }, (_, i) => (
        <g key={i} transform={`translate(${i * 9} 0)`}>
          <path d="M6.5 3.5C9.5 5 9 11 2 12.5C5 10 4.5 7 4.5 4.5Z" fill="#c9331c" />
          <path d="M5.5 4Q5.5 2 7.5 1" stroke="#14813f" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}
