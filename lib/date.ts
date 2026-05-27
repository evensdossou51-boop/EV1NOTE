import { DEFAULT_TIMEZONE } from "@/lib/constants";

export function formatDateTime(value: string): string {
  const date = new Date(value);
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: DEFAULT_TIMEZONE
  }).format(date);
}

export function isSameNYDate(value: string, now = new Date()): boolean {
  const formatter = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: DEFAULT_TIMEZONE
  });
  return formatter.format(new Date(value)) === formatter.format(now);
}

