"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import type { AppLang } from "./novate/math";

const LANG_STORAGE_KEY = "novate:lang";
const langListeners = new Set<() => void>();

function subscribeLang(listener: () => void): () => void {
  langListeners.add(listener);
  return () => langListeners.delete(listener);
}

function getLangSnapshot(): AppLang {
  if (typeof window === "undefined") return "en";
  const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
  return stored === "es" ? "es" : "en";
}

function getServerLangSnapshot(): AppLang {
  return "en";
}

function applyDocumentLang(lang: AppLang) {
  if (typeof document !== "undefined") {
    document.documentElement.lang = lang;
  }
}

export function useLanguage(): {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
} {
  const lang = useSyncExternalStore(
    subscribeLang,
    getLangSnapshot,
    getServerLangSnapshot
  );

  const setLang = useCallback((next: AppLang) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    }
    applyDocumentLang(next);
    langListeners.forEach((cb) => cb());
  }, []);

  return { lang, setLang };
}

/** Sincroniza el atributo `<html lang>` con el idioma activo en cada montaje y cambio. */
export function LanguageSync() {
  const { lang } = useLanguage();

  useEffect(() => {
    applyDocumentLang(lang);
  }, [lang]);

  return null;
}

export function t(lang: AppLang, en: string, es: string): string {
  return lang === "en" ? en : es;
}
