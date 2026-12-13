import assert from "node:assert/strict";
import test from "node:test";
import { buildCsv, formatCsvCell, parseExportFilterParams } from "../src/lib/csv";

test("formatCsvCell keeps numbers (including negative) as unprefixed numbers", () => {
  assert.equal(formatCsvCell(0), "0");
  assert.equal(formatCsvCell(100), "100");
  assert.equal(formatCsvCell(-25), "-25");
  assert.equal(formatCsvCell(12.5), "12.5");
  assert.equal(formatCsvCell(Number.NaN), "");
});

test("formatCsvCell blocks spreadsheet formula injection on string cells", () => {
  assert.equal(formatCsvCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");
  assert.equal(formatCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
  assert.equal(formatCsvCell("-2+3"), "'-2+3");
  assert.equal(formatCsvCell("@SUM(1,1)"), '"\'@SUM(1,1)"');
  assert.equal(formatCsvCell(" =1+1"), "' =1+1");
  assert.equal(formatCsvCell("\t=1+1"), "'\t=1+1");
});

test("formatCsvCell quotes commas, double quotes, and newlines per RFC 4180", () => {
  assert.equal(formatCsvCell('Hello, "World"'), '"Hello, ""World"""');
  assert.equal(formatCsvCell("Line 1\nLine 2"), '"Line 1\nLine 2"');
  assert.equal(formatCsvCell("=1+1,2"), '"\'=1+1,2"');
  assert.equal(formatCsvCell(null), "");
  assert.equal(formatCsvCell(undefined), "");
});

test("buildCsv formats headers and rows with CRLF", () => {
  const csv = buildCsv(
    ["Name", "Amount", "Note"],
    [
      ["Ayesha", 100, "Submitted on time"],
      ["Bilal", -25, "=HYPERLINK(\"http://evil\")"],
    ]
  );

  const lines = csv.split("\r\n");
  assert.equal(lines.length, 3);
  assert.equal(lines[0], "Name,Amount,Note");
  assert.equal(lines[1], "Ayesha,100,Submitted on time");
  assert.equal(lines[2], 'Bilal,-25,"\'=HYPERLINK(""http://evil"")"');
});

test("parseExportFilterParams validates YYYY-MM-DD dates and defaults member/category", () => {
  const params = new URLSearchParams({
    fromDate: "2026-12-01",
    toDate: "invalid",
    memberId: "u1",
    category: "",
  });
  assert.deepEqual(parseExportFilterParams(params), {
    fromDate: "2026-12-01",
    toDate: "",
    memberId: "u1",
    category: "ALL",
  });
});
