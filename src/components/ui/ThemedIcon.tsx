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
      stroke="#D4D4D8"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === "tab-plan" && (
        <>
          <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
          <path d="M3.5 9.5h17M8 2.5v3M16 2.5v3" />
          <path d="M7.5 13.5h5M7.5 17h8" stroke="#D4AF37" />
        </>
      )}
      {name === "pin-pending" && (
        <>
          <path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 1 1 13 0C18.5 14.8 12 21 12 21Z" />
          <circle cx="12" cy="9.8" r="2.2" stroke="#C9182B" fill="#C9182B" />
        </>
      )}
      {name === "tab-photos" && (
        <>
          <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
          <circle cx="8.5" cy="10" r="1.5" stroke="#D4AF37" />
          <path d="m4.5 17 4.8-4.8 3.2 3.2 2.5-2.5 4.5 4.1" />
        </>
      )}
      {name === "tab-budget" && (
        <>
          <rect x="3" y="6.5" width="18" height="11" rx="2" />
          <circle cx="12" cy="12" r="2.4" stroke="#D4AF37" />
          <path d="M6.5 10v4M17.5 10v4" />
        </>
      )}
      {name === "tab-packing" && (
        <>
          <rect x="5" y="7" width="14" height="13" rx="2" />
          <path d="M9 7V5a3 3 0 0 1 6 0v2M5 12h14" />
        </>
      )}
      {name === "tab-info" && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5" />
          <circle cx="12" cy="7.8" r="0.8" fill="#D4AF37" stroke="#D4AF37" />
        </>
      )}
      {name === "day-sun" && (
        <>
          <circle cx="12" cy="12" r="4" stroke="#D4AF37" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </>
      )}
      {name === "nav-trip" && (
        <>
          <path d="M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5-5.5 2.5V6.5Z" />
          <path d="M9 4v13.5M15 6.5V20" stroke="#A1A1AA" />
        </>
      )}
      {name === "nav-create" && (
        <path d="M12 5v14M5 12h14" stroke="#F4F4F5" strokeWidth="2" />
      )}
      {name === "nav-bell" && (
        <>
          <path d="M18 15.5H6l1.5-2.2V9.5a4.5 4.5 0 0 1 9 0v3.8L18 15.5Z" />
          <path d="M10 18.2a2 2 0 0 0 4 0" stroke="#C9182B" />
        </>
      )}
      {name === "nav-admin" && (
        <>
          <path d="M12 3 4.5 6.2v5.3c0 4.6 3.2 8.7 7.5 9.8 4.3-1.1 7.5-5.2 7.5-9.8V6.2L12 3Z" />
          <path d="m9.5 12 1.8 1.8 3.4-3.6" stroke="#D4AF37" />
        </>
      )}
      {name === "nav-profile" && (
        <>
          <circle cx="12" cy="8.5" r="3.5" />
          <path d="M5 19.5c.8-3.2 3.5-5 7-5s6.2 1.8 7 5" />
        </>
      )}
      {name === "admin-db" && (
        <>
          <ellipse cx="12" cy="6.5" rx="7" ry="2.6" />
          <path d="M5 6.5v11c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6v-11M5 12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6" />
        </>
      )}
      {name === "admin-users" && (
        <>
          <circle cx="9.5" cy="8.5" r="3" />
          <path d="M3.5 18.5c.7-2.6 2.9-4 6-4s5.3 1.4 6 4" />
          <circle cx="16.8" cy="9.5" r="2.2" stroke="#A1A1AA" />
          <path d="M16.8 14.2c1.9.3 3.3 1.5 3.7 3.5" stroke="#A1A1AA" />
        </>
      )}
      {name === "admin-logs" && (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2.5" />
          <path d="M7.5 14.5 10.2 10.5l2.8 3 3.5-4.5" stroke="#C9182B" />
        </>
      )}
    </svg>
  );
}
