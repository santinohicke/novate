"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { t, useLanguage } from "../lib/i18n";
import type { ClusterMoniker } from "../lib/solana-client";
import { CLUSTERS, useCluster } from "./cluster-context";

const CLUSTER_DOT_VAR: Record<ClusterMoniker, string> = {
  mainnet: "var(--cluster-mainnet)",
  devnet: "var(--cluster-devnet)",
  testnet: "var(--cluster-testnet)",
  localnet: "var(--cluster-localnet)",
};

export function ClusterSelect() {
  const { cluster, setCluster } = useCluster();
  const { lang } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-label={t(
          lang,
          `Solana network: ${cluster}`,
          `Red de Solana: ${cluster}`
        )}
        className="relative flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground whitespace-nowrap transition-colors duration-150 ease-out hover:bg-surface after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] motion-reduce:transition-none"
      >
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: CLUSTER_DOT_VAR[cluster] }}
        />
        <span>{cluster}</span>
        <ChevronDown
          size={13}
          strokeWidth={2}
          aria-hidden="true"
          className={`text-muted-foreground transition-transform duration-150 motion-reduce:transition-none ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label={t(lang, "Select Solana network", "Elegir red de Solana")}
          className="absolute right-0 top-full z-50 mt-2 w-44 rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-[var(--shadow-popover)]"
        >
          <div className="space-y-0.5">
            {CLUSTERS.map((c) => {
              const selected = c === cluster;
              return (
                <button
                  key={c}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    setCluster(c);
                    setIsOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={`flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors duration-150 hover:bg-surface motion-reduce:transition-none ${
                    selected
                      ? "bg-surface font-semibold text-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: CLUSTER_DOT_VAR[c] }}
                    />
                    <span>{c}</span>
                  </span>
                  {selected && (
                    <Check
                      size={14}
                      strokeWidth={2}
                      aria-hidden="true"
                      className="text-accent-ink"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
