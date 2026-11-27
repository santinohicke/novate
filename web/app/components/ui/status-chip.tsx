"use client";

import {
  Activity,
  BadgeCheck,
  CircleDot,
  Clock,
  RotateCcw,
} from "lucide-react";
import { t } from "../../lib/i18n";
import { statusLabel, type AppLang, type DealStatus } from "../../lib/novate";

export type StatusTone = "open" | "active" | "bought" | "reverted" | "waiting";

const TONE_CLASSES: Record<StatusTone, string> = {
  open: "border-status-open-border bg-status-open-bg text-status-open-fg",
  active:
    "border-status-active-border bg-status-active-bg text-status-active-fg",
  bought:
    "border-status-bought-border bg-status-bought-bg text-status-bought-fg",
  reverted:
    "border-status-reverted-border bg-status-reverted-bg text-status-reverted-fg",
  waiting:
    "border-status-waiting-border bg-status-waiting-bg text-status-waiting-fg",
};

function renderToneIcon(tone: StatusTone) {
  const props = { size: 13, strokeWidth: 2, "aria-hidden": true as const };
  switch (tone) {
    case "open":
      return <CircleDot {...props} />;
    case "active":
      return <Activity {...props} />;
    case "bought":
      return <BadgeCheck {...props} />;
    case "reverted":
      return <RotateCcw {...props} />;
    case "waiting":
      return <Clock {...props} />;
  }
}

export function dealStatusToTone(status: DealStatus): StatusTone {
  switch (status) {
    case "Open":
      return "open";
    case "Active":
      return "active";
    case "Bought":
      return "bought";
    case "Reverted":
      return "reverted";
  }
}

/** Chip de estado con ícono + texto (nunca distingue solo por color). */
export function StatusChip({
  status,
  tone,
  label,
  lang = "en",
  className = "",
}: {
  status?: DealStatus;
  tone?: StatusTone;
  label?: string;
  lang?: AppLang;
  className?: string;
}) {
  const resolvedTone: StatusTone =
    tone ?? (status ? dealStatusToTone(status) : "open");
  const resolvedLabel =
    label ??
    (status
      ? statusLabel(status, lang)
      : t(lang, "Waiting for your reply", "Espera tu respuesta"));

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold leading-none whitespace-nowrap ${TONE_CLASSES[resolvedTone]} ${className}`}
    >
      {renderToneIcon(resolvedTone)}
      <span>{resolvedLabel}</span>
    </span>
  );
}
