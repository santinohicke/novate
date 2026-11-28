// Símbolo de Novate: dos trazos que se entrelazan en una N (dev y operador unidos por el acuerdo).
// El trazo oscuro usa currentColor para adaptarse al modo claro u oscuro; el lima es fijo.
const PATH =
  "M0 55 Q0 40 14 31 L44 12 Q56 5 68 9 L188 79 Q196 84 196 92 L196 135 L72 62 Q64 58 64 68 L64 220 Q64 226 58 223 L14 197 Q0 189 0 175 Z";

export function BrandMark({
  className = "",
  title,
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 280 226"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d={PATH} fill="currentColor" />
      <path d={PATH} fill="#A3F52B" transform="rotate(180 140 113)" />
    </svg>
  );
}
