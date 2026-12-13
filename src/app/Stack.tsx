// Conceptual artwork only. Tiles have no mapping to hardware parameters.
export function Stack() {
  return (
    <svg viewBox="0 0 440 350" aria-hidden="true" className="stack">
      <defs>
        <pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="1" fill="currentColor" opacity=".22" />
        </pattern>
        <g
          id="plate"
          stroke="currentColor"
          strokeLinejoin="round"
          strokeWidth="1.6"
        >
          <path fill="var(--edge)" d="M56 94v16l164 83 164-83V94L220 177Z" />
          <path fill="var(--face)" d="M56 94 220 11 384 94 220 177Z" />
          <path d="M220 177v16" />
          {Array.from({ length: 16 }, (_, i) => (
            <path
              key={i}
              d={`M${67 + i * 9.5} ${103 + i * 4.8}v7 M${373 - i * 9.5} ${103 + i * 4.8}v7`}
            />
          ))}
        </g>
      </defs>
      <rect width="440" height="350" fill="url(#grid)" />
      <use href="#plate" y="146" />
      <use href="#plate" y="73" />
      <use href="#plate" className="top" />
      <g transform="matrix(1 .505 -1 .505 220 32)" fill="none" stroke="#fff">
        {Array.from({ length: 8 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${i * 17.5}h140 M${i * 17.5} 0v140`}
            opacity=".55"
          />
        ))}
        <rect width="140" height="140" />
        <path
          fill="white"
          d="M35 52.5h35v35H35zM87.5 17.5H105V35H87.5zM105 105h17.5v17.5H105z"
        />
      </g>
    </svg>
  );
}
