const paths = {
  cube: "M2 8V3h5M17 3h5v5M22 16v5h-5M7 21H2v-5M5 8.5 12 5l7 3.5v7L12 19l-7-3.5zM5 8.5l7 3.6 7-3.6M12 12v7",
  orbit: "M5 17c-2-1-3-2-3-4 0-3 4-5 10-5s10 2 10 5-5 5-11 5m3-3-3 3 3 3M12 3v9",
  location:
    "M12 22s8-8.5 8-13a8 8 0 0 0-16 0c0 4.5 8 13 8 13Zm3-13a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  star: "M12 2v20M2 12h20M5 5l14 14M5 19 19 5",
  layers: "m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5",
  award:
    "M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2v2a5 5 0 0 0 5 5M18 5h4v2a5 5 0 0 1-5 5M12 15v5M7 21h10",
  ruler: "m2 16 14-14 6 6L8 22Zm4-4 3 3m1-7 2 2m2-6 3 3",
  shuffle:
    "M3 6h2c6 0 7 12 14 12h2m-3-3 3 3-3 3M3 18h2c2 0 3-1 4-3m6-7c1-1 2-2 4-2h2m-3-3 3 3-3 3",
  reset: "M4 5v6h6M4 11a8 8 0 1 1 1 5",
  link: "M9 15l6-6M8 10l-3 3a4 4 0 1 0 6 6l3-3m2-2 3-3a4 4 0 1 0-6-6l-3 3",
  edit: "m4 15-1 6 6-1L21 8l-5-5ZM13 6l5 5",
  search: "M20.5 20.5 16 16 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z",
  heart:
    "M20.8 5.9a5.3 5.3 0 0 0-7.6 0L12 7.2l-1.2-1.3a5.3 5.3 0 0 0-7.6 7.5L12 22l8.8-8.6a5.3 5.3 0 0 0 0-7.5Z",
  globe:
    "M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM2 12h20M12 2c6 5 6 15 0 20-6-5-6-15 0-20Z",
  adjust:
    "M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  check: "M4 12l5 5L20 6",
  trend: "M3 4v16h18M6 14l5-6 4 4 6-8",
  compare: "M3 7h17l-4-4m5 14H4l4 4",
  out: "M6 18 18 6M6 6h12v12",
  right: "m9 5 7 7-7 7",
  back: "M21 12H3l7-7M3 12l7 7",
  down: "m6 9 6 6 6-6",
  close: "m6 6 12 12M6 18 18 6",
  sort: "M3 6h18M6 12h12M9 18h6",
  all: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  furniture:
    "M5 10V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M5 18v2m14-2v2M2 12a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z",
  storage: "M2.5 5h19v4h-19zM4 9v10h16V9m-10 4h4",
  kitchen: "M3 3v5a3 3 0 0 0 6 0V3M6 3v18m13 0V3c-3 1-5 5-5 10h5",
  bath: "M2 12h20m-19 0 1 5q.3 2 3 2h10q2.7 0 3-2l1-5M5 12V6a3 3 0 0 1 6 0m-2 1h4M7 19l-1 2m11-2 1 2",
  lamp: "M8 3h8l4 11H4zM12 14v7m-5 0h10m0-7v3",
  textile:
    "M8 6c-3-4-7-1-5 2a11 11 0 0 1 0 8c-2 3 2 6 5 3h8c3 3 7 0 5-3a11 11 0 0 1 0-8c2-3-2-6-5-2Z",
  decor:
    "M12 13V8C6 9 4 6 4 3c5 0 8 1 8 5Zm0 3c0-5 3-6 8-6-1 4-3 6-8 6Zm-6 1h12l-2 5H8z",
  other:
    "M5 12a1 1 0 1 1-2 0 1 1 0 1 1 2 0Zm8 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0Zm8 0a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z",
  clock: "M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM12 6v6l4 2",
};
export type IconName = keyof typeof paths;
export function Icon({
  name,
  size = 20,
  filled = false,
}: {
  name: IconName;
  size?: number;
  filled?: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Mark() {
  return (
    <svg
      aria-hidden="true"
      width="42"
      height="42"
      viewBox="0 0 48 48"
      fill="none"
    >
      <circle cx="22" cy="24" r="18" fill="#1156C3" />
      <g transform="rotate(24 22 24)" stroke="white" strokeWidth="1.65">
        <ellipse cx="22" cy="24" rx="8.2" ry="17.5" />
        <path d="M4 24h36M7 15q15 4 30 0M7 33q15-4 30 0" />
      </g>
      <circle cx="22" cy="24" r="17.4" stroke="#1156C3" strokeWidth="2" />
      <path
        d="M37 1q1.5 9 11 11-9.5 1.5-11 11-2-9.5-11-11Q35.5 10 37 1Z"
        fill="#ffcf21"
        stroke="white"
        strokeWidth="1.4"
      />
    </svg>
  );
}
