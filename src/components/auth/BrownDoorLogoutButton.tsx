"use client";

import React, { useRef, useState } from "react";
import { playDoorOpenSound } from "@/lib/utils/map-sound";
import { triggerFloralPortalNavigation } from "@/components/auth/FloralPortalTransition";

interface BrownDoorLogoutButtonProps {
  onSignOut: () => void | Promise<void>;
  className?: string;
}

export default function BrownDoorLogoutButton({
  onSignOut,
  className = "",
}: BrownDoorLogoutButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const touchTimerRef = useRef<number | null>(null);

  const openDoorWithSound = () => {
    if (touchTimerRef.current) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    if (!isOpen) {
      setIsOpen(true);
      playDoorOpenSound();
    }
  };

  const closeDoor = () => {
    if (isLeaving) return;
    setIsOpen(false);
  };

  const handleClick = () => {
    if (isLeaving) return;
    setIsLeaving(true);
    openDoorWithSound();
    triggerFloralPortalNavigation({
      mode: "exit",
      onNavigate: async () => {
        await onSignOut();
      },
    });
  };

  return (
    <button
      type="button"
      data-ui-sound="door"
      onClick={handleClick}
      onMouseEnter={openDoorWithSound}
      onMouseLeave={closeDoor}
      onFocus={openDoorWithSound}
      onBlur={closeDoor}
      onTouchStart={() => {
        openDoorWithSound();
        touchTimerRef.current = window.setTimeout(() => {
          setIsOpen(false);
        }, 1200);
      }}
      title="ออกจากระบบ"
      aria-label="ออกจากระบบ"
      className={`group inline-flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-2xl bg-[#FFF6EC] hover:bg-[#FDECD8] border-2 border-[#C89B6E] shadow-[0_3px_0_#A47148] active:translate-y-[1px] transition-all cursor-pointer select-none ${className}`}
    >
      {/* Brown Wooden Door */}
      <span
        className="relative w-7 h-8 rounded-t-[6px] rounded-b-[2px] border-2 border-[#5C3A21] bg-gradient-to-b from-[#FFF3B0] via-[#FFD6E8] to-[#FFE8B8] overflow-visible flex items-center justify-center shrink-0"
        style={{ perspective: "140px" }}
      >
        {/* Inner glowing portal sparkle revealed when door opens */}
        <span
          className={`text-[10px] leading-none transition-all duration-300 ${
            isOpen ? "opacity-100 scale-110" : "opacity-30 scale-75"
          }`}
        >
          🌸
        </span>

        {/* Hinged brown wooden door leaf */}
        <span
          className="absolute inset-0 rounded-t-[4px] bg-gradient-to-br from-[#A47148] via-[#8B5A2B] to-[#6F4320] border-r border-[#5C3A21] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]"
          style={{
            transformOrigin: "left center",
            transform: isOpen ? "rotateY(-64deg)" : "rotateY(0deg)",
          }}
        >
          {/* Decorative wooden door panels */}
          <span className="absolute inset-x-1 top-1 h-2.5 rounded-[2px] border border-[#C89B6E]/65 bg-[#7A4B26]/45" />
          <span className="absolute inset-x-1 bottom-1 h-2.5 rounded-[2px] border border-[#C89B6E]/65 bg-[#7A4B26]/45" />
          {/* Golden doorknob */}
          <span className="absolute right-[2px] top-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#FFD166] ring-1 ring-[#92400E]" />
        </span>
      </span>

      {/* Label below in brown */}
      <span className="text-[10px] leading-tight font-extrabold text-[#6B4226] whitespace-nowrap">
        ออกจากระบบ
      </span>
    </button>
  );
}
