import type { ReactNode } from "react";
import { WISP_SHAPE } from "./Logo";

// Food drawn from above, in simple shapes. Every dish throws the same soft shadow on the leaf.
const SHADE = { fill: "#07261a", opacity: 0.4 };

interface Place {
  x: number;
  y: number;
}

function Bowl({ x, y, size, food, children }: Place & { size: number; food: string; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size / 60})`}>
      <circle cx="5" cy="9" r="60" {...SHADE} />
      <circle r="60" fill="#e6ecee" />
      <circle r="54" fill="#9fafb5" />
      <circle r="50" fill={food} />
      {children}
      <path d="M-40-20A45 45 0 0 1-8-44" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.5" />
    </g>
  );
}

const CoconutChutney = (place: Place) => (
  <Bowl {...place} size={60} food="#f8f5e8">
    <path d="M-14 6q14-16 30-6q-12 14-30 6z" fill="#4c8a3b" />
    <path d="M6 22l20 8" stroke="#c9331c" strokeWidth="6" strokeLinecap="round" />
    <path d="M-26-6h.1M-18 26h.1M-2-24h.1M24-18h.1M30 8h.1M2 34h.1" stroke="#3d2b1f" strokeWidth="6" strokeLinecap="round" />
  </Bowl>
);

const TomatoChutney = (place: Place) => (
  <Bowl {...place} size={50} food="#d8452a">
    <path d="M-22 4q12-14 26-4M4 22q10-10 22-4M-8-24q10-6 18 0" fill="none" stroke="#f08a5d" strokeWidth="5" strokeLinecap="round" />
  </Bowl>
);

const Idli = ({ x, y }: Place) => (
  <g transform={`translate(${x} ${y})`}>
    <ellipse cx="6" cy="10" rx="58" ry="52" {...SHADE} />
    <ellipse rx="58" ry="52" fill="#e3dfcc" />
    <ellipse cx="-3" cy="-4" rx="50" ry="44" fill="#fffef8" />
    <path d="M-24-14h.1M-4-28h.1M18-16h.1M4 0h.1M-16 10h.1M22 10h.1M2 22h.1" stroke="#dcd7c0" strokeWidth="6" strokeLinecap="round" />
  </g>
);

const Vada = ({ x, y }: Place) => (
  <g transform={`translate(${x} ${y})`}>
    <circle cx="5" cy="9" r="46" {...SHADE} />
    <circle r="46" fill="#b86b26" />
    <circle r="29" fill="none" stroke="#dd9a4a" strokeWidth="13" strokeDasharray="60 14 34 20" strokeLinecap="round" />
    <circle r="11" fill="#14492f" />
  </g>
);

const SPIRAL = "a9 9 0 0 1 18 0a18 18 0 0 1-36 0a27 27 0 0 1 54 0a36 36 0 0 1-72 0a45 45 0 0 1 90 0";
const Jalebi = ({ x, y }: Place) => (
  <g transform={`translate(${x} ${y})`} fill="none" strokeLinecap="round">
    <path d={`M5 9${SPIRAL}`} stroke={SHADE.fill} opacity={SHADE.opacity} strokeWidth="14" />
    <path d={`M0 0${SPIRAL}`} stroke="#ef8a17" strokeWidth="14" />
    <path d={`M0 0${SPIRAL}`} stroke="#ffc65c" strokeWidth="4" />
  </g>
);

const DOSA_SHAPE = "M-206-46Q20-68 236-50Q262 2 238 58Q10 74-208 52C-258 44-262-34-206-46Z";
const Dosa = ({ x, y }: Place) => (
  <g transform={`translate(${x} ${y}) rotate(-6)`}>
    <path d={DOSA_SHAPE} transform="translate(8 14)" {...SHADE} />
    <path d={DOSA_SHAPE} fill="#eab052" />
    <path
      d="M-176-14q50-14 104-6q-44 16-104 6zM-38-28q60-12 128-2q-60 16-128 2zM-108 18q70-10 140 0q-70 14-140 0zM92 4q46-12 100-2q-46 14-100 2zM-206 14q20-8 44-2q-20 10-44 2z"
      fill="#c27a2c"
      opacity="0.7"
    />
    <path d="M-214 26Q0 52 234 34" fill="none" stroke="#a9641f" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
    <path d="M-200-36Q20-58 222-41" fill="none" stroke="#fbe0a4" strokeWidth="9" strokeLinecap="round" />
    <ellipse cx="238" cy="4" rx="17" ry="49" fill="#8c4c16" />
    <ellipse cx="240" cy="4" rx="11" ry="39" fill="#f3c648" />
    <path d="M238-18l4 6M242 4l-5 7M238 24l5 5" stroke="#4c8a3b" strokeWidth="5" strokeLinecap="round" />
  </g>
);

const Sambar = (place: Place) => (
  <Bowl {...place} size={84} food="#c2611c">
    <rect x="-34" y="12" width="30" height="11" rx="5" fill="#a9bf6a" transform="rotate(-24)" />
    <rect x="6" y="18" width="26" height="10" rx="5" fill="#a9bf6a" transform="rotate(18)" />
    <circle cx="22" cy="-2" r="8" fill="#f39a35" />
    <circle cx="-26" cy="18" r="7" fill="#e2452b" />
    <path d="M-4 36q10-10 20-4q-8 10-20 4z" fill="#4c8a3b" />
  </Bowl>
);

/** The welcome picture. Genie rises from the hot sambar. */
export function LeafMeal() {
  return (
    <svg viewBox="0 0 840 500" role="img" aria-label="A South Indian meal on a banana leaf, with a smiling genie made of steam">
      <CoconutChutney x={92} y={128} />
      <TomatoChutney x={224} y={78} />
      <Idli x={352} y={172} />
      <Idli x={456} y={150} />
      <Idli x={398} y={82} />
      <Dosa x={272} y={356} />
      <Jalebi x={748} y={118} />
      <Vada x={770} y={268} />
      <Vada x={752} y={396} />
      <Sambar x={612} y={398} />
      <g transform="translate(508 88) scale(3.7)">
        <path d={WISP_SHAPE} fill="#fff" fillRule="evenodd" opacity="0.95" />
        <circle cx="18" cy="38" r="3.4" fill="#f5b921" opacity="0.7" />
        <circle cx="48" cy="38" r="3.4" fill="#f5b921" opacity="0.7" />
      </g>
    </svg>
  );
}

/** A few of the same dishes, for the leaf beside the chat. */
export function SideDishes() {
  return (
    <svg viewBox="0 0 400 260" aria-hidden="true">
      <Idli x={96} y={186} />
      <CoconutChutney x={196} y={96} />
      <Vada x={218} y={208} />
      <Jalebi x={318} y={132} />
    </svg>
  );
}
