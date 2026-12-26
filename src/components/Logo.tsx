/** Genie: the steam of hot food, with a face. The eyes and the smile are holes, so they work on any background. */
export const WISP_SHAPE =
  "M31 79C16 73 40 67 33 59C27 52 7 51 7 31C7 15 19 7 31 7C35 1 45-1 50 5C44 4 42 8 44 11C54 15 58 24 57 34C56 49 42 51 45 60C48 70 40 78 31 79ZM21.4 29a3.6 4.8 0 1 0 7.2 0a3.6 4.8 0 1 0-7.2 0ZM37.4 29a3.6 4.8 0 1 0 7.2 0a3.6 4.8 0 1 0-7.2 0ZM25.5 38.5Q33 49 40.5 38.5Q33 44 25.5 38.5Z";

export function Wisp({ size }: { size: number }) {
  return (
    <svg width={size * 0.8} height={size} viewBox="0 0 64 80" aria-hidden="true">
      <path fill="currentColor" fillRule="evenodd" d={WISP_SHAPE} />
    </svg>
  );
}

export function Logo() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45em", font: "700 var(--logo-size, 1.25em) var(--font)", fontStretch: "110%" }}>
      <Wisp size={38} />
      Twiggy Genie
    </span>
  );
}
