import { daysBetween, type IsoDate } from "@/lib/domain/calendar";
import type { RegressionRule } from "@/lib/engine";

export const RULE_LABEL: Record<RegressionRule, string> = {
  conservative: "Suave",
  standard: "Normal",
  aggressive: "Dura",
};

/** How old the last backup is, and whether another one is due. */
export function backupAge(
  lastExportAt: string | null,
  today: IsoDate,
): { label: string; due: boolean } {
  if (!lastExportAt) return { label: "Nunca la has descargado", due: true };
  const days = Math.max(0, daysBetween(lastExportAt.slice(0, 10), today));
  return {
    label:
      days === 0
        ? "Descargada hoy"
        : days === 1
          ? "Descargada ayer"
          : `Descargada hace ${days} días`,
    due: days > 14,
  };
}
