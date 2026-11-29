import React from "react";

export function SphereIllustration({ slug, className = "w-16 h-16" }: { slug: string; className?: string }) {
  switch (slug) {
    case "tram":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <path d="M28 14h16M36 14v5" stroke="#575756" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="20" y="19" width="32" height="31" rx="7" fill="#4f94d4" />
          <rect x="24" y="24" width="24" height="12" rx="3" fill="#dff3ff" />
          <circle cx="27" cy="43" r="2.5" fill="#ffd966" />
          <circle cx="45" cy="43" r="2.5" fill="#ffd966" />
          <path d="M25 50l-4 7M47 50l4 7M18 57h36" stroke="#575756" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "dpir":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <circle cx="26" cy="27" r="6" fill="#ff9f80" />
          <circle cx="45" cy="25" r="6" fill="#5d78ff" />
          <path d="M16 49c0-7 5-12 10-12s10 5 10 12" fill="#0052CC" />
          <path d="M35 49c0-8 5-13 10-13s10 5 10 13" fill="#ff625e" />
          <rect x="29" y="42" width="14" height="11" rx="2" fill="#282828" opacity="0.85" />
        </svg>
      );
    case "transport":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <rect x="14" y="23" width="44" height="24" rx="5" fill="#2d82c5" />
          <rect x="18" y="27" width="16" height="9" rx="2" fill="#dff3ff" />
          <rect x="37" y="27" width="17" height="9" rx="2" fill="#dff3ff" />
          <circle cx="24" cy="48" r="5" fill="#282828" />
          <circle cx="48" cy="48" r="5" fill="#282828" />
          <circle cx="24" cy="48" r="2" fill="#ffffff" />
          <circle cx="48" cy="48" r="2" fill="#ffffff" />
        </svg>
      );
    case "pets":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <ellipse cx="36" cy="43" rx="14" ry="11" fill="#d99b66" />
          <circle cx="28" cy="30" r="6" fill="#c7834c" />
          <circle cx="44" cy="30" r="6" fill="#c7834c" />
          <circle cx="36" cy="34" r="9" fill="#f0b884" />
          <circle cx="33" cy="33" r="1.6" fill="#282828" />
          <circle cx="39" cy="33" r="1.6" fill="#282828" />
          <ellipse cx="36" cy="37" rx="2.5" ry="1.8" fill="#282828" />
        </svg>
      );
    case "sport":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <rect x="16" y="34" width="40" height="5" rx="2" fill="#2ca58d" />
          <path d="M36 34v18M24 39l-5 13M48 39l5 13" stroke="#575756" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="25" cy="23" r="5" fill="#3e41c7" />
          <circle cx="47" cy="22" r="5" fill="#DC2626" />
        </svg>
      );
    case "molodezh":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <circle cx="28" cy="26" r="6" fill="#ff8f6b" />
          <circle cx="44" cy="28" r="6" fill="#3f6df6" />
          <path d="M18 52c0-8 5-14 10-14s10 6 10 14" fill="#0e9bff" />
          <path d="M34 52c0-7 5-13 10-13s10 6 10 13" fill="#DC2626" />
        </svg>
      );
    case "volunteer":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <path
            d="M36 48s-14-8.6-14-18a8 8 0 0 1 14-5.2A8 8 0 0 1 50 30c0 9.4-14 18-14 18z"
            fill="#DC2626"
          />
          <path d="M19 46c4 5 11 8 17 8s13-3 17-8" stroke="#8a2be2" strokeWidth="3.5" fill="none" strokeLinecap="round" />
        </svg>
      );
    case "ecology":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <path d="M22 48c0-16 14-26 28-24-2 16-12 28-28 24z" fill="#059669" />
          <path d="M22 48c7-7 16-14 26-22" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case "railway":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <path d="M14 44l10-14h26c6 0 10 5 10 11v3H14z" fill="#e63946" />
          <path d="M24 30h22l-4 7H20z" fill="#dff3ff" />
          <path d="M14 50h44" stroke="#575756" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case "social":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <path d="M20 38l10-8 8 6 12-7 5 6-14 12-10-4-7 5z" fill="#f2b89b" />
          <path d="M17 37l8-6M55 35l-8-6" stroke="#dc748b" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case "culture":
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.92" />
          <rect x="20" y="24" width="32" height="24" rx="3" fill="#c3553a" />
          <path d="M24 28h24v16H24z" fill="#fff5e6" />
          <path d="M36 28v16M27 33h6M39 33h6M27 38h6M39 38h6" stroke="#c3553a" strokeWidth="2" />
        </svg>
      );
    case "other":
    default:
      return (
        <svg viewBox="0 0 72 72" className={className} aria-hidden="true">
          <circle cx="36" cy="36" r="32" fill="#ffffff" opacity="0.95" />
          <path
            d="M36 16c-8.8 0-16 7.2-16 16 0 5.7 3 10.7 7.6 13.5 1.4.9 2.4 2.3 2.4 4V52h12v-2.5c0-1.7 1-3.1 2.4-4C49 42.7 52 37.7 52 32c0-8.8-7.2-16-16-16z"
            fill="#0052CC"
          />
          <rect x="30" y="54" width="12" height="4" rx="2" fill="#575756" />
        </svg>
      );
  }
}
