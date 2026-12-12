"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "./icons";

type Theme = "light" | "dark";
const STORAGE_KEY = "dc-admin-theme";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

// The inline script in the root layout sets data-theme before paint.
const getTheme = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

function setTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // storage blocked: the choice just lasts for this page
  }
  listeners.forEach((l) => l());
}

const OPTIONS: { value: Theme; label: string; icon: "sun" | "moon" }[] = [
  { value: "light", label: "Light theme", icon: "sun" },
  { value: "dark", label: "Dark theme", icon: "moon" },
];

/** Two-icon light / dark switch for the admin sidebar. */
export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme | null>(subscribe, getTheme, () => null);
  return (
    <div
      role="group"
      aria-label="Theme"
      className="flex w-fit items-center gap-1 rounded-full bg-surface-low p-1"
    >
      {OPTIONS.map((o) => {
        const active = theme === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-label={o.label}
            title={o.label}
            aria-pressed={active}
            onClick={() => setTheme(o.value)}
            className={`flex size-8 items-center justify-center rounded-full text-base transition-colors duration-[120ms] ${
              active
                ? "bg-surface-lowest text-primary shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Icon name={o.icon} />
          </button>
        );
      })}
    </div>
  );
}
