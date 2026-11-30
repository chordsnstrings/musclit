// Front and back body map (original Musclit art, same shapes as the Body Map Reel style in
// packages/styles/body_map/style.yaml). Works on the server and inside client components.
type Shape = { m: string; d?: string; e?: [number, number, number, number, number?]; r?: [number, number, number, number] };

const FRONT: Shape[] = [
  { m: "traps", d: "M51 39L38 43L52 46Z" }, { m: "traps", d: "M69 39L82 43L68 46Z" },
  { m: "pecs", d: "M59 48L41 47Q36 56 40 66Q50 72 59 68Z" }, { m: "pecs", d: "M61 48L79 47Q84 56 80 66Q70 72 61 68Z" },
  { m: "lats", d: "M38 70Q37 82 41 94L45 80Z" }, { m: "lats", d: "M82 70Q83 82 79 94L75 80Z" },
  { m: "abs", r: [51, 73, 18, 40] },
  { m: "quads", e: [47.5, 146, 8, 25] }, { m: "quads", e: [72.5, 146, 8, 25] },
  { m: "front_delts", e: [32, 50, 8, 9] }, { m: "front_delts", e: [88, 50, 8, 9] },
  { m: "biceps", e: [26, 74, 5.5, 13, 10] }, { m: "biceps", e: [94, 74, 5.5, 13, -10] },
  { m: "forearms", e: [19.5, 118, 4.5, 14, 7] }, { m: "forearms", e: [100.5, 118, 4.5, 14, -7] },
];
const BACK: Shape[] = [
  { m: "lats", d: "M43 56Q36 62 37 74Q40 94 54 108L57 86Z" }, { m: "lats", d: "M77 56Q84 62 83 74Q80 94 66 108L63 86Z" },
  { m: "traps", d: "M60 33L42 45L60 80L78 45Z" },
  { m: "erectors", r: [52, 86, 6.5, 30] }, { m: "erectors", r: [61.5, 86, 6.5, 30] },
  { m: "glutes", e: [50, 125, 10, 9] }, { m: "glutes", e: [70, 125, 10, 9] },
  { m: "hamstrings", e: [47.5, 156, 7.5, 18] }, { m: "hamstrings", e: [72.5, 156, 7.5, 18] },
  { m: "calves", e: [46, 198, 6.5, 14] }, { m: "calves", e: [74, 198, 6.5, 14] },
  { m: "rear_delts", e: [32, 50, 8, 9] }, { m: "rear_delts", e: [88, 50, 8, 9] },
  { m: "triceps", e: [26, 74, 5.5, 13, 10] }, { m: "triceps", e: [94, 74, 5.5, 13, -10] },
  { m: "forearms", e: [19.5, 118, 4.5, 14, 7] }, { m: "forearms", e: [100.5, 118, 4.5, 14, -7] },
];
export const MAP_MUSCLES = [...new Set([...FRONT, ...BACK].map((s) => s.m))];

function Body({ fill, line }: { fill: string; line: string }) {
  return (
    <>
      <ellipse cx="60" cy="19" rx="12" ry="14" fill={fill} />
      <rect x="54" y="29" width="12" height="12" rx="3" fill={fill} />
      <path d="M36 40Q60 34 84 40Q92 44 92 54L86 84Q84 100 82 118L38 118Q36 100 34 84L28 54Q28 44 36 40Z" fill={fill} />
      <path d="M30 50L22 98L17 140M90 50L98 98L103 140" stroke={line} strokeWidth="13" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M48 116L46 176L45 228M72 116L74 176L75 228" stroke={line} strokeWidth="20" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

export type Level = "primary" | "secondary" | "assist";
const OPACITY: Record<Level, number> = { primary: 1, secondary: 0.62, assist: 0.32 };

export function BodyMap({ levels, onToggle, dark = false, className = "", title }: {
  levels: Record<string, Level | undefined>; onToggle?: (muscle: string) => void; dark?: boolean; className?: string; title?: string;
}) {
  const body = dark ? "#2b3a54" : "#e5e3dd";
  const rest = dark ? "#44577a" : "#d4d1c9";
  const shape = (s: Shape, k: number) => {
    const lv = levels[s.m];
    const props = {
      key: `${s.m}-${k}`, fill: lv ? "#ff2d2d" : rest, fillOpacity: lv ? OPACITY[lv] : 1,
      className: onToggle ? "cursor-pointer transition-[fill,fill-opacity] duration-300 hover:opacity-80" : "transition-[fill,fill-opacity] duration-300",
      ...(onToggle ? { onClick: () => onToggle(s.m), "data-muscle": s.m } : {}),
    };
    if (s.d) return <path {...props} d={s.d} />;
    if (s.r) return <rect {...props} x={s.r[0]} y={s.r[1]} width={s.r[2]} height={s.r[3]} rx={s.m === "abs" ? 5 : 3} />;
    const [cx, cy, rx, ry, rot] = s.e!;
    return <ellipse {...props} cx={cx} cy={cy} rx={rx} ry={ry} transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined} />;
  };
  return (
    <svg viewBox="0 0 250 240" className={className} role="img" aria-label={title ?? "Body map, front and back"}>
      <g><Body fill={body} line={body} />{FRONT.map(shape)}</g>
      <g transform="translate(130 0)"><Body fill={body} line={body} />{BACK.map(shape)}</g>
    </svg>
  );
}

/** Levels from a catalogue muscle list ({id, role}). */
export const levelsOf = (muscles: { id: string; role: string }[]) =>
  Object.fromEntries(muscles.map((m) => [m.id, (m.role === "primary" || m.role === "secondary" ? m.role : "assist") as Level]));
