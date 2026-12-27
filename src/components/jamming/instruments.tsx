// Original line-art instruments for the Bhajan Jamming pages. Decorative only.
import { useId } from "react";

const INK = "#1c1f4a";
const GOLD = "#b86a16";
const AMBER = "#e8962e";
const CREAM = "#fdf0dc";
const WOOD = "#8a4b1f";

type Box = { x?: number; y?: number; width?: number; height?: number };

const frame = (viewBox: string, box: Box, children: React.ReactNode) => (
  <svg viewBox={viewBox} {...box} fill="none">
    {children}
  </svg>
);

/** The pair: the slimmer dayan and the round bayan, each on its ring. */
function Tabla(box: Box) {
  return frame(
    "0 0 160 120",
    box,
    <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
      <ellipse cx="46" cy="106" rx="30" ry="8" fill={GOLD} />
      <path d="M24 40 C18 62 20 92 30 104 Q46 112 62 104 C72 92 74 62 68 40 Z" fill={WOOD} />
      <path d="M26 44 L36 102 M36 46 L30 72 M46 47 L46 106 M56 46 L62 72 M66 44 L56 102" stroke={CREAM} strokeWidth="2" />
      <ellipse cx="46" cy="40" rx="22" ry="9" fill={CREAM} />
      <ellipse cx="46" cy="40" rx="9" ry="3.6" fill={INK} />
      <ellipse cx="116" cy="106" rx="34" ry="8" fill={GOLD} />
      <path d="M86 52 C78 78 88 100 98 105 Q116 114 134 105 C144 100 154 78 146 52 Z" fill="#c7c9d6" />
      <path d="M90 56 L100 100 M102 60 L98 84 M116 61 L116 108 M130 60 L134 84 M142 56 L132 100" strokeWidth="1.8" />
      <ellipse cx="116" cy="52" rx="30" ry="11" fill={CREAM} />
      <ellipse cx="108" cy="51" rx="11" ry="4.4" fill={INK} />
    </g>,
  );
}

function Guitar(box: Box) {
  return frame(
    "0 0 120 200",
    box,
    <g stroke={INK} strokeWidth="4" strokeLinejoin="round">
      <rect x="54" y="30" width="12" height="78" rx="2" fill={WOOD} />
      <rect x="48" y="6" width="24" height="28" rx="6" fill={INK} />
      <path d="M48 12h-7M48 22h-7M72 12h7M72 22h7" strokeLinecap="round" />
      <path
        d="M60 92 C38 92 30 106 35 120 C39 130 34 136 26 144 C10 162 22 194 60 194 C98 194 110 162 94 144 C86 136 81 130 85 120 C90 106 82 92 60 92 Z"
        fill={AMBER}
      />
      <circle cx="60" cy="138" r="13" fill={INK} />
      <rect x="45" y="166" width="30" height="7" rx="2" fill={WOOD} />
      <path d="M55 30V170M60 30V170M65 30V170" stroke={CREAM} strokeWidth="1.5" />
    </g>,
  );
}

function Harmonium(box: Box) {
  return frame(
    "0 0 180 120",
    box,
    <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
      <path d="M20 40 L32 16 H150 L162 40 Z" fill={GOLD} />
      <path d="M40 34V22M58 34V20M76 34V22M94 34V20M112 34V22M130 34V20" stroke={CREAM} strokeWidth="4" />
      <rect x="14" y="40" width="154" height="58" rx="4" fill={WOOD} />
      <rect x="28" y="52" width="126" height="26" fill="#fff" />
      <path d="M42 52v26M56 52v26M70 52v26M84 52v26M98 52v26M112 52v26M126 52v26M140 52v26" />
      <path d="M39 52h6v15h-6zM53 52h6v15h-6zM81 52h6v15h-6zM95 52h6v15h-6zM109 52h6v15h-6zM137 52h6v15h-6z" fill={INK} />
      <path d="M26 98v10M156 98v10" strokeWidth="7" strokeLinecap="round" />
    </g>,
  );
}

/** Bansuri, with its tassel */
function Flute(box: Box) {
  return frame(
    "0 0 200 60",
    box,
    <g stroke={INK} strokeWidth="3" strokeLinecap="round">
      <rect x="8" y="18" width="184" height="15" rx="7.5" fill={AMBER} />
      <path d="M26 18v15M174 18v15" stroke={GOLD} strokeWidth="5" />
      <g fill={INK} stroke="none">
        <ellipse cx="50" cy="25.5" rx="5" ry="3.5" />
        {[86, 100, 114, 128, 142, 156].map((cx) => (
          <circle key={cx} cx={cx} cy="25.5" r="3.5" />
        ))}
      </g>
      <path d="M29 33c-2 8 4 10 1 16M30 49l-4 9M30 49l6 8" stroke={GOLD} />
    </g>,
  );
}

function Manjira(box: Box) {
  return frame(
    "0 0 120 100",
    box,
    <g stroke={INK} strokeWidth="3">
      <path d="M32 34 C52 6 72 6 90 30" stroke="#c4796a" strokeWidth="4" />
      {[
        [32, 58],
        [90, 54],
      ].map(([cx, cy]) => (
        <g key={cx}>
          <circle cx={cx} cy={cy} r="26" fill={AMBER} />
          <circle cx={cx} cy={cy} r="13" fill={CREAM} />
          <circle cx={cx} cy={cy} r="4" fill={INK} />
        </g>
      ))}
    </g>,
  );
}

function Notes(box: Box) {
  return frame(
    "0 0 80 70",
    box,
    <g fill={GOLD} stroke={GOLD} strokeWidth="4" strokeLinecap="round">
      <ellipse cx="14" cy="56" rx="9" ry="7" />
      <ellipse cx="48" cy="48" rx="9" ry="7" />
      <path d="M22 56V16l34-9v40" fill="none" />
      <path d="M22 24l34-9" />
    </g>,
  );
}

// One repeating tile: small instruments in two staggered rows, tilted left then right
const TILE = { width: 280, height: 240 };
const PLACED = [
  { Icon: Tabla, x: 18, y: 26, width: 62, height: 46, tilt: -12 },
  { Icon: Notes, x: 106, y: 14, width: 24, height: 21, tilt: 10 },
  { Icon: Guitar, x: 166, y: 16, width: 40, height: 66, tilt: 22 },
  { Icon: Notes, x: 240, y: 92, width: 20, height: 18, tilt: -14 },
  { Icon: Harmonium, x: 82, y: 142, width: 66, height: 44, tilt: 12 },
  { Icon: Manjira, x: 210, y: 146, width: 54, height: 45, tilt: -14 },
  { Icon: Flute, x: 6, y: 194, width: 72, height: 22, tilt: -28 },
];

/** A full screen of small instruments in a zig-zag, behind the card. */
export function InstrumentPattern() {
  const id = useId();
  return (
    <svg width="100%" height="100%" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width={TILE.width} height={TILE.height} patternUnits="userSpaceOnUse">
          {PLACED.map(({ Icon, tilt, ...box }, index) => (
            <g key={index} transform={`rotate(${tilt} ${box.x + box.width / 2} ${box.y + box.height / 2})`}>
              <Icon {...box} />
            </g>
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
