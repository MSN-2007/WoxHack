"use strict";
// Structured table parsing, CSV export (with formula-injection protection),
// JSON conversion, and preview formatting for OCR-captured tables.

function splitLine(line) {
  if (line.includes("\t")) return line.split("\t");
  if (line.includes("|")) return line.replace(/^\||\|$/g, "").split("|");
  if (line.includes(",")) {
    return line
      .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
      .map((v) => v.trim().replace(/^"|"$/g, "").replaceAll('""', '"'));
  }
  return line.split(/\s{2,}|\s+(?=[$€₹£+-]?\d[\d.,%]*\b)/);
}

function parseTable(text) {
  const lines = String(text || "")
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^[-|:\s=+]+$/.test(l));
  const rows = lines
    .map((line) => splitLine(line).map((cell) => cell.trim()))
    .filter((r) => r.some(Boolean));
  if (!rows.some((r) => r.length > 1)) {
    throw Error("No columns detected. Snip the table or chart labels more tightly.");
  }
  const width = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => (r.length < width ? [...r, ...Array(width - r.length).fill("")] : r));
}

function safeCsvCell(value) {
  const s = String(value ?? "");
  // Guard against spreadsheet formula injection (=, +, @, or non-numeric -)
  const prefixed = /^[=+@-]/.test(s) && !/^-\d+(?:\.\d+)?$/.test(s) ? "'" + s : s;
  return '"' + prefixed.replaceAll('"', '""') + '"';
}

function toCsv(rows) {
  return rows.map((row) => row.map(safeCsvCell).join(",")).join("\r\n");
}

function toJson(rows) {
  if (rows.length >= 2) {
    const headers = rows[0].map((h, i) => h || `col_${i + 1}`);
    const unique = new Set(headers.map((h) => h.toLowerCase()));
    const looksLikeHeader =
      unique.size === headers.length &&
      rows[0].some((h) => /[a-zA-Z]/.test(h)) &&
      !rows[0].every((h) => /^[$€₹£+-]?\d[\d.,%]*$/.test(h));
    if (looksLikeHeader) {
      const objects = rows.slice(1).map((r) => {
        const obj = {};
        headers.forEach((h, i) => {
          obj[h] = r[i] ?? "";
        });
        return obj;
      });
      return JSON.stringify(objects, null, 2);
    }
  }
  return JSON.stringify(rows, null, 2);
}

function formatTablePreview(rows, maxRows = 12) {
  const shown = rows.slice(0, maxRows).map((r) => r.join("  |  "));
  if (rows.length > maxRows) shown.push(`… (+${rows.length - maxRows} more rows)`);
  return shown.join("\n");
}

module.exports = { parseTable, toCsv, toJson, formatTablePreview };
