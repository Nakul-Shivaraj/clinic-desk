"use client";
// Light/Dark switch. Light is the default; the choice is remembered on this device.
import { useEffect, useState } from "react";

export const THEME_KEY = "clinic-theme";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    if (next) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {}
  }

  // A toggle button: the label stays "Dark mode", and aria-pressed says whether it is on.
  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-pressed={dark}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill={dark ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
      </svg>
      <span>Dark mode</span>
    </button>
  );
}
