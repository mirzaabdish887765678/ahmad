import { NextResponse } from "next/server";
import { AuthError, requireActionAdmin } from "@/lib/auth-helpers";
import {
  buildCsv,
  buildCsvDownloadResponse,
  type CsvCell,
  parseExportFilterParams,
} from "@/lib/csv";
import { prisma } from "@/lib/prisma";
import { getSystemSettings } from "@/lib/settings";
import { formatKarachiDateKey, formatKarachiDateTime } from "@/lib/time";

/**
 * Admin-only CSV export for penalties, supporting date range, member, and
 * category filters. Keeps numeric amounts as numbers and blocks formula injection.
 */
export async function GET(request: Request) {
  try {
    await requireActionAdmin();
  } catch (error) {
    if (error instanceof AuthError) {
      const status = error.code === "UNAUTHORIZED" ? 401 : 403;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const filters = parseExportFilterParams(url.searchParams);
  const now = new Date();

  const [settings, penalties] = await Promise.all([
    getSystemSettings(),
    prisma.penalty.findMany({
      where: {
        ...(filters.memberId !== "ALL" ? { userId: filters.memberId } : {}),
        ...(filters.category !== "ALL"
          ? { assignment: { task: { category: filters.category } } }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true, email: true } },
        updatedBy: { select: { name: true } },
        assignment: {
          select: {
            extendedDueDate: true,
            task: {
              select: {
                title: true,
                category: true,
                dueDate: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const rows: CsvCell[][] = [];

  for (const penalty of penalties) {
    const createdDateKey = formatKarachiDateKey(penalty.createdAt);
    const effectiveDue =
      penalty.assignment?.extendedDueDate ??
      penalty.assignment?.task.dueDate ??
      null;
    const filterDateKey = effectiveDue
      ? formatKarachiDateKey(effectiveDue)
      : createdDateKey;

    if (filters.fromDate && filterDateKey < filters.fromDate) continue;
    if (filters.toDate && filterDateKey > filters.toDate) continue;

    rows.push([
      penalty.id,
      penalty.user.name,
      penalty.user.email,
      penalty.type,
      penalty.amount,
      settings.penaltyUnit,
      penalty.status,
      penalty.assignment?.task.title ?? "",
      penalty.assignment?.task.category ?? "",
      effectiveDue ? formatKarachiDateTime(effectiveDue) : "",
      penalty.reason,
      penalty.waiveReason ?? "",
      penalty.updatedBy?.name ?? "",
      formatKarachiDateTime(penalty.createdAt),
    ]);
  }

  const headers = [
    "Penalty ID",
    "Member Name",
    "Member Email",
    "Type",
    "Amount",
    "Unit",
    "Status",
    "Task Title",
    "Category",
    "Due Date (Asia/Karachi)",
    "Reason",
    "Waive Reason",
    "Updated By",
    "Created At (Asia/Karachi)",
  ];

  const todayKey = formatKarachiDateKey(now);
  const csv = buildCsv(headers, rows);
  return buildCsvDownloadResponse(csv, `taskpulse-penalties-${todayKey}.csv`);
}
