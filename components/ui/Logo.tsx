interface LogoProps {
  size?: number;
}

/** Petit logo carnet + étincelle, identique à l'icône du manifeste. */
export default function Logo({ size = 32 }: LogoProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <defs>
        <linearGradient id="nb-logo-fond" x1="64" y1="32" x2="448" y2="480" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#6D28D9" />
        </linearGradient>
      </defs>
      <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#nb-logo-fond)" />
      <rect x="112" y="64" width="292" height="368" rx="36" fill="#F5F3FF" />
      <rect x="112" y="64" width="44" height="368" rx="18" fill="#6D28D9" />
      <rect x="188" y="128" width="168" height="14" rx="7" fill="#7C3AED" />
      <rect x="188" y="176" width="132" height="14" rx="7" fill="#A78BFA" />
      <rect x="188" y="224" width="154" height="14" rx="7" fill="#A78BFA" />
      <path d="M360 280l16.5 44.5L421 341l-44.5 16.5L360 402l-16.5-44.5L299 341l44.5-16.5L360 280z" fill="#FFFFFF" />
    </svg>
  );
}
