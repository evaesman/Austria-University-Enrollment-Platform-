/**
 * Small server-rendered charts for the analytics page. Single-series only (no categorical palette):
 * the mark uses the primary colour, text stays in text colours, grid and axes are recessive.
 * Each point has a hit area with a native tooltip, and every chart has a table view.
 */

type Point = { label: string; value: number | null; detail?: string };

export function WeeklyLineChart({
  points,
  max,
  format,
  target,
  targetLabel,
  title,
  tableLabels,
  testId,
}: {
  points: Point[];
  max: number;
  format: (v: number) => string;
  target?: number;
  targetLabel?: string;
  title: string;
  tableLabels: { week: string; value: string; detail: string; show: string };
  testId?: string;
}) {
  const W = 640;
  const H = 220;
  const pad = { l: 44, r: 28, t: 12, b: 28 };
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const top = max > 0 ? max : 1;
  const x = (i: number) => pad.l + (points.length <= 1 ? iw / 2 : (i * iw) / (points.length - 1));
  const y = (v: number) => pad.t + ih - (Math.min(v, top) / top) * ih;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  // Break the line where a week has no data.
  const segments: string[] = [];
  let cur = "";
  points.forEach((p, i) => {
    if (p.value === null) {
      if (cur) segments.push(cur);
      cur = "";
      return;
    }
    cur += `${cur ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
  });
  if (cur) segments.push(cur);
  const labelEvery = Math.max(1, Math.ceil(points.length / 7));

  return (
    <figure className="flex flex-col gap-2" data-testid={testId}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={title}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} className="stroke-border" strokeWidth={1} />
            <text x={pad.l - 6} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px]">{format(v)}</text>
          </g>
        ))}
        {points.map((p, i) =>
          i % labelEvery === 0 || i === points.length - 1 ? (
            <text key={p.label} x={x(i)} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[11px]">{p.label}</text>
          ) : null,
        )}
        {target !== undefined && (
          <g data-testid="target-line">
            <line x1={pad.l} x2={W - pad.r} y1={y(target)} y2={y(target)} className="stroke-muted-foreground" strokeWidth={1.5} strokeDasharray="5 4" />
            <text x={W - pad.r} y={y(target) - 6} textAnchor="end" className="fill-muted-foreground text-[11px] font-medium">{targetLabel}</text>
          </g>
        )}
        {segments.map((d) => (
          <path key={d} d={d} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {points.map((p, i) =>
          p.value === null ? null : (
            <g key={p.label} data-testid="chart-point" data-value={p.value}>
              <title>{`${p.label}: ${format(p.value)}${p.detail ? ` (${p.detail})` : ""}`}</title>
              <circle cx={x(i)} cy={y(p.value)} r={12} fill="transparent" />
              <circle cx={x(i)} cy={y(p.value)} r={4} className="fill-primary stroke-card" strokeWidth={2} />
            </g>
          ),
        )}
      </svg>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">{tableLabels.show}</summary>
        <table className="mt-2 w-full text-left text-sm">
          <thead>
            <tr className="text-muted-foreground"><th className="py-1 font-medium">{tableLabels.week}</th><th className="py-1 font-medium">{tableLabels.value}</th><th className="py-1 font-medium">{tableLabels.detail}</th></tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.label} className="border-t">
                <td className="py-1">{p.label}</td>
                <td className="py-1 tabular-nums">{p.value === null ? "—" : format(p.value)}</td>
                <td className="py-1 text-muted-foreground">{p.detail ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

/** Horizontal bars with the label above and the value at the end (funnel, reasons, stage times). */
export function BarList({ rows, format, testId, empty }: { rows: { label: string; value: number; note?: string }[]; format: (v: number) => string; testId?: string; empty: string }) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-3" data-testid={testId}>
      {rows.map((r) => (
        <li key={r.label} className="flex flex-col gap-1" title={`${r.label}: ${format(r.value)}${r.note ? ` · ${r.note}` : ""}`} data-testid="bar-row" data-value={r.value}>
          <span className="flex items-baseline justify-between gap-2 text-sm">
            <span>{r.label}</span>
            <span className="tabular-nums">
              <span className="font-medium">{format(r.value)}</span>
              {r.note && <span className="ml-2 text-xs text-muted-foreground">{r.note}</span>}
            </span>
          </span>
          <span className="h-2 w-full rounded-full bg-muted">
            <span className="block h-2 rounded-full bg-primary" style={{ width: `${max ? Math.max(2, (r.value / max) * 100) : 0}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}
