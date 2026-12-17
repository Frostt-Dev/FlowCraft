export function BrandLogo({
  size = 36,
  showText = true,
}: {
  size?: number;
  showText?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform hover:scale-105"
      >
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="14"
          fill="#121212"
          stroke="#2a2a2a"
          strokeWidth="2"
        />
        <path
          d="M22 32H31L42 20M31 32L42 44"
          stroke="#ffffff"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="19" cy="32" r="6" fill="#ea7a3e" />
        <circle
          cx="44"
          cy="20"
          r="5.5"
          fill="#121212"
          stroke="#ea7a3e"
          strokeWidth="3.5"
        />
        <circle cx="44" cy="44" r="5.5" fill="#ea7a3e" />
      </svg>
      {showText && (
        <span className="text-lg font-semibold text-foreground tracking-tight">
          FlowCraft
        </span>
      )}
    </span>
  );
}
