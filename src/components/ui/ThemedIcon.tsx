"use client";

import React from "react";
import { useTheme } from "@/lib/theme/theme-provider";

export type ThemedIconName =
  | "tab-plan"
  | "pin-pending"
  | "tab-photos"
  | "tab-budget"
  | "tab-packing"
  | "tab-info"
  | "day-sun"
  | "nav-trip"
  | "nav-create"
  | "nav-bell"
  | "nav-admin"
  | "nav-profile"
  | "admin-db"
  | "admin-users"
  | "admin-logs";

export default function ThemedIcon({
  name,
  className = "w-4 h-4 object-contain shrink-0",
}: {
  name: ThemedIconName;
  className?: string;
}) {
  const { isDark } = useTheme();

  if (!isDark) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`/icons/${name}.gif`} alt="" className={className} />
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      className={`${className} shrink-0`}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ti-silver" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F4F4F5" />
          <stop offset="55%" stopColor="#9CA3AF" />
          <stop offset="100%" stopColor="#52525B" />
        </linearGradient>
        <linearGradient id="ti-gun" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#32363E" />
          <stop offset="100%" stopColor="#181A1E" />
        </linearGradient>
        <linearGradient id="ti-crimson" x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C9182B" />
          <stop offset="100%" stopColor="#7A0C18" />
        </linearGradient>
        <linearGradient id="ti-gold" x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5D77F" />
          <stop offset="55%" stopColor="#D4AF37" />
          <stop offset="100%" stopColor="#8C6D14" />
        </linearGradient>
      </defs>

      {name === "tab-plan" && (
        <>
          <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" fill="url(#ti-gun)" stroke="url(#ti-silver)" strokeWidth="1.4" />
          <path d="M3.5 9.5h17" stroke="url(#ti-silver)" strokeWidth="1.2" />
          <path d="M8 2.5v3M16 2.5v3" stroke="url(#ti-silver)" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M7.5 13.5h5M7.5 17h8" stroke="url(#ti-gold)" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {name === "pin-pending" && (
        <>
          <path
            d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 1 1 13 0C18.5 14.8 12 21 12 21Z"
            fill="url(#ti-gun)"
            stroke="url(#ti-silver)"
            strokeWidth="1.4"
          />
          <circle cx="12" cy="9.8" r="2.6" fill="url(#ti-crimson)" stroke="url(#ti-gold)" strokeWidth="0.9" />
        </>
      )}
      {name === "tab-photos" && (
        <>
          <rect x="3.5" y="5" width="17" height="14" rx="2.5" fill="url(#ti-gun)" stroke="url(#ti-silver)" strokeWidth="1.4" />
          <circle cx="8.5" cy="10" r="1.7" fill="url(#ti-gold)" />
          <path d="m4.5 17 4.8-4.8 3.2 3.2 2.5-2.5 4.5 4.1" stroke="url(#ti-silver)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {name === "tab-budget" && (
        <>
          <rect x="3" y="6.5" width="18" height="11" rx="2" fill="url(#ti-gun)" stroke="url(#ti-silver)" strokeWidth="1.4" />
          <circle cx="12" cy="12" r="2.6" fill="url(#ti-gold)" />
          <path d="M6.5 10v4M17.5 10v4" stroke="url(#ti-silver)" strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {name === "tab-packing" && (
        <>
          <rect x="5" y="7" width="14" height="13" rx="2" fill="url(#ti-gun)" stroke="url(#ti-silver)" strokeWidth="1.4" />
          <path d="M9 7V5a3 3 0 0 1 6 0v2" stroke="url(#ti-silver)" strokeWidth="1.4" />
          <path d="M5 12h14" stroke="url(#ti-crimson)" strokeWidth="1.6" />
        </>
      )}
      {name === "tab-info" && (
        <>
          <circle cx="12" cy="12" r="9" fill="url(#ti-gun)" stroke="url(#ti-silver)" strokeWidth="1.4" />
          <path d="M12 11v5" stroke="url(#ti-silver)" strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="12" cy="7.8" r="1.1" fill="url(#ti-gold)" />
        </>
      )}
      {name === "day-sun" && (
        <>
          <circle cx="12" cy="12" r="4.2" fill="url(#ti-gold)" />
          <path
            d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"
            stroke="url(#ti-silver)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
      {name === "nav-trip" && (
        <>
          <path d="M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5-5.5 2.5V6.5Z" fill="url(#ti-gun)" stroke="url(#ti-silver)" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M9 4v13.5M15 6.5V20" stroke="#71717A" strokeWidth="1.2" />
        </>
      )}
      {name === "nav-create" && (
        <path d="M12 5v14M5 12h14" stroke="#F8FAFC" strokeWidth="2.1" strokeLinecap="round" />
      )}
      {name === "nav-bell" && (
        <>
          <path
            d="M18 15.5H6l1.5-2.2V9.5a4.5 4.5 0 0 1 9 0v3.8L18 15.5Z"
            fill="url(#ti-gun)"
            stroke="url(#ti-silver)"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M10 18.2a2 2 0 0 0 4 0" stroke="url(#ti-crimson)" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {name === "nav-admin" && (
        <>
          <path
            d="M12 3 4.5 6.2v5.3c0 4.6 3.2 8.7 7.5 9.8 4.3-1.1 7.5-5.2 7.5-9.8V6.2L12 3Z"
            fill="url(#ti-gun)"
            stroke="url(#ti-silver)"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="m9.5 12 1.8 1.8 3.4-3.6" stroke="url(#ti-gold)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {name === "nav-profile" && (
        <>
          <circle cx="12" cy="8.5" r="3.5" fill="url(#ti-gun)" stroke="url(#ti-silver)" strokeWidth="1.4" />
          <path d="M5 19.5c.8-3.2 3.5-5 7-5s6.2 1.8 7 5" stroke="url(#ti-silver)" strokeWidth="1.5" strokeLinecap="round" />
        </>
      )}
      {name === "admin-db" && (
        <>
          <ellipse cx="12" cy="6.5" rx="7" ry="2.6" fill="url(#ti-gun)" stroke="url(#ti-silver)" strokeWidth="1.4" />
          <path d="M5 6.5v11c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-11M5 12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6" stroke="url(#ti-silver)" strokeWidth="1.4" />
        </>
      )}
      {name === "admin-users" && (
        <>
          <circle cx="9.5" cy="8.5" r="3" fill="url(#ti-gun)" stroke="url(#ti-silver)" strokeWidth="1.4" />
          <path d="M3.5 18.5c.7-2.6 2.9-4 6-4s5.3 1.4 6 4" stroke="url(#ti-silver)" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="16.8" cy="9.5" r="2.2" stroke="#9CA3AF" strokeWidth="1.3" />
          <path d="M16.8 14.2c1.9.3 3.3 1.5 3.7 3.5" stroke="#9CA3AF" strokeWidth="1.3" strokeLinecap="round" />
        </>
      )}
      {name === "admin-logs" && (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2.5" fill="url(#ti-gun)" stroke="url(#ti-silver)" strokeWidth="1.4" />
          <path d="M7.5 14.5 10.2 10.5l2.8 3 3.5-4.5" stroke="url(#ti-crimson)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}
