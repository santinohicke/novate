"use client";

import { AlertCircle } from "lucide-react";
import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

const CONTROL_BASE =
  "w-full min-h-11 rounded-xl border bg-background px-3.5 py-2.5 text-base md:text-sm text-foreground placeholder:text-muted-foreground/75 transition-[border-color,box-shadow] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring disabled:cursor-not-allowed disabled:bg-surface disabled:opacity-60 motion-reduce:transition-none";

export function Field({
  id: providedId,
  label,
  labelAside,
  hint,
  error,
  required,
  className = "",
  children,
}: {
  id?: string;
  label: string;
  labelAside?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: (props: {
    id: string;
    describedBy: string | undefined;
    invalid: boolean;
  }) => ReactNode;
}) {
  const autoId = useId();
  const id = providedId ?? autoId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-sm font-medium text-foreground"
        >
          {label}
          {required && (
            <span aria-hidden="true" className="ml-0.5 text-status-danger-fg">
              *
            </span>
          )}
        </label>
        {labelAside && (
          <span className="text-xs text-muted-foreground">{labelAside}</span>
        )}
      </div>

      {children({ id, describedBy, invalid: Boolean(error) })}

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-1.5 text-xs font-medium text-status-danger-fg"
        >
          <AlertCircle
            size={14}
            strokeWidth={2}
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p
          id={hintId}
          className="text-xs leading-relaxed text-muted-foreground"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  invalid?: boolean;
  mono?: boolean;
};

export function Input({
  invalid = false,
  mono = false,
  className = "",
  ...props
}: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={`${CONTROL_BASE} ${
        invalid
          ? "border-status-danger-border"
          : "border-border-strong focus-visible:border-ring"
      } ${mono ? "font-mono tabular-nums" : ""} ${className}`}
      {...props}
    />
  );
}

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  invalid?: boolean;
};

export function Textarea({
  invalid = false,
  className = "",
  ...props
}: TextareaProps) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={`${CONTROL_BASE} min-h-24 resize-y ${
        invalid
          ? "border-status-danger-border"
          : "border-border-strong focus-visible:border-ring"
      } ${className}`}
      {...props}
    />
  );
}

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  invalid?: boolean;
};

export function Select({
  invalid = false,
  className = "",
  children,
  ...props
}: SelectProps) {
  return (
    <select
      aria-invalid={invalid || undefined}
      className={`${CONTROL_BASE} cursor-pointer ${
        invalid
          ? "border-status-danger-border"
          : "border-border-strong focus-visible:border-ring"
      } ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}
