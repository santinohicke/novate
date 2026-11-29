import { categoryLabel, type AppLang, type DealCategory } from "../lib/novate";

// Paletas de la marca (tinta, lima, crema). Cada acuerdo toma una según su id, siempre la misma.
const PALETTES = [
  { bg: "#171819", fg: "#FBF8F3", accent: "#A3F52B", dot: "#FBF8F3" },
  { bg: "#A3F52B", fg: "#171819", accent: "#171819", dot: "#171819" },
  { bg: "#EFEBE3", fg: "#171819", accent: "#A3F52B", dot: "#171819" },
  { bg: "#1F2A14", fg: "#FBF8F3", accent: "#C8FA7A", dot: "#C8FA7A" },
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Portada generada para los acuerdos sin imagen: nombre del proyecto y categoría, en SVG 16:9. */
export function GeneratedCover({
  seed,
  name,
  category,
  lang,
  wide = false,
}: {
  seed: string;
  name: string;
  category?: DealCategory;
  lang: AppLang;
  /** Para la portada ancha del detalle (relación ~3,4:1). */
  wide?: boolean;
}) {
  const VW = wide ? 620 : 320;
  const h = hash(seed || name);
  const p = PALETTES[h % PALETTES.length];
  const pid = `gc-${h.toString(36)}`;
  const title = name.trim() || "Novate";
  const size = Math.min(30, 560 / Math.max(title.length, 8));
  const cx = VW - 90 + (h % 60);
  const cy = 20 + ((h >> 8) % 50);
  return (
    <svg
      viewBox={`0 0 ${VW} 180`}
      preserveAspectRatio="xMinYMid slice"
      className="h-full w-full"
      aria-hidden="true"
    >
      <defs>
        <pattern id={pid} width="12" height="12" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="0.9" fill={p.dot} opacity="0.16" />
        </pattern>
      </defs>
      <rect width={VW} height="180" fill={p.bg} />
      <rect width={VW} height="180" fill={`url(#${pid})`} />
      <circle cx={cx} cy={cy} r="78" fill={p.accent} opacity="0.22" />
      <circle cx={cx + 30} cy={cy + 40} r="34" fill={p.accent} opacity="0.35" />
      {category !== undefined && (
        <text
          x="22"
          y="34"
          fill={p.fg}
          opacity="0.7"
          style={{ font: "600 11px var(--font-sans)", letterSpacing: "0.08em" }}
        >
          {categoryLabel(category, lang).toUpperCase()}
        </text>
      )}
      <text
        x="22"
        y="150"
        fill={p.fg}
        style={{
          font: `700 ${size.toFixed(1)}px var(--font-display)`,
          letterSpacing: "-0.02em",
        }}
      >
        {title}
      </text>
    </svg>
  );
}
