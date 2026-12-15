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
      {name === "tab-plan" && (
        <>
          <rect x="3" y="4" width="18" height="17" rx="2.5" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="1.6" />
          <path d="M3 9h18" stroke="#D4AF37" strokeWidth="1.4" />
          <path d="M8 2.5v3M16 2.5v3" stroke="#E5C76B" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M7.5 13.5h5M7.5 17h9" stroke="#C9182B" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {name === "pin-pending" && (
        <>
          <path
            d="M12 2.5c-3.9 0-7 3.1-7 7 0 5.2 7 12 7 12s7-6.8 7-12c0-3.9-3.1-7-7-7Z"
            fill="#7A0C18"
            stroke="#D4AF37"
            strokeWidth="1.6"
          />
          <circle cx="12" cy="9.5" r="2.6" fill="#D4AF37" />
        </>
      )}
      {name === "tab-photos" && (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="1.6" />
          <circle cx="8.5" cy="10" r="1.8" fill="#D4AF37" />
          <path d="M4.5 17l5-5 3.5 3.5 2.5-2.5 4 4" stroke="#C9182B" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {name === "tab-budget" && (
        <>
          <rect x="3" y="7" width="18" height="11" rx="2" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="1.6" />
          <circle cx="12" cy="12.5" r="2.6" fill="#7A0C18" stroke="#D4AF37" strokeWidth="1.3" />
          <path d="M6 10v5M18 10v5" stroke="#E5C76B" strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {name === "tab-packing" && (
        <>
          <rect x="5" y="7" width="14" height="13" rx="2" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="1.6" />
          <path d="M9 7V5a3 3 0 0 1 6 0v2" stroke="#E5C76B" strokeWidth="1.6" />
          <path d="M5 12h14" stroke="#7A0C18" strokeWidth="1.8" />
        </>
      )}
      {name === "tab-info" && (
        <>
          <circle cx="12" cy="12" r="9" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="1.6" />
          <path d="M12 10.5v5.5" stroke="#E5C76B" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="12" cy="7.5" r="1.1" fill="#C9182B" />
        </>
      )}
      {name === "day-sun" && (
        <>
          <circle cx="12" cy="12" r="4.5" fill="#7A0C18" stroke="#D4AF37" strokeWidth="1.6" />
          <path
            d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"
            stroke="#D4AF37"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </>
      )}
      {name === "nav-trip" && (
        <>
          <path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20V6.5Z" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M9 4v13.5M15 6.5V20" stroke="#7A0C18" strokeWidth="1.5" />
        </>
      )}
      {name === "nav-create" && (
        <>
          <rect x="4" y="4" width="16" height="16" rx="3" fill="#7A0C18" stroke="#D4AF37" strokeWidth="1.6" />
          <path d="M12 8v8M8 12h8" stroke="#E5C76B" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {name === "nav-bell" && (
        <>
          <path
            d="M18 15.5H6l1.5-2.2V9.5a4.5 4.5 0 0 1 9 0v3.8L18 15.5Z"
            fill="#1A1B1D"
            stroke="#D4AF37"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M10 18.2a2 2 0 0 0 4 0" stroke="#C9182B" strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}
      {name === "nav-admin" && (
        <>
          <path
            d="M12 3 4.5 6.2v5.3c0 4.6 3.2 8.7 7.5 9.8 4.3-1.1 7.5-5.2 7.5-9.8V6.2L12 3Z"
            fill="#7A0C18"
            stroke="#D4AF37"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="m9.5 12 1.8 1.8 3.4-3.6" stroke="#E5C76B" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {name === "nav-profile" && (
        <>
          <circle cx="12" cy="8.5" r="3.5" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="1.6" />
          <path d="M5 19.5c.8-3.2 3.5-5 7-5s6.2 1.8 7 5" stroke="#D4AF37" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {name === "admin-db" && (
        <>
          <ellipse cx="12" cy="6.5" rx="7" ry="2.8" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="1.6" />
          <path d="M5 6.5v11c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-11" stroke="#D4AF37" strokeWidth="1.6" />
          <path d="M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8" stroke="#7A0C18" strokeWidth="1.6" />
        </>
      )}
      {name === "admin-users" && (
        <>
          <circle cx="9.5" cy="8.5" r="3" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="1.5" />
          <path d="M3.5 18.5c.7-2.6 2.9-4 6-4s5.3 1.4 6 4" stroke="#D4AF37" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="16.5" cy="9.5" r="2.2" stroke="#C9182B" strokeWidth="1.4" />
          <path d="M16.5 14c2.1.3 3.6 1.6 4 3.8" stroke="#C9182B" strokeWidth="1.4" strokeLinecap="round" />
        </>
      )}
      {name === "admin-logs" && (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2.5" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="1.5" />
          <path d="M7.5 14.5 10.2 10.5l2.8 3 3.5-4.5" stroke="#C9182B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
}
