const KARACHI_TIMEZONE = "Asia/Karachi";

const karachiDateFormatter = new Intl.DateTimeFormat("en-PK", {
  timeZone: KARACHI_TIMEZONE,
  year: "numeric",
  month: "short",
  day: "2-digit",
});

const karachiDateTimeFormatter = new Intl.DateTimeFormat("en-PK", {
  timeZone: KARACHI_TIMEZONE,
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const karachiInputPartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: KARACHI_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const DATETIME_LOCAL_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Formats a UTC Date in Pakistan Standard Time (Asia/Karachi).
 */
export function formatKarachiDate(date: Date | string): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  return karachiDateFormatter.format(parsed);
}

/**
 * Formats a UTC Date and time in Pakistan Standard Time (Asia/Karachi).
 */
export function formatKarachiDateTime(date: Date | string): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  return karachiDateTimeFormatter.format(parsed);
}

/**
 * Formats a UTC Date as a `YYYY-MM-DDTHH:mm` value in Asia/Karachi
 * for pre-filling `<input type="datetime-local">`.
 */
export function formatKarachiDateTimeInput(date: Date | string): string {
  const parsed = typeof date === "string" ? new Date(date) : date;
  const parts = karachiInputPartsFormatter.formatToParts(parsed);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }
  const hour = map.hour === "24" ? "00" : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
}

/**
 * Formats a UTC Date as a `YYYY-MM-DD` date key in Asia/Karachi.
 */
export function formatKarachiDateKey(date: Date | string): string {
  return formatKarachiDateTimeInput(date).slice(0, 10);
}

/**
 * Parses a `datetime-local` string (`YYYY-MM-DDTHH:mm`) as Asia/Karachi (+05:00)
 * and returns a UTC Date. Rejects impossible calendar dates (e.g. Feb 30).
 */
export function parseKarachiDateTimeInput(value: string): Date | null {
  const trimmed = value.trim();
  const match = DATETIME_LOCAL_REGEX.exec(trimmed);
  if (!match) {
    return null;
  }

  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  const iso = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6] ?? "00"}+05:00`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  // Ensure calendar overflow like 2026-02-31 did not roll into March.
  const roundTrip = formatKarachiDateTimeInput(date);
  const expectedPrefix = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}`;
  if (roundTrip !== expectedPrefix) {
    return null;
  }

  return date;
}

/**
 * Formats a positive millisecond duration into a readable countdown string
 * (e.g., "2d 4h", "3h 15m", "< 1m").
 */
export function formatDurationCompact(ms: number): string {
  if (ms <= 0) {
    return "0m";
  }

  const totalMinutes = Math.floor(ms / 60_000);
  if (totalMinutes < 1) {
    return "< 1m";
  }

  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

