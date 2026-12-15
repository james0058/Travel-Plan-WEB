"use client";

import React from "react";
import { useTheme } from "@/lib/theme/theme-provider";

export function CloudMascot({ className = "w-14 h-10" }: { className?: string }) {
  const { isDark } = useTheme();
  if (isDark) {
    return (
      <svg viewBox="0 0 120 80" className={className} fill="none" aria-hidden="true">
        <path
          d="M24 58h72c10 0 18-7.5 18-17s-7.5-16.5-17-17.5C93.5 12 83 5 70 5c-12 0-22 8-24.5 19C31 24 20 33 20 44c0 8 3 14 4 14Z"
          fill="#1A1B1D"
          stroke="#D4AF37"
          strokeWidth="2.5"
        />
        <path d="M36 46h48" stroke="#7A0C18" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 80" className={`${className} animate-float-cloud`} fill="none">
      <path
        d="M28 64h64c12.15 0 22-9.4 22-21 0-10.6-8.2-19.38-18.88-20.77C91.9 10.75 81.2 2 68.5 2c-13.2 0-24.2 9.48-26.6 22.02C39.9 23.36 37.75 23 35.5 23 23.07 23 13 33.07 13 45.5 13 55.72 19.72 64 28 64z"
        fill="#FFFFFF"
        stroke="#7CC6FE"
        strokeWidth="4"
      />
      {/* Rosy cheeks */}
      <ellipse cx="43" cy="45" rx="5.5" ry="3.5" fill="#FFB5CC" />
      <ellipse cx="83" cy="45" rx="5.5" ry="3.5" fill="#FFB5CC" />
      {/* Cute eyes */}
      <circle cx="52" cy="39" r="3.5" fill="#4A3B52" />
      <circle cx="74" cy="39" r="3.5" fill="#4A3B52" />
      <circle cx="53.2" cy="37.8" r="1.2" fill="#FFFFFF" />
      <circle cx="75.2" cy="37.8" r="1.2" fill="#FFFFFF" />
      {/* Smile */}
      <path d="M58 44c2.5 3.5 7.5 3.5 10 0" stroke="#4A3B52" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function PlaneMascot({ className = "w-12 h-12" }: { className?: string }) {
  const { isDark } = useTheme();
  if (isDark) {
    return (
      <svg viewBox="0 0 96 96" className={`${className} animate-fly-plane`} fill="none">
        <path d="M8 54 L26 50" stroke="#D4AF37" strokeWidth="2.2" strokeLinecap="round" opacity="0.65" />
        <path d="M12 60 L22 57" stroke="#7A0C18" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
        <path d="M40 36 L26 14 L38 14 L58 32 Z" fill="#222326" stroke="#D4AF37" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M22 44 L14 24 L23 24 L35 38 Z" fill="#7A0C18" stroke="#D4AF37" strokeWidth="2.5" strokeLinejoin="round" />
        <path
          d="M18 48 L36 33 L74 37 L90 48 L74 59 L36 62 Z"
          fill="#1A1B1D"
          stroke="#D4AF37"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path d="M62 39 L78 44 L78 52 L62 57 Z" fill="#0F1C2E" stroke="#E5C76B" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M42 54 L28 82 L40 82 L62 56 Z" fill="#7A0C18" stroke="#D4AF37" strokeWidth="2.5" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 96 96" className={`${className} animate-fly-plane`} fill="none">
      {/* Trail bubbles */}
      <circle cx="11" cy="56" r="3.5" fill="#7CC6FE" />
      <circle cx="5" cy="64" r="2.2" fill="#B185DB" />
      {/* Top wing */}
      <path
        d="M39 36 L26 12 C23 7 30 4 35 9 L58 31 Z"
        fill="#9AD9FF"
        stroke="#4A3B52"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Tail fin */}
      <path
        d="M21 44 L12 24 C10 19 16 16 20 20 L34 37 Z"
        fill="#FF8FAB"
        stroke="#4A3B52"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {/* Plump cartoon fuselage */}
      <path
        d="M17 48 C17 37 32 31 59 31 C79 31 91 40 91 48 C91 58 78 65 57 65 C33 65 17 58 17 48 Z"
        fill="#FFF5FA"
        stroke="#4A3B52"
        strokeWidth="3.8"
        strokeLinejoin="round"
      />
      {/* Pastel yellow nose */}
      <path
        d="M78 35 C86 38 91 43 91 48 C91 53 86 58 78 62 C80 53 80 43 78 35 Z"
        fill="#FFD166"
        stroke="#4A3B52"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Cockpit window */}
      <path
        d="M62 36 C72 36 77 40 78 45 L61 45 C59 45 58 43 58 41 C58 38 60 36 62 36 Z"
        fill="#8CD3FF"
        stroke="#4A3B52"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Side windows */}
      <circle cx="40" cy="43" r="3.8" fill="#9AD9FF" stroke="#4A3B52" strokeWidth="2.4" />
      <circle cx="51" cy="43" r="3.8" fill="#9AD9FF" stroke="#4A3B52" strokeWidth="2.4" />
      {/* Cheek & happy smile */}
      <ellipse cx="67" cy="53" rx="4.2" ry="2.7" fill="#FFA8C5" />
      <path d="M71 51 C73 53.5 76.5 53.5 78.5 51" stroke="#4A3B52" strokeWidth="2.6" strokeLinecap="round" />
      {/* Bottom foreground wing */}
      <path
        d="M41 53 L26 83 C23 88 31 91 37 86 L62 56 Z"
        fill="#FF9EBB"
        stroke="#4A3B52"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path d="M36 75 L49 61" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" opacity="0.8" />
    </svg>
  );
}

export function TravelBearMascot({ className = "w-20 h-20" }: { className?: string }) {
  const { isDark } = useTheme();
  if (isDark) {
    return (
      <svg viewBox="0 0 120 120" className={className} fill="none">
        <polygon points="60,10 104,34 104,86 60,110 16,86 16,34" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="3" />
        <circle cx="38" cy="40" r="10" fill="#222326" stroke="#D4AF37" strokeWidth="2.5" />
        <circle cx="82" cy="40" r="10" fill="#222326" stroke="#D4AF37" strokeWidth="2.5" />
        <ellipse cx="60" cy="62" rx="28" ry="25" fill="#222326" stroke="#D4AF37" strokeWidth="2.8" />
        <polygon points="50,55 44,58 50,60" fill="#D4AF37" />
        <polygon points="70,55 76,58 70,60" fill="#D4AF37" />
        <polygon points="60,64 54,71 66,71" fill="#7A0C18" stroke="#D4AF37" strokeWidth="1.5" />
        <path d="M51 77h18" stroke="#E5C76B" strokeWidth="2.2" strokeLinecap="round" />
        <polygon points="48,26 60,16 72,26" fill="#7A0C18" stroke="#D4AF37" strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 120" className={`${className} animate-bounce-soft`} fill="none">
      {/* Ears */}
      <circle cx="32" cy="32" r="15" fill="#FFE6B8" stroke="#D9A773" strokeWidth="3.5" />
      <circle cx="88" cy="32" r="15" fill="#FFE6B8" stroke="#D9A773" strokeWidth="3.5" />
      <circle cx="32" cy="32" r="7.5" fill="#FFB5CC" />
      <circle cx="88" cy="32" r="7.5" fill="#FFB5CC" />
      {/* Head */}
      <ellipse cx="60" cy="60" rx="38" ry="34" fill="#FFF1D6" stroke="#D9A773" strokeWidth="3.5" />
      {/* Beret / Travel Hat */}
      <path d="M36 30c10-14 38-14 48 0H36z" fill="#7CC6FE" stroke="#4A90E2" strokeWidth="3" />
      <circle cx="60" cy="18" r="4" fill="#FFD166" />
      {/* Muzzle */}
      <ellipse cx="60" cy="68" rx="14" ry="10" fill="#FFFFFF" />
      <ellipse cx="60" cy="64" rx="5" ry="3.5" fill="#6D4C41" />
      <path d="M55 71c2.5 2.5 7.5 2.5 10 0" stroke="#6D4C41" strokeWidth="2.5" strokeLinecap="round" />
      {/* Eyes & Cheeks */}
      <circle cx="44" cy="57" r="4" fill="#4A3B52" />
      <circle cx="76" cy="57" r="4" fill="#4A3B52" />
      <circle cx="45.2" cy="55.5" r="1.4" fill="#FFFFFF" />
      <circle cx="77.2" cy="55.5" r="1.4" fill="#FFFFFF" />
      <ellipse cx="36" cy="66" rx="6" ry="3.5" fill="#FFB5CC" opacity="0.85" />
      <ellipse cx="84" cy="66" rx="6" ry="3.5" fill="#FFB5CC" opacity="0.85" />
      {/* Cute Camera */}
      <rect x="44" y="88" width="32" height="22" rx="7" fill="#FF8FAB" stroke="#9D2B54" strokeWidth="2.5" />
      <circle cx="60" cy="99" r="6" fill="#D6EEFF" stroke="#4A3B52" strokeWidth="2.5" />
      <circle cx="70" cy="93" r="2" fill="#FFF3B0" />
    </svg>
  );
}

export function SparkleDecor({ className = "w-6 h-6" }: { className?: string }) {
  const { isDark } = useTheme();
  return (
    <svg viewBox="0 0 32 32" className={`${className} animate-sparkle`} fill="none">
      <path
        d="M16 2 L19.5 12.5 L30 16 L19.5 19.5 L16 30 L12.5 19.5 L2 16 L12.5 12.5 Z"
        fill={isDark ? "#D4AF37" : "#FFD166"}
        stroke={isDark ? "#7A0C18" : "#F59E0B"}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrownBearIcon({ className = "w-5 h-5" }: { className?: string }) {
  const { isDark } = useTheme();
  if (isDark) {
    return (
      <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
        <circle cx="17" cy="19" r="8" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="2.8" />
        <circle cx="47" cy="19" r="8" fill="#1A1B1D" stroke="#D4AF37" strokeWidth="2.8" />
        <ellipse cx="32" cy="36" rx="21" ry="19" fill="#222326" stroke="#D4AF37" strokeWidth="2.8" />
        <polygon points="32,35 28,40 36,40" fill="#7A0C18" stroke="#D4AF37" strokeWidth="1.2" />
        <circle cx="23" cy="32" r="2.2" fill="#E5C76B" />
        <circle cx="41" cy="32" r="2.2" fill="#E5C76B" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
      {/* Ears */}
      <circle cx="16" cy="18" r="9" fill="#B67B52" stroke="#7A4B2C" strokeWidth="3.5" />
      <circle cx="48" cy="18" r="9" fill="#B67B52" stroke="#7A4B2C" strokeWidth="3.5" />
      <circle cx="16" cy="18" r="4" fill="#F5D6B8" />
      <circle cx="48" cy="18" r="4" fill="#F5D6B8" />
      {/* Head */}
      <ellipse cx="32" cy="36" rx="22" ry="20" fill="#B67B52" stroke="#7A4B2C" strokeWidth="3.5" />
      {/* Muzzle */}
      <ellipse cx="32" cy="41" rx="9" ry="6.5" fill="#F5D6B8" />
      <ellipse cx="32" cy="38.5" rx="3.2" ry="2.2" fill="#4E2E18" />
      <path d="M29 43.2c1.5 1.8 4.5 1.8 6 0" stroke="#4E2E18" strokeWidth="2.2" strokeLinecap="round" />
      {/* Eyes & Rosy Cheeks */}
      <circle cx="23" cy="33" r="2.6" fill="#3B2314" />
      <circle cx="41" cy="33" r="2.6" fill="#3B2314" />
      <circle cx="23.8" cy="32.2" r="0.9" fill="#FFFFFF" />
      <circle cx="41.8" cy="32.2" r="0.9" fill="#FFFFFF" />
      <ellipse cx="18" cy="39" rx="3.5" ry="2" fill="#FF9EBB" opacity="0.85" />
      <ellipse cx="46" cy="39" rx="3.5" ry="2" fill="#FF9EBB" opacity="0.85" />
    </svg>
  );
}
