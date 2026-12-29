export function ConcentricRings(props: {
  /** Fraction from 0 to 1 shown by the inner circle area. */
  percent: number;
  centerText: string;
  ariaLabel: string;
}) {
  const clamped = () => Math.min(1, Math.max(0, props.percent));
  const innerRadius = () =>
    Math.max(40, 235 * Math.sqrt(clamped())).toFixed(1);
  return (
    <svg
      class="year-rings"
      viewBox="0 0 512 512"
      role="img"
      aria-label={props.ariaLabel}
    >
      <circle cx="256" cy="256" r="235" fill="#1d4e73" />
      <circle cx="256" cy="256" r="202" fill="#2d6aa0" />
      <circle cx="256" cy="256" r="168" fill="#4a8fc5" />
      <circle cx="256" cy="256" r="130" fill="#7bb1de" />
      <circle
        cx="256"
        cy="256"
        r={innerRadius()}
        fill="#ffffff"
      />
      <text
        x="256"
        y="272"
        text-anchor="middle"
        font-size="46"
        font-weight="800"
        fill="#142f4b"
      >
        {props.centerText}
      </text>
    </svg>
  );
}
