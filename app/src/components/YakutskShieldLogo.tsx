"use client";

import React, { useId } from "react";

export function YakutskShieldLogo({
  size = 40,
  title,
  className = "",
}: {
  size?: number;
  title?: string;
  className?: string;
}) {
  const height = Math.round(size * (48 / 42));
  return (
    <svg
      width={size}
      height={height}
      viewBox="71 16 42 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      className={`shrink-0 ${className}`}
    >
      {title && <title>{title}</title>}
      <path
        d="M72.0625 17.3125H111.938V40C111.938 51 101.625 57.875 92 62.6875C82.375 57.875 72.0625 51 72.0625 40V17.3125Z"
        fill="var(--yak-primary)"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M91.5341 22.3721H92.4691V27.0471L96.6766 29.3846V31.2546H95.2741V34.0596L106.027 39.6696L101.819 42.4746L99.4816 41.5396V54.6296H94.3391V48.5521H89.6641V54.6296H84.5216V41.5396L82.1841 42.4746L77.9766 39.6696L88.7291 34.0596V31.2546H87.3266V29.3846L91.5341 27.0471V22.3721ZM90.1316 31.2546V34.0596H93.8716V31.2546H90.1316ZM89.1966 40.1371V42.4746H94.8066V40.1371H89.1966ZM89.1966 44.3446V46.2146H94.8066V44.3446H89.1966Z"
        fill="var(--yak-surface)"
      />
    </svg>
  );
}

export function YakutskTowerWatermark({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="1080 2405 360 414"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      data-decorative-media="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M1254.45 2405.5H1266.42V2465.36L1320.29 2495.29V2519.23H1302.34V2555.14L1440 2626.96L1386.13 2662.88L1356.2 2650.91V2818.5H1290.36V2740.69H1230.51V2818.5H1164.67V2650.91L1134.74 2662.88L1080.88 2626.96L1218.54 2555.14V2519.23H1200.58V2495.29L1254.45 2465.36V2405.5ZM1236.5 2519.23V2555.14H1284.38V2519.23H1236.5ZM1224.53 2632.95V2662.88H1296.35V2632.95H1224.53ZM1224.53 2686.82V2710.76H1296.35V2686.82H1224.53Z"
        fill="var(--yak-footer-tower)"
      />
    </svg>
  );
}

export function YakutskCrystalWatermark({ className = "" }: { className?: string }) {
  const maskId = useId();
  return (
    <svg
      viewBox="-86 107 440 490"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      data-decorative-media="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <mask
        id={maskId}
        style={{ maskType: "luminance" }}
        maskUnits="userSpaceOnUse"
        x="-86"
        y="107"
        width="439"
        height="489"
      >
        <path
          d="M133.665 107.357L348.975 229.366V473.384L133.665 595.393L-81.6445 473.384V229.366L133.665 107.357Z"
          fill="white"
        />
        <path
          d="M133.665 229.366L241.32 290.371M133.665 229.366L26.0105 290.371M133.665 229.366V107.357M241.32 290.371V412.38M241.32 290.371L348.975 229.366M241.32 412.38L133.665 473.384M241.32 412.38L348.975 473.384M133.665 473.384L26.0105 412.38M133.665 473.384V595.393M26.0105 412.38V290.371M26.0105 412.38L-81.6445 473.384M26.0105 290.371L-81.6445 229.366"
          strokeWidth="14.354"
          stroke="black"
        />
      </mask>
      <g mask={`url(#${maskId})`}>
        <path
          opacity="0.06"
          d="M-96 93.0039H363.328V609.748H-96V93.0039Z"
          fill="var(--yak-primary)"
        />
      </g>
    </svg>
  );
}
