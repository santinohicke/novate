"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ChipProps = {
  active?: boolean;
  size?: "sm" | "md";
  children: ReactNode;
  className?: string;
};

/** Chip estático (etiqueta suave de categoría o metadato). */
export function Chip({
  active = false,
  size = "sm",
  children,
  className = "",
}: ChipProps) {
  const sizeClass =
    size === "sm" ? "px-3 py-1 text-xs" : "px-4 py-1.5 text-sm";

  const toneClass = active
    ? "border-accent bg-accent text-accent-foreground font-semibold"
    : "border-border bg-surface text-foreground font-medium";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border leading-none whitespace-nowrap ${sizeClass} ${toneClass} ${className}`}
    >
      {children}
    </span>
  );
}

export type FilterChipProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  children: ReactNode;
};

/** Chip seleccionable para filtros y conmutadores en cápsula. */
export function FilterChip({
  active = false,
  className = "",
  type = "button",
  children,
  ...props
}: FilterChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={`relative inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium whitespace-nowrap touch-manipulation transition-[background-color,border-color,color] duration-150 ease-out after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] motion-reduce:transition-none ${
        active
          ? "border-accent bg-accent text-accent-foreground font-semibold"
          : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground"
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
