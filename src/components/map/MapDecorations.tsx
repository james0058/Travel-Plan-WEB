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
