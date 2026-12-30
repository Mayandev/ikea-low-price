type Axis = "w" | "d" | "h";

type Props = {
  size: Partial<Record<Axis, number>>;
  labels: Record<Axis, string>;
  active?: Axis;
};

export default function FitDiagram({ size, labels, active }: Props) {
  const width = size.w || 50;
  const depth = size.d || 36;
  const height = size.h || 34;
  // Keep the arrows legible even for very tall or shallow spaces.
  const scale = Math.min(
    118 / (width + depth),
    78 / (height + (width + depth) / 3)
  );
  const w = Math.max(28, Math.min(90, width * scale));
  const d = Math.max(28, Math.min(90, depth * scale));
  const h = Math.max(25, Math.min(78 - (w + d) / 3, height * scale));

  function measure(axis: Axis, x: number, y: number, dx: number, dy: number) {
    const selected = axis === active;
    const length = Number(Math.hypot(dx, dy).toFixed(4));
    const angle = ((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(4);
    return (
      <g
        transform={`translate(${x} ${y})`}
        fill={selected ? "#07377e" : "#225497"}
      >
        <g
          transform={`rotate(${angle})`}
          stroke={selected ? "#0752bf" : "#4678b8"}
          strokeWidth={selected ? 2 : 1.4}
          fill="none"
        >
          <path
            d={`M0 0H${length} M4 -2.5L0 0l4 2.5 M${
              length - 4
            } -2.5l4 2.5-4 2.5`}
          />
        </g>
        <g
          transform={`translate(${dx / 2 - (axis === "h" ? 13 : 0)} ${
            dy / 2 + (axis === "h" ? 0 : 15)
          })`}
        >
          {selected && (
            <rect
              x="-10"
              y="-10"
              width="20"
              height="20"
              rx="7"
              fill="#ffda28"
            />
          )}
          <text y="5" fontSize="14" fontWeight="700" textAnchor="middle">
            {labels[axis]}
          </text>
        </g>
      </g>
    );
  }

  return (
    <svg
      className="fit-diagram"
      width="160"
      height="114"
      viewBox="0 0 160 114"
      aria-hidden="true"
      focusable="false"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g
        transform={`translate(${92 - (w + d) / 2} ${43 + (d - w) / 6 - h / 2})`}
      >
        <g stroke="#1459b9" strokeWidth="1.5">
          <path
            fill="#dcecff"
            d={`M0 0l${d} ${-d / 3} ${w} ${w / 3} ${-d} ${d / 3}Z`}
          />
          <path fill="#96c3ff" d={`M0 0l${w} ${w / 3}v${h}l${-w} ${-w / 3}Z`} />
          <path
            fill="#498df1"
            d={`M${w} ${w / 3}l${d} ${-d / 3}v${h}l${-d} ${d / 3}Z`}
          />
        </g>
        {measure("h", -9, 0, 0, h)}
        {measure("w", -2, h + 9, w, w / 3)}
        {measure("d", w + 2, h + w / 3 + 9, d, -d / 3)}
      </g>
    </svg>
  );
}
