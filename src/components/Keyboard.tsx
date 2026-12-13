/** A keyboard showing one chord: left hand in blue, right hand in gold, with note names on the lit keys. */
const BLACK = [1, 3, 6, 8, 10];
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

const label = (name: string | undefined, midi: number) =>
  (name ? name.replace(/-?\d+$/, '').replace('#', '♯').replace(/([A-G])b/, '$1♭') : NAMES[midi % 12]);

export function Keyboard({ lh, rh, lhNames = [], rhNames = [], from = 36, to = 84 }: {
  lh: number[]; rh: number[]; lhNames?: string[]; rhNames?: string[]; from?: number; to?: number;
}) {
  const whites: number[] = [];
  for (let m = from; m <= to; m++) if (!BLACK.includes(m % 12)) whites.push(m);
  const w = 100 / whites.length;
  const nameOf = (m: number) => {
    const i = lh.indexOf(m);
    if (i >= 0) return label(lhNames[i], m);
    const j = rh.indexOf(m);
    return j >= 0 ? label(rhNames[j], m) : null;
  };
  const fill = (m: number, black: boolean) => (lh.includes(m) ? '#6fa8dc' : rh.includes(m) ? (black ? '#e8bd63' : '#d9a441') : black ? '#1b1c1e' : '#f4efe4');
  return (
    <div className="relative h-[130px] overflow-hidden rounded-xl bg-black sm:h-[150px]" role="img"
      aria-label={`Keyboard: left hand ${lh.map((m) => nameOf(m)).join(' ')}; right hand ${rh.map((m) => nameOf(m)).join(' ')}`} data-testid="keyboard">
      <svg className="h-full w-full">
        {whites.map((m, i) => (
          <g key={m}>
            <rect x={`${i * w}%`} y="0" width={`${w}%`} height="100%" fill={fill(m, false)} stroke="#222" />
            {nameOf(m) && <text x={`${(i + 0.5) * w}%`} y="92%" textAnchor="middle" fontSize="12" fontWeight="700" fill="#111">{nameOf(m)}</text>}
            {m % 12 === 0 && !nameOf(m) && <text x={`${(i + 0.5) * w}%`} y="92%" textAnchor="middle" fontSize="9" fill="#999">C{m / 12 - 1}</text>}
          </g>
        ))}
        {whites.map((m, i) => {
          const b = m + 1;
          if (b > to || !BLACK.includes(b % 12)) return null;
          return (
            <g key={`b${b}`}>
              <rect x={`${(i + 1) * w - w * 0.32}%`} y="0" width={`${w * 0.64}%`} height="60%" rx="2" fill={fill(b, true)} />
              {nameOf(b) && <text x={`${(i + 1) * w}%`} y="52%" textAnchor="middle" fontSize="10" fontWeight="700" fill="#111">{nameOf(b)}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
