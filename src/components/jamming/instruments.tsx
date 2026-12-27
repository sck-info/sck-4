// Original line-art instruments for the Bhajan Jamming page. Decorative only.

const INK = "#1c1f4a";
const GOLD = "#b86a16";
const AMBER = "#e8962e";
const CREAM = "#fdf0dc";
const WOOD = "#8a4b1f";

type Props = { className?: string };

const frame = (viewBox: string, className: string | undefined, children: React.ReactNode) => (
  <svg viewBox={viewBox} className={className} fill="none" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/** The pair: the slimmer dayan and the round bayan, each on its ring. */
export function Tabla({ className }: Props) {
  return frame(
    "0 0 160 120",
    className,
    <g stroke={INK} strokeWidth="2" strokeLinejoin="round">
      <ellipse cx="46" cy="106" rx="30" ry="8" fill={GOLD} />
      <path d="M24 40 C18 62 20 92 30 104 Q46 112 62 104 C72 92 74 62 68 40 Z" fill={WOOD} />
      <path d="M26 44 L36 102 M36 46 L30 72 M46 47 L46 106 M56 46 L62 72 M66 44 L56 102" stroke={CREAM} strokeWidth="1.4" />
      <ellipse cx="46" cy="40" rx="22" ry="9" fill={CREAM} />
      <ellipse cx="46" cy="40" rx="9" ry="3.6" fill={INK} />
      <ellipse cx="116" cy="106" rx="34" ry="8" fill={GOLD} />
      <path d="M86 52 C78 78 88 100 98 105 Q116 114 134 105 C144 100 154 78 146 52 Z" fill="#c7c9d6" />
      <path d="M90 56 L100 100 M102 60 L98 84 M116 61 L116 108 M130 60 L134 84 M142 56 L132 100" stroke={INK} strokeWidth="1.2" />
      <ellipse cx="116" cy="52" rx="30" ry="11" fill={CREAM} />
      <ellipse cx="108" cy="51" rx="11" ry="4.4" fill={INK} />
    </g>,
  );
}

export function Guitar({ className }: Props) {
  return frame(
    "0 0 120 200",
    className,
    <g stroke={INK} strokeWidth="2" strokeLinejoin="round">
      <rect x="54" y="30" width="12" height="78" rx="2" fill={WOOD} />
      <rect x="48" y="6" width="24" height="28" rx="6" fill={INK} />
      <path d="M48 12h-7M48 22h-7M72 12h7M72 22h7" strokeLinecap="round" />
      <path
        d="M60 92 C38 92 30 106 35 120 C39 130 34 136 26 144 C10 162 22 194 60 194 C98 194 110 162 94 144 C86 136 81 130 85 120 C90 106 82 92 60 92 Z"
        fill={AMBER}
      />
      <circle cx="60" cy="138" r="13" fill={INK} />
      <circle cx="60" cy="138" r="17" stroke={CREAM} />
      <rect x="45" y="166" width="30" height="7" rx="2" fill={WOOD} />
      <path d="M55 30V170M60 30V170M65 30V170" stroke={CREAM} strokeWidth="0.9" />
    </g>,
  );
}

export function Harmonium({ className }: Props) {
  return frame(
    "0 0 180 120",
    className,
    <g stroke={INK} strokeWidth="2" strokeLinejoin="round">
      <path d="M20 40 L32 16 H150 L162 40 Z" fill={GOLD} />
      <path d="M40 34V22M58 34V20M76 34V22M94 34V20M112 34V22M130 34V20" stroke={CREAM} strokeWidth="3" />
      <rect x="14" y="40" width="154" height="58" rx="4" fill={WOOD} />
      <rect x="28" y="52" width="126" height="26" fill="#fff" />
      <path d="M42 52v26M56 52v26M70 52v26M84 52v26M98 52v26M112 52v26M126 52v26M140 52v26" />
      <path d="M39 52h6v15h-6zM53 52h6v15h-6zM81 52h6v15h-6zM95 52h6v15h-6zM109 52h6v15h-6zM137 52h6v15h-6z" fill={INK} />
      <circle cx="40" cy="88" r="3.5" fill={CREAM} />
      <circle cx="56" cy="88" r="3.5" fill={CREAM} />
      <circle cx="126" cy="88" r="3.5" fill={CREAM} />
      <circle cx="142" cy="88" r="3.5" fill={CREAM} />
      <path d="M26 98v10M156 98v10" strokeWidth="6" strokeLinecap="round" />
    </g>,
  );
}

/** Bansuri, with its tassel */
export function Flute({ className }: Props) {
  return frame(
    "0 0 200 60",
    className,
    <g stroke={INK} strokeWidth="2" strokeLinecap="round">
      <rect x="8" y="18" width="184" height="15" rx="7.5" fill={AMBER} />
      <path d="M26 18v15M32 18v15M168 18v15M174 18v15" stroke={GOLD} strokeWidth="3" />
      <g fill={INK} stroke="none">
        <ellipse cx="50" cy="25.5" rx="5" ry="3.5" />
        <circle cx="86" cy="25.5" r="3" />
        <circle cx="100" cy="25.5" r="3" />
        <circle cx="114" cy="25.5" r="3" />
        <circle cx="128" cy="25.5" r="3" />
        <circle cx="142" cy="25.5" r="3" />
        <circle cx="156" cy="25.5" r="3" />
      </g>
      <path d="M29 33c-2 8 4 10 1 16" stroke={GOLD} fill="none" />
      <path d="M30 49l-4 9M30 49l1 9M30 49l6 8" stroke={INK} />
    </g>,
  );
}

export function Manjira({ className }: Props) {
  return frame(
    "0 0 120 100",
    className,
    <g stroke={INK} strokeWidth="2">
      <path d="M32 34 C52 6 72 6 90 30" stroke="#c4796a" strokeWidth="3" fill="none" />
      <circle cx="32" cy="58" r="26" fill={AMBER} />
      <circle cx="32" cy="58" r="14" fill={CREAM} />
      <circle cx="32" cy="58" r="4" fill={INK} />
      <circle cx="90" cy="54" r="26" fill={AMBER} />
      <circle cx="90" cy="54" r="14" fill={CREAM} />
      <circle cx="90" cy="54" r="4" fill={INK} />
      <path d="M58 76l4 8M62 68l9 3" stroke={GOLD} strokeLinecap="round" />
    </g>,
  );
}

export function Notes({ className }: Props) {
  return frame(
    "0 0 80 70",
    className,
    <g fill={GOLD} stroke={GOLD} strokeWidth="3" strokeLinecap="round">
      <ellipse cx="14" cy="56" rx="9" ry="7" />
      <ellipse cx="48" cy="48" rx="9" ry="7" />
      <path d="M22 56V16l34-9v40" fill="none" />
      <path d="M22 24l34-9" />
      <ellipse cx="68" cy="30" rx="5" ry="4" />
      <path d="M72 30V14" />
    </g>,
  );
}

/** Instruments drifting around the card. Larger screens get the whole band. */
export function InstrumentBackdrop() {
  const float = "absolute motion-safe:animate-[jam-float_7s_ease-in-out_infinite]";
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <Guitar className={`${float} -right-4 top-10 w-20 rotate-[18deg] opacity-30 md:right-[6%] md:w-32 md:opacity-90`} />
      <Tabla className={`${float} -left-6 bottom-6 w-36 opacity-30 [animation-delay:-2s] md:left-[4%] md:w-56 md:opacity-90`} />
      <Harmonium className={`${float} bottom-10 right-[4%] hidden w-56 [animation-delay:-4s] lg:block`} />
      <Flute className={`${float} left-[3%] top-[14%] hidden w-60 -rotate-[20deg] [animation-delay:-1s] md:block`} />
      <Manjira className={`${float} left-[9%] top-[46%] hidden w-28 [animation-delay:-3s] lg:block`} />
      <Notes className={`${float} right-[12%] top-[42%] hidden w-16 [animation-delay:-5s] md:block`} />
      <Notes className={`${float} left-[18%] top-[72%] hidden w-10 opacity-60 xl:block`} />
    </div>
  );
}
