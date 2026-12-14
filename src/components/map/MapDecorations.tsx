"use client";

import React from "react";

export function CartoonMountain({ className = "w-14 h-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 72" className={className} fill="none" aria-hidden="true">
      {/* Back peak */}
      <path
        d="M42 64 L66 20 L92 64 Z"
        fill="#A5DFC4"
        stroke="#4A3B52"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M59 33 L66 20 L73 33 C70 35 67 32 64 35 C62 35 60 34 59 33 Z"
        fill="#FFFFFF"
      />
      {/* Main cute peak */}
      <path
        d="M6 64 L36 12 L68 64 Z"
        fill="#7CC6AE"
        stroke="#4A3B52"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Snow cap */}
      <path
        d="M24 32 L36 12 L48 32 C44 35 40 31 36 34 C32 31 28 35 24 32 Z"
        fill="#FFFDF9"
        stroke="#4A3B52"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Cute face */}
      <circle cx="31" cy="46" r="2.2" fill="#4A3B52" />
      <circle cx="42" cy="46" r="2.2" fill="#4A3B52" />
      <ellipse cx="26.5" cy="49.5" rx="3" ry="1.8" fill="#FFB5CC" />
      <ellipse cx="46.5" cy="49.5" rx="3" ry="1.8" fill="#FFB5CC" />
      <path d="M34 49.5 Q36.5 52.5 39 49.5" stroke="#4A3B52" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function CartoonBird({
  className = "w-9 h-7",
  color = "#FFD166",
}: {
  className?: string;
  color?: string;
}) {
  return (
    <svg viewBox="0 0 64 48" className={className} fill="none" aria-hidden="true">
      {/* Body */}
      <ellipse cx="32" cy="27" rx="16" ry="12" fill={color} stroke="#4A3B52" strokeWidth="2.8" />
      {/* Wing */}
      <path
        d="M25 25 C19 16 12 18 16 27 C19 31 25 30 27 28 Z"
        fill="#FFF9F0"
        stroke="#4A3B52"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Tail */}
      <path
        d="M16 26 L6 21 L9 29 Z"
        fill="#FF8FAB"
        stroke="#4A3B52"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Beak */}
      <path d="M47 25 L56 27 L47 30 Z" fill="#FB923C" stroke="#4A3B52" strokeWidth="2" strokeLinejoin="round" />
      {/* Eye & cheek */}
      <circle cx="40" cy="24" r="2.3" fill="#4A3B52" />
      <circle cx="40.8" cy="23.2" r="0.8" fill="#FFFFFF" />
      <ellipse cx="37" cy="28.5" rx="2.6" ry="1.6" fill="#FF8FAB" />
    </svg>
  );
}

export function CartoonSun({ className = "w-11 h-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
      {/* Sun rays */}
      <g stroke="#F59E0B" strokeWidth="3" strokeLinecap="round">
        <line x1="32" y1="5" x2="32" y2="11" />
        <line x1="32" y1="53" x2="32" y2="59" />
        <line x1="5" y1="32" x2="11" y2="32" />
        <line x1="53" y1="32" x2="59" y2="32" />
        <line x1="13" y1="13" x2="17" y2="17" />
        <line x1="47" y1="47" x2="51" y2="51" />
        <line x1="51" y1="13" x2="47" y2="17" />
        <line x1="17" y1="47" x2="13" y2="51" />
      </g>
      <circle cx="32" cy="32" r="16" fill="#FFE082" stroke="#4A3B52" strokeWidth="2.8" />
      <circle cx="27" cy="30" r="2" fill="#4A3B52" />
      <circle cx="37" cy="30" r="2" fill="#4A3B52" />
      <ellipse cx="23.5" cy="34" rx="2.5" ry="1.5" fill="#FF8FAB" />
      <ellipse cx="40.5" cy="34" rx="2.5" ry="1.5" fill="#FF8FAB" />
      <path d="M29 35 Q32 38 35 35" stroke="#4A3B52" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function CartoonBalloon({ className = "w-10 h-13" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 82" className={className} fill="none" aria-hidden="true">
      <line x1="25" y1="53" x2="27" y2="62" stroke="#7A4B2C" strokeWidth="2" />
      <line x1="39" y1="53" x2="37" y2="62" stroke="#7A4B2C" strokeWidth="2" />
      <rect x="25" y="62" width="14" height="10" rx="3" fill="#D4A373" stroke="#7A4B2C" strokeWidth="2.2" />
      <path
        d="M32 6 C17 6 10 18 12 31 C14 43 22 50 25 53 L39 53 C42 50 50 43 52 31 C54 18 47 6 32 6 Z"
        fill="#FF9EBB"
        stroke="#4A3B52"
        strokeWidth="2.8"
      />
      <path
        d="M32 6 C25 14 25 40 28 53 L36 53 C39 40 39 14 32 6 Z"
        fill="#FFF3B0"
        stroke="#4A3B52"
        strokeWidth="2.2"
      />
    </svg>
  );
}

export function CartoonSailboat({ className = "w-12 h-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 64" className={className} fill="none" aria-hidden="true">
      <line x1="36" y1="10" x2="36" y2="42" stroke="#7A4B2C" strokeWidth="3" strokeLinecap="round" />
      <path d="M36 12 L56 36 L36 36 Z" fill="#FF8FAB" stroke="#4A3B52" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M34 17 L18 36 L34 36 Z" fill="#FFF3B0" stroke="#4A3B52" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M12 41 L60 41 L51 52 L21 52 Z" fill="#7CC6FE" stroke="#4A3B52" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M10 56 Q21 52 32 56 T54 56 T64 55" stroke="#7CC6FE" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function CartoonTree({ className = "w-8 h-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 64" className={className} fill="none" aria-hidden="true">
      <rect x="20" y="42" width="8" height="16" rx="3" fill="#B67B52" stroke="#4A3B52" strokeWidth="2.2" />
      <circle cx="24" cy="27" r="15" fill="#9AE6B4" stroke="#4A3B52" strokeWidth="2.6" />
      <circle cx="17" cy="22" r="3" fill="#C6F6D5" />
    </svg>
  );
}

export function CartoonIceCream({ className = "w-8 h-10" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 80" className={className} fill="none" aria-hidden="true">
      {/* Waffle cone */}
      <path
        d="M19 41 L45 41 L32 74 Z"
        fill="#F4C78D"
        stroke="#7A4B2C"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path d="M24 49 L39 49 M27 57 L36 57" stroke="#D99B58" strokeWidth="2" strokeLinecap="round" />
      {/* Bottom scoop (mint) */}
      <circle cx="32" cy="34" r="14" fill="#B5F2CC" stroke="#4A3B52" strokeWidth="2.6" />
      {/* Top scoop (strawberry) */}
      <circle cx="32" cy="21" r="12" fill="#FFB5CC" stroke="#4A3B52" strokeWidth="2.6" />
      {/* Sprinkles & cherry */}
      <circle cx="32" cy="8" r="4" fill="#FF477E" stroke="#4A3B52" strokeWidth="2" />
      <line x1="25" y1="19" x2="28" y2="21" stroke="#FFF3B0" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="36" y1="16" x2="39" y2="18" stroke="#7CC6FE" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="28" cy="33" r="1.7" fill="#4A3B52" />
      <circle cx="36" cy="33" r="1.7" fill="#4A3B52" />
      <path d="M30 36 Q32 38 34 36" stroke="#4A3B52" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function CartoonDonut({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#F4C78D" stroke="#7A4B2C" strokeWidth="3" />
      {/* Pink frosting */}
      <path
        d="M10 31 C10 18 20 8 32 8 C44 8 54 18 54 31 C54 36 49 38 46 35 C43 32 40 38 36 37 C32 36 28 38 25 35 C21 32 17 37 13 35 C11 34 10 33 10 31 Z"
        fill="#FF9EBB"
        stroke="#4A3B52"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Donut hole */}
      <circle cx="32" cy="32" r="7.5" fill="#FFFDF9" stroke="#7A4B2C" strokeWidth="2.6" />
      {/* Sprinkles */}
      <line x1="20" y1="18" x2="24" y2="20" stroke="#FFF3B0" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="39" y1="15" x2="43" y2="18" stroke="#7CC6FE" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="44" y1="26" x2="48" y2="25" stroke="#B5F2CC" strokeWidth="2.5" strokeLinecap="round" />
      <line x1="16" y1="26" x2="19" y2="29" stroke="#EDE2FF" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function CartoonLollipop({ className = "w-7 h-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 76" className={className} fill="none" aria-hidden="true">
      <line x1="28" y1="44" x2="28" y2="70" stroke="#4A3B52" strokeWidth="4" strokeLinecap="round" />
      <circle cx="28" cy="26" r="19" fill="#FFF3B0" stroke="#4A3B52" strokeWidth="2.8" />
      <path
        d="M28 26 C28 20 35 20 35 26 C35 34 21 35 20 26 C19 16 32 12 39 19 C45 26 41 38 31 41"
        stroke="#FF5D8F"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CartoonToffee({ className = "w-9 h-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 48" className={className} fill="none" aria-hidden="true">
      {/* Left & right wrapper tails */}
      <path
        d="M18 24 L6 14 L10 24 L6 34 Z"
        fill="#FFD166"
        stroke="#4A3B52"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M54 24 L66 14 L62 24 L66 34 Z"
        fill="#FFD166"
        stroke="#4A3B52"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Candy center */}
      <rect x="17" y="13" width="38" height="22" rx="11" fill="#D8BFFF" stroke="#4A3B52" strokeWidth="2.8" />
      <path d="M27 14 L23 34 M37 14 L33 34 M47 14 L43 34" stroke="#FF8FAB" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

export function CartoonCompass({ className = "w-11 h-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
      <circle cx="32" cy="34" r="22" fill="#FFFDF9" stroke="#C88A56" strokeWidth="3.2" />
      <circle cx="32" cy="34" r="17" fill="#FFF6EA" stroke="#DFB995" strokeWidth="1.5" strokeDasharray="3 2" />
      <circle cx="32" cy="9" r="4" fill="#FFD166" stroke="#C88A56" strokeWidth="2" />
      {/* North pointer (pink) & South pointer (sky) */}
      <path d="M32 19 L37 34 L32 31 L27 34 Z" fill="#FF5D8F" stroke="#4A3B52" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M32 49 L37 34 L32 37 L27 34 Z" fill="#7CC6FE" stroke="#4A3B52" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="32" cy="34" r="3.2" fill="#FFD166" stroke="#4A3B52" strokeWidth="1.6" />
      <text x="32" y="17.5" textAnchor="middle" fontSize="6.5" fontWeight="900" fill="#9D2B54">N</text>
    </svg>
  );
}

/** Lightweight vector landmarks rendered directly onto SVG map tiles */
export function SvgMiniLandDecor({
  kind,
  x,
  y,
}: {
  kind: 0 | 1 | 2 | 3 | 4;
  x: number;
  y: number;
}) {
  if (kind === 0) {
    // Mini pastel mountain
    return (
      <g transform={`translate(${x}, ${y})`} pointerEvents="none" opacity={0.85}>
        <path d="M-7 4 L0 -6 L7 4 Z" fill="#9AE6B4" stroke="#4A3B52" strokeWidth="1.1" strokeLinejoin="round" />
        <path d="M-2.5 -2 L0 -6 L2.5 -2 L0 -0.8 Z" fill="#FFFFFF" />
      </g>
    );
  }
  if (kind === 1) {
    // Mini tree
    return (
      <g transform={`translate(${x}, ${y})`} pointerEvents="none" opacity={0.85}>
        <rect x="-1.2" y="1" width="2.4" height="4" rx="0.8" fill="#B67B52" />
        <circle cx="0" cy="-1.8" r="4.3" fill="#A7F3D0" stroke="#4A3B52" strokeWidth="1" />
      </g>
    );
  }
  if (kind === 2) {
    // Mini sakura / pastel blossom
    return (
      <g transform={`translate(${x}, ${y})`} pointerEvents="none" opacity={0.9}>
        <circle cx="0" cy="-3" r="2.2" fill="#FFB5CC" />
        <circle cx="3" cy="-0.5" r="2.2" fill="#FFB5CC" />
        <circle cx="1.8" cy="2.8" r="2.2" fill="#FFB5CC" />
        <circle cx="-1.8" cy="2.8" r="2.2" fill="#FFB5CC" />
        <circle cx="-3" cy="-0.5" r="2.2" fill="#FFB5CC" />
        <circle cx="0" cy="0" r="1.6" fill="#FFE699" />
      </g>
    );
  }
  if (kind === 3) {
    // Mini sparkle star
    return (
      <g transform={`translate(${x}, ${y})`} pointerEvents="none" opacity={0.88}>
        <path
          d="M0 -5 L1.4 -1.4 L5 0 L1.4 1.4 L0 5 L-1.4 1.4 L-5 0 L-1.4 -1.4 Z"
          fill="#FFE699"
          stroke="#D97706"
          strokeWidth="0.7"
        />
      </g>
    );
  }
  // Mini cloud puff
  return (
    <g transform={`translate(${x}, ${y})`} pointerEvents="none" opacity={0.8}>
      <path
        d="M-5 2.5 H5 C6.8 2.5 7.5 0.5 6.2 -0.6 C5.8 -2.8 3.2 -3.6 1.5 -2.2 C0.2 -3.8 -2.6 -3.5 -3.6 -1.4 C-5.5 -1.4 -6.6 0.8 -5 2.5 Z"
        fill="#FFFFFF"
        stroke="#7CC6FE"
        strokeWidth="0.8"
      />
    </g>
  );
}
