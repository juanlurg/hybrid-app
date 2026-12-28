/**
 * A lift's heaviest set as a line. `values` is one point a week, null while
 * there was nothing to draw yet. The last point carries the dot.
 */
export function Trend({
  values,
  width,
  height,
  className,
}: {
  values: Array<number | null>;
  width: number;
  height: number;
  className?: string;
}) {
  const points = values.flatMap((v, i) => (v == null ? [] : [[i, v] as const]));
  if (points.length < 2) return <span className={className} />;
  const [first] = points[0];
  const [last] = points[points.length - 1];
  const kg = points.map(([, v]) => v);
  const min = Math.min(...kg);
  const span = Math.max(...kg) - min;
  const pad = 6;
  const x = (i: number) =>
    pad + ((i - first) / Math.max(1, last - first)) * (width - 2 * pad);
  const y = (v: number) =>
    span === 0
      ? height / 2
      : height - pad - ((v - min) / span) * (height - 2 * pad);
  const [lastWeek, lastKg] = points[points.length - 1];
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <polyline points={points.map(([i, v]) => `${x(i)},${y(v)}`).join(" ")} />
      <circle
        cx={x(lastWeek)}
        cy={y(lastKg)}
        r={4.5}
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}
