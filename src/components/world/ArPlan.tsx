import type { layout } from "@/ar";
import { useLocale } from "@/i18n";

// The plan and the 3D scene share a back edge, order and gaps. No minimum
// rectangle sizes: a narrow item must not borrow space from its neighbour.
export default function ArPlan({
  scene,
}: {
  scene: ReturnType<typeof layout>;
}) {
  const { t, locale } = useLocale();
  const { size, parts } = scene;
  const scale = Math.min(252 / size.w, 144 / size.d);
  const w = size.w * scale,
    d = size.d * scale;
  const height = Math.max(124, d + 76);
  const cm = (n: number) => n.toLocaleString(locale) + " cm";
  function measure(
    x: number,
    y: number,
    width: number,
    value: number,
    angle = 0
  ) {
    return (
      <g transform={"translate(" + x + " " + y + ") rotate(" + angle + ")"}>
        <path
          d={"M0 -5V5M0 0H" + width + "m0 -5V5"}
          stroke="#396ba8"
          strokeWidth="1.2"
        />
        <text x={width / 2} y={-7} fontSize="13" fontWeight="700">
          {cm(value)}
        </text>
      </g>
    );
  }
  return (
    <svg
      className="ar-plan"
      viewBox={"0 0 330 " + height}
      role="img"
      aria-label={t("arPlan") + " · " + cm(size.w) + " × " + cm(size.d)}
      textAnchor="middle"
      fill="#103967"
    >
      <g
        transform={"translate(" + (150 - w / 2) + " " + (height - d) / 2 + ")"}
      >
        {measure(0, -11, w, size.w)}
        {measure(w + 11, 0, d, size.d, 90)}
        {parts.map(({ left, size: item, name }, i) => {
          const width = scale * item.w,
            depth = scale * item.d;
          const showName = width > name.length * 9 + 10 && depth > 34;
          return (
            <g key={i} transform={"translate(" + scale * left + " 0)"}>
              <rect
                width={width}
                height={depth}
                rx="2"
                fill="#f9fcff"
                stroke="#115ab8"
                strokeWidth="1.6"
              />
              <rect
                x={width * 0.21}
                y={depth - 2}
                width={width * 0.58}
                height="4"
                rx="1"
                fill="#ffcf00"
              />
              {width > 15 && depth > 16 && (
                <text
                  x={width / 2}
                  y={depth / 2 + 4}
                  fontWeight="700"
                  fontSize="12"
                >
                  {showName ? name : i + 1}
                </text>
              )}
            </g>
          );
        })}
        <text x={w / 2} y={d + 23} fontSize="12">
          {t("arFront")}
        </text>
      </g>
    </svg>
  );
}
