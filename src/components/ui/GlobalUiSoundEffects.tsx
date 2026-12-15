"use client";

import { useEffect } from "react";
import {
  playAddPlusSound,
  playCancelBackSound,
  playDropdownTapSound,
  playHeartVoteSound,
  playTickCheckSound,
  playUiPressSound,
} from "@/lib/utils/map-sound";

const INTERACTIVE_SELECTOR =
  'button, a, [role="button"], summary, input[type="checkbox"], input[type="radio"]';

export default function GlobalUiSoundEffects() {
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const selectEl = target.closest("select") as HTMLSelectElement | null;
      if (selectEl && !selectEl.disabled) {
        if (selectEl.closest('[data-ui-sound="none"]')) return;
        playDropdownTapSound("open");
      }
    };

    const handleChange = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-ui-sound="none"]')) return;

      if (target instanceof HTMLSelectElement) {
        if (!target.disabled) {
          playDropdownTapSound("pick");
        }
        return;
      }

      if (
        target instanceof HTMLInputElement &&
        (target.type === "checkbox" || target.type === "radio")
      ) {
        if (!target.disabled) {
          playTickCheckSound(target.checked);
        }
      }
    };

    const handleClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      // Never play generic UI click sound on native <select> or checkbox/radio (handled in pointerdown/change)
      if (
        target.closest("select") ||
        target.closest('input[type="checkbox"], input[type="radio"]')
      ) {
        return;
      }

      const el = target.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
      if (!el) return;

      if (
        (el as HTMLButtonElement).disabled ||
        el.getAttribute("aria-disabled") === "true"
      ) {
        return;
      }

      const soundTag =
        el.dataset.uiSound ||
        (el.closest("[data-ui-sound]") as HTMLElement | null)?.dataset.uiSound;

      if (soundTag === "none" || soundTag === "door") return;

      if (soundTag === "heart-on") {
        playHeartVoteSound(true);
        return;
      }
      if (soundTag === "heart-off") {
        playHeartVoteSound(false);
        return;
      }
      if (soundTag === "cancel" || soundTag === "close") {
        playCancelBackSound();
        return;
      }
      if (soundTag === "add") {
        playAddPlusSound();
        return;
      }
      if (soundTag === "tick-on") {
        playTickCheckSound(true);
        return;
      }
      if (soundTag === "tick-off") {
        playTickCheckSound(false);
        return;
      }
      if (soundTag === "dropdown") {
        playDropdownTapSound("open");
        return;
      }
      if (soundTag === "dropdown-item") {
        playDropdownTapSound("pick");
        return;
      }

      // Auto-detect custom dropdown triggers via aria-expanded / aria-haspopup
      if (
        el.hasAttribute("aria-expanded") ||
        el.hasAttribute("aria-haspopup")
      ) {
        playDropdownTapSound("open");
        return;
      }

      // Auto-detect ARIA checkbox/switch toggles
      const role = el.getAttribute("role");
      if (role === "checkbox" || role === "switch") {
        const wasChecked = el.getAttribute("aria-checked") === "true";
        playTickCheckSound(!wasChecked);
        return;
      }

      // Fallback text / aria-label check for unannotated Cancel/Close buttons
      const label = (el.textContent || "").trim().toLowerCase();
      const aria = (el.getAttribute("aria-label") || "").trim().toLowerCase();
      if (
        label === "ยกเลิก" ||
        label === "cancel" ||
        label === "ปิด" ||
        label === "close" ||
        label === "ไว้คราวหลัง" ||
        aria.includes("ปิด") ||
        aria.includes("close")
      ) {
        playCancelBackSound();
        return;
      }

      playUiPressSound();
    };

    // Capture phase ensures sound always fires even when inner components call stopPropagation
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("change", handleChange, true);
    document.addEventListener("click", handleClick, true);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("change", handleChange, true);
      document.removeEventListener("click", handleClick, true);
    };
  }, []);

  return null;
}
