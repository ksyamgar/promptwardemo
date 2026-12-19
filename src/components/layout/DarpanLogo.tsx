import React, { useId } from 'react';

interface DarpanLogoProps {
  className?: string;
}

/**
 * Crisp vector brand mark matching `public/favicon.svg`:
 * a faceted obsidian mirror ("Darpan") reflecting an emerald/cyan prism star.
 */
export const DarpanLogo: React.FC<DarpanLogoProps> = ({ className = 'w-8 h-8' }) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `dp-bg-${uid}`;
  const borderId = `dp-border-${uid}`;
  const facetLId = `dp-facet-l-${uid}`;
  const facetRId = `dp-facet-r-${uid}`;
  const sheenId = `dp-sheen-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={`${className} shrink-0 drop-shadow-sm`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#192332" />
          <stop offset="55%" stopColor="#0F1520" />
          <stop offset="100%" stopColor="#0B0D12" />
        </linearGradient>
        <linearGradient id={borderId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#A78BFA" stopOpacity="0.75" />
        </linearGradient>
        <linearGradient id={facetLId} x1="18" y1="16" x2="34" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
        <linearGradient id={facetRId} x1="30" y1="16" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.88" />
        </linearGradient>
        <linearGradient id={sheenId} x1="10" y1="8" x2="44" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill={`url(#${bgId})`}
        stroke={`url(#${borderId})`}
        strokeWidth="2.2"
      />
      <path
        d="M18 4H46C53.7 4 60 10.3 60 18V22L10 46V18C10 10.3 13.5 4 18 4Z"
        fill={`url(#${sheenId})`}
      />
      <circle
        cx="32"
        cy="32"
        r="20"
        fill="none"
        stroke="#38BDF8"
        strokeWidth="1.2"
        strokeOpacity="0.28"
        strokeDasharray="5 5"
      />
      <path d="M32 13L18.5 32L32 51V13Z" fill={`url(#${facetLId})`} />
      <path d="M32 13L45.5 32L32 51V13Z" fill={`url(#${facetRId})`} />
      <path
        d="M32 18.5L23.5 32L32 45.5L40.5 32L32 18.5Z"
        fill="#0B0D12"
        fillOpacity="0.52"
      />
      <path
        d="M32 23.5C32.7 28.4 35.6 31.3 40.5 32C35.6 32.7 32.7 35.6 32 40.5C31.3 35.6 28.4 32.7 23.5 32C28.4 31.3 31.3 28.4 32 23.5Z"
        fill="#ECFDF5"
      />
      <circle cx="46.5" cy="17.5" r="2.8" fill="#34D399" />
    </svg>
  );
};
