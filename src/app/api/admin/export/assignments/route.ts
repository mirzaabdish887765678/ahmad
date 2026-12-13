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
import { calculateAssignmentStatus } from "@/lib/task-status";
import { formatKarachiDateKey, formatKarachiDateTime } from "@/lib/time";

/**
 * Admin-only CSV export for task assignments, supporting date range (by due
 * date), member, and category filters. Protects against formula injection.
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

  const [settings, assignments] = await Promise.all([
    getSystemSettings(),
    prisma.taskAssignment.findMany({
      where: {
        task: {
          deletedAt: null,
          ...(filters.category !== "ALL"
            ? { category: filters.category }
            : {}),
        },
        ...(filters.memberId !== "ALL" ? { userId: filters.memberId } : {}),
      },
      orderBy: [{ task: { dueDate: "asc" } }, { user: { name: "asc" } }],
      include: {
        task: true,
        user: { select: { name: true, email: true } },
      },
    }),
  ]);

  const rows: CsvCell[][] = [];

  for (const assignment of assignments) {
    const timing = calculateAssignmentStatus({
      dueDate: assignment.task.dueDate,
      extendedDueDate: assignment.extendedDueDate,
      taskGraceMinutes: assignment.task.graceMinutes,
      defaultGraceMinutes: settings.defaultGraceMinutes,
      lateWindowHours: settings.lateWindowHours,
      submittedAt: assignment.submittedAt,
      storedStatus: assignment.status,
      now,
    });

    const dueDateKey = formatKarachiDateKey(timing.effectiveDeadline);
    if (filters.fromDate && dueDateKey < filters.fromDate) continue;
    if (filters.toDate && dueDateKey > filters.toDate) continue;

    rows.push([
      assignment.id,
      assignment.task.title,
      assignment.task.category,
      assignment.user.name,
      assignment.user.email,
      timing.status,
      timing.isOverdue ? "Yes" : "No",
      formatKarachiDateTime(assignment.task.dueDate),
      formatKarachiDateTime(timing.effectiveDeadline),
      timing.graceMinutes,
      formatKarachiDateTime(timing.onTimeCutoff),
      formatKarachiDateTime(timing.missedCutoff),
      assignment.submittedAt
        ? formatKarachiDateTime(assignment.submittedAt)
        : "",
      assignment.note ?? "",
      assignment.proofUrl ?? "",
      assignment.adminNote ?? "",
    ]);
  }

  const headers = [
    "Assignment ID",
    "Task Title",
    "Category",
    "Member Name",
    "Member Email",
    "Status",
    "Is Overdue",
    "Original Due Date (Asia/Karachi)",
    "Effective Deadline (Asia/Karachi)",
    "Grace Minutes",
    "On-Time Cutoff (Asia/Karachi)",
    "Missed Cutoff (Asia/Karachi)",
    "Submitted At (Asia/Karachi)",
    "Note",
    "Proof URL",
    "Admin Note",
  ];

  const todayKey = formatKarachiDateKey(now);
  const csv = buildCsv(headers, rows);
  return buildCsvDownloadResponse(csv, `taskpulse-assignments-${todayKey}.csv`);
}
