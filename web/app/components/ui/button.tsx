"use client";

import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "destructive"
  | "outline-destructive";

export type ButtonSize = "sm" | "md" | "lg" | "icon";

const BASE_CLASSES =
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap touch-manipulation select-none transition-[transform,background-color,border-color,color,box-shadow,filter] duration-150 ease-out active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none motion-reduce:active:scale-100";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-foreground font-semibold hover:brightness-95",
  secondary:
    "border border-border bg-card text-foreground font-semibold hover:bg-surface hover:border-border-strong",
  ghost:
    "bg-transparent text-muted-foreground hover:bg-surface hover:text-foreground",
  destructive:
    "bg-destructive text-destructive-foreground font-semibold hover:brightness-95",
  "outline-destructive":
    "border border-status-danger-border bg-transparent text-status-danger-fg font-semibold hover:bg-status-danger-bg",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "relative min-h-9 px-4 py-1.5 text-sm after:absolute after:-inset-y-1 after:inset-x-0 after:content-['']",
  md: "min-h-11 px-5 py-2.5 text-[15px]",
  lg: "min-h-12 px-7 py-3 text-base",
  icon: "h-11 w-11 shrink-0 p-0",
};

export function buttonVariants({
  variant = "primary",
  size = "md",
  className = "",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return [BASE_CLASSES, VARIANT_CLASSES[variant], SIZE_CLASSES[size], className]
    .filter(Boolean)
    .join(" ");
}

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingText?: string;
  children?: ReactNode;
};

/** Botón cápsula accesible con variantes semánticas y estado de carga. */
export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  loadingText,
  disabled,
  type = "button",
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonVariants({ variant, size, className })}
      {...props}
    >
      {loading && (
        <Loader2
          size={16}
          strokeWidth={2}
          aria-hidden="true"
          className="shrink-0 animate-spin motion-reduce:animate-none"
        />
      )}
      {loading && loadingText ? loadingText : children}
    </button>
  );
}
