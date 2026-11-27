"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { t, useLanguage } from "../lib/i18n";

const subscribe = () => () => {};

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const { lang } = useLanguage();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );

  const isDark = resolvedTheme === "dark";
  const label = isDark
    ? t(lang, "Switch to light mode", "Cambiar a modo claro")
    : t(lang, "Switch to dark mode", "Cambiar a modo oscuro");

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors duration-150 ease-out hover:bg-surface after:absolute after:-inset-1 after:content-[''] motion-reduce:transition-none"
      aria-label={label}
      title={label}
    >
      {mounted ? (
        <span className="relative flex size-4 items-center justify-center">
          <Sun
            size={16}
            strokeWidth={1.85}
            aria-hidden="true"
            className={`absolute transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none ${
              isDark ? "scale-100 opacity-100" : "scale-75 opacity-0"
            }`}
          />
          <Moon
            size={16}
            strokeWidth={1.85}
            aria-hidden="true"
            className={`absolute transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none ${
              isDark ? "scale-75 opacity-0" : "scale-100 opacity-100"
            }`}
          />
        </span>
      ) : (
        <span className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}
