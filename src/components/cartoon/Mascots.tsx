"use client";

import React from "react";
import { useTheme } from "@/lib/theme/theme-provider";

export function CloudMascot({ className = "w-14 h-10" }: { className?: string }) {
  const { isDark } = useTheme();
  if (isDark) {
    return (
      <svg viewBox="0 0 120 80" className={className} fill="none" aria-hidden="true">
        <path d="M24 44h72M36 54h48" stroke="#D4D4D8" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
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
      <svg viewBox="0 0 96 96" className={`${className} animate-fly-plane`} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="jet-body" x1="16" y1="34" x2="88" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="55%" stopColor="#CBD5E1" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id="jet-wing" x1="36" y1="20" x2="54" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E2E8F0" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
          <linearGradient id="jet-tail" x1="12" y1="18" x2="32" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="100%" stopColor="#1E293B" />
          </linearGradient>
          <linearGradient id="jet-cockpit" x1="68" y1="40" x2="82" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="100%" stopColor="#0F172A" />
          </linearGradient>
        </defs>
        {/* Far swept wing */}
        <path d="M44 43 L28 16 L36 15 L58 41 Z" fill="url(#jet-wing)" stroke="#334155" strokeWidth="1" strokeLinejoin="round" />
        {/* Swept T-tail stabilizer fin */}
        <path d="M18 44 L11 21 L22 20 L33 41 Z" fill="url(#jet-tail)" stroke="#64748B" strokeWidth="1" strokeLinejoin="round" />
        <path d="M9 21 L25 19 L27 22 L11 23 Z" fill="#CBD5E1" />
        {/* Rear turbofan engine nacelle */}
        <rect x="24" y="39" width="15" height="6" rx="3" fill="#475569" stroke="#1E293B" strokeWidth="1" />
        <ellipse cx="39" cy="42" rx="1.6" ry="3" fill="#0F172A" />
        {/* Executive Private Jet fuselage */}
        <path
          d="M14 48 C18 43 32 39 58 39 C74 39 87 43 90 48 C87 53 74 56 56 56 C32 56 18 53 14 48 Z"
          fill="url(#jet-body)"
          stroke="#334155"
          strokeWidth="1.1"
        />
        {/* Brushed silver livery stripe */}
        <path d="M20 49.5 C36 48.5 64 48.5 85 49.5" stroke="#94A3B8" strokeWidth="1.2" strokeLinecap="round" />
        {/* Reflective cockpit windshield */}
        <path d="M68 41.5 C76 42 81 44.2 83 46.5 L68 46.5 Z" fill="url(#jet-cockpit)" />
        <path d="M70 42.5 L76 43.2" stroke="#E2E8F0" strokeWidth="0.9" strokeLinecap="round" opacity="0.7" />
        {/* Subtle cabin window dots */}
        <g fill="#1E293B" opacity="0.75">
          <circle cx="42" cy="45.5" r="1.1" />
          <circle cx="47" cy="45.5" r="1.1" />
          <circle cx="52" cy="45.5" r="1.1" />
          <circle cx="57" cy="45.5" r="1.1" />
          <circle cx="62" cy="45.5" r="1.1" />
        </g>
        {/* Near swept wing + winglet */}
        <path d="M43 51 L26 81 L35 82 L61 52 Z" fill="url(#jet-wing)" stroke="#334155" strokeWidth="1" strokeLinejoin="round" />
        <path d="M26 81 L22 76 L27 76 L31 81 Z" fill="#64748B" />
        {/* Aerodynamic wind / slipstream streaks */}
        <line x1="6" y1="31" x2="24" y2="27" stroke="#CBD5E1" strokeWidth="1.3" strokeLinecap="round" className="animate-jet-wind-1" />
        <line x1="2" y1="49" x2="18" y2="49" stroke="#E2E8F0" strokeWidth="1.5" strokeLinecap="round" className="animate-jet-wind-2" />
        <line x1="8" y1="67" x2="25" y2="63" stroke="#94A3B8" strokeWidth="1.2" strokeLinecap="round" className="animate-jet-wind-3" />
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
      <svg viewBox="0 0 120 120" className={className} fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="comp-bezel" x1="16" y1="16" x2="104" y2="104" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F4F4F5" />
            <stop offset="50%" stopColor="#71717A" />
            <stop offset="100%" stopColor="#27272A" />
          </linearGradient>
        </defs>
        {/* Beveled outer metallic ring */}
        <circle cx="60" cy="60" r="46" fill="url(#comp-bezel)" />
        <circle cx="60" cy="60" r="40" fill="#0E1013" stroke="#3F3F46" strokeWidth="1.5" />
        {/* Degree tick marks */}
        <g stroke="#71717A" strokeWidth="1.5" strokeLinecap="round">
          <line x1="60" y1="24" x2="60" y2="29" stroke="#E5E7EB" strokeWidth="2" />
          <line x1="60" y1="91" x2="60" y2="96" />
          <line x1="24" y1="60" x2="29" y2="60" />
          <line x1="91" y1="60" x2="96" y2="60" />
        </g>
        {/* Split-shaded 3D Silver North pointer */}
        <polygon points="60,26 60,60 51,60" fill="#F1F5F9" />
        <polygon points="60,26 69,60 60,60" fill="#94A3B8" />
        {/* Split-shaded Dark Slate South pointer */}
        <polygon points="60,94 60,60 51,60" fill="#475569" />
        <polygon points="60,94 69,60 60,60" fill="#1E293B" />
        {/* Center pivot pin */}
        <circle cx="60" cy="60" r="5" fill="#1E2025" stroke="#E5E7EB" strokeWidth="1.5" />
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
  if (isDark) {
    return (
      <svg viewBox="0 0 32 32" className={`${className} opacity-70`} fill="none" aria-hidden="true">
        <path d="M16 4 L18.5 13.5 L28 16 L18.5 18.5 L16 28 L13.5 18.5 L4 16 L13.5 13.5 Z" fill="#D1D5DB" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" className={`${className} animate-sparkle`} fill="none">
      <path
        d="M16 2 L19.5 12.5 L30 16 L19.5 19.5 L16 30 L12.5 19.5 L2 16 L12.5 12.5 Z"
        fill="#FFD166"
        stroke="#F59E0B"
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
        <circle cx="32" cy="32" r="24" fill="#181A1E" stroke="#71717A" strokeWidth="2.2" />
        <polygon points="32,12 32,32 26,32" fill="#F1F5F9" />
        <polygon points="32,12 38,32 32,32" fill="#94A3B8" />
        <polygon points="32,52 32,32 26,32" fill="#475569" />
        <polygon points="32,52 38,32 32,32" fill="#1E293B" />
        <circle cx="32" cy="32" r="2.8" fill="#1E2025" stroke="#E5E7EB" strokeWidth="1" />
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
