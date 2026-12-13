export type CsvCell = string | number | boolean | null | undefined;

const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

/**
 * Formats a single CSV cell per RFC 4180 while preventing spreadsheet formula
 * injection (PDF Section 4.10):
 * - Numbers stay numbers (including negative numbers like -25).
 * - String values starting with `=`, `+`, `-`, `@`, tab, or CR (even after
 *   leading spaces) are prefixed with `'` so Excel/Sheets treat them as text.
 */
export function formatCsvCell(value: CsvCell): string {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }

  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }

  const raw = String(value);
  const trimmedStart = raw.trimStart();
  const safe =
    FORMULA_PREFIX_REGEX.test(raw) || FORMULA_PREFIX_REGEX.test(trimmedStart)
      ? `'${raw}`
      : raw;

  if (
    safe.includes(",") ||
    safe.includes('"') ||
    safe.includes("\n") ||
    safe.includes("\r")
  ) {
    return `"${safe.replace(/"/g, '""')}"`;
  }

  return safe;
}

/**
 * Builds an RFC 4180 CSV string with `\r\n` line endings from headers and rows.
 */
export function buildCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [
    headers.map((h) => formatCsvCell(h)).join(","),
    ...rows.map((row) => row.map((cell) => formatCsvCell(cell)).join(",")),
  ];
  return lines.join("\r\n");
}

/**
 * Builds a downloadable UTF-8 CSV Response (with BOM for Excel compatibility).
 */
export function buildCsvDownloadResponse(
  csvContent: string,
  filename: string
): Response {
  return new Response(`\uFEFF${csvContent}`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Parses report export query parameters safely.
 */
export function parseExportFilterParams(searchParams: URLSearchParams): {
  fromDate: string;
  toDate: string;
  memberId: string;
  category: string;
} {
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const rawFrom = searchParams.get("fromDate")?.trim() ?? "";
  const rawTo = searchParams.get("toDate")?.trim() ?? "";
  const rawMember = searchParams.get("memberId")?.trim() ?? "";
  const rawCategory = searchParams.get("category")?.trim() ?? "";

  return {
    fromDate: datePattern.test(rawFrom) ? rawFrom : "",
    toDate: datePattern.test(rawTo) ? rawTo : "",
    memberId: rawMember || "ALL",
    category: rawCategory || "ALL",
  };
}
