const paths = {
  reset: "M3 11a9 9 0 1 1 2.6 7M3 4v7h7",
  play: "M6 4l13 8L6 20z",
  guide: "M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14",
  settings: "M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  close: "M5 5l14 14M19 5L5 19",
  events: "M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  info: "M12 11v5m0-9v.3M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
  arrow: "M3 12h18m-6-6 6 6-6 6",
  clear: "M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7",
};
export function Icon({
  name,
  size = 17,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === "play" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Logo() {
  return (
    <svg
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="#fa5520"
      aria-hidden="true"
    >
      <path d="M1 9 16 1l15 8-15 8zM1 12l15 8 15-8v5l-15 8-15-8zM1 20l15 8 15-8v4L16 32 1 24z" />
    </svg>
  );
}
// Decorative package layers never represent sets, ways or bytes.
const colors = [
  ["#31394a", "#535d70", "#1d2534", "#808b9d"],
  ["#ff844c", "#ffad73", "#cd4619", "#ed6020"],
  ["#538cf1", "#93baff", "#285bc7", "#3a72d9"],
  ["#9873e7", "#bc9efa", "#6245b4", "#805bd8"],
  ["#31aa91", "#74d5bc", "#167b69", "#229781"],
];
export function Package({
  kind,
  index = 0,
}: {
  kind: "request" | "cache" | "ram";
  index?: number;
}) {
  const cpu = kind === "request",
    ram = kind === "ram";
  const [top, light, dark, side] = colors[cpu ? 0 : ram ? 4 : 1 + (index % 3)]!;
  const layers = cpu || ram ? 1 : 2 + Math.min(index, 2);
  return (
    <svg className="package" viewBox="0 0 128 110" aria-hidden="true">
      {ram ? (
        <g transform="translate(2 5)">
          {[0, 1].map((i) => (
            <g key={i} transform={`translate(${i * 22} ${i * 11})`}>
              <path d="M9 53 89 12l5 3v40L14 96l-5-3z" fill={dark} />
              <path d="M14 56 94 15v40L14 96z" fill={top} />
              <path d="M9 53 89 12l5 3-80 41z" fill={light} />
              <g transform="matrix(1 -.51 0 1 14 56)">
                {Array.from({ length: 4 }, (_, j) => (
                  <g key={j} transform={`translate(${6 + 18 * j} 8)`}>
                    <path d="M0 0h13v20H0l-2-2V-2h13l2 2" fill="#222e37" />
                    <path d="M0 0h13v20H0z" fill="#394551" />
                    <path d="M1 1h11" stroke="#667481" />
                  </g>
                ))}
                {Array.from({ length: 17 }, (_, j) => (
                  <rect
                    key={j}
                    x={3 + 4.4 * j}
                    y="33"
                    width="3"
                    height="6"
                    fill="#ffce6b"
                  />
                ))}
              </g>
            </g>
          ))}
        </g>
      ) : (
        <>
          {Array.from({ length: layers }, (_, i) => (
            <g key={i} transform={`translate(0 ${(cpu ? 11 : 24) - i * 8})`}>
              <path d="M12 41 64 14l52 27v9L64 77 12 50z" fill={dark} />
              <path d="M12 41 64 68v9L12 50z" fill={side} />
              <path
                d="M12 41 64 14l52 27-52 27z"
                fill={top}
                stroke={light}
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
              {i === 0 &&
                [1, -1].map((sign) => (
                  <g key={sign} transform={`translate(64 0) scale(${sign} 1)`}>
                    {Array.from({ length: 10 }, (_, k) => (
                      <path
                        key={k}
                        d={`M${5 + k * 4.8} ${70 - k * 2.49}v5l4 2v3`}
                        stroke={cpu ? "#939ead" : dark}
                        strokeWidth="2.6"
                        fill="none"
                      />
                    ))}
                  </g>
                ))}
            </g>
          ))}
          {cpu ? (
            <g>
              <path d="M25 47 64 27l39 20v8L64 75 25 55z" fill="#8290a1" />
              <path d="M25 47 64 27l39 20-39 20z" fill="#d2dbe4" />
              <path d="M37 47 64 33l27 14-27 14z" fill="#465266" />
              <path d="M44 47 64 37l20 10-20 10z" fill="#293448" />
            </g>
          ) : (
            <g
              transform={`matrix(1 .52 -1 .52 64 ${42 - (layers - 1) * 8})`}
              stroke={light}
              strokeWidth="1.3"
              fill="none"
            >
              {[0, 10, 20, 30, 40].map((n) => (
                <path key={n} d={`M${n} 0v40 M0 ${n}h40`} />
              ))}
            </g>
          )}
        </>
      )}
    </svg>
  );
}
