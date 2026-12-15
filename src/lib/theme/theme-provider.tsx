"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type AppTheme = "light" | "dark";

const THEME_STORAGE_KEY = "puffytrip_theme";

interface ThemeContextValue {
  theme: AppTheme;
  isDark: boolean;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function applyThemeToDom(next: AppTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = next;
  if (next === "dark") {
    root.classList.add("theme-dark");
  } else {
    root.classList.remove("theme-dark");
  }
  window.dispatchEvent(new CustomEvent("puffytrip:theme-change", { detail: { theme: next } }));
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Always start with "light" on SSR & initial hydration so React never aborts hydration.
  const [theme, setThemeState] = useState<AppTheme>("light");

  useEffect(() => {
    let resolved: AppTheme = "light";
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "dark" || document.documentElement.dataset.theme === "dark") {
        resolved = "dark";
      }
    } catch {
      if (document.documentElement.dataset.theme === "dark") {
        resolved = "dark";
      }
    }
    if (resolved === "dark") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setThemeState("dark");
    }
    applyThemeToDom(resolved);
  }, []);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
    applyThemeToDom(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: AppTheme = prev === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      applyThemeToDom(next);
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === "dark",
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
