/* SpringHomestays workbook import for the standalone CRM.
   Parsing itself is done by workbook-parser-bundle.js — the exact parser
   code used by the live Muse CRM (parseWorkbookBytes / summarizeWorkbook),
   bundled with SheetJS. This wrapper adds the PAID-column mapping:
   YES = paid in full; NO / NOT PAID = Not Paid, amountPaid 0, so the full
   rent + EB amount counts in Pending Rent / Pending EB, never in Collected. */
(function (global) {
  "use strict";
  function mapPaid(paidRaw, rent, eb, total) {
    if (paidRaw == null || String(paidRaw).trim() === "") return { status: "Pending", amountPaid: 0 };
    var up = String(paidRaw).trim().toUpperCase();
    if (up === "YES") return { status: "Paid", amountPaid: total };
    if (/^\d+$/.test(up)) { var n = parseInt(up, 10); return { status: n >= total ? "Paid" : "Partially Paid", amountPaid: n }; }
    var pm = /^PAID\s*(\d+)$/.exec(up);
    if (pm) { var n2 = parseInt(pm[1], 10); return { status: n2 >= total ? "Paid" : "Partially Paid", amountPaid: n2 }; }
    if (up === "RENT ONLY" || up === "NO EB") return { status: "Partially Paid", amountPaid: Math.max(0, total - eb) };
    if (up === "NO" || up === "NOT PAID") return { status: "Not Paid", amountPaid: 0 };
    return { status: "Pending", amountPaid: 0 };
  }
  function parseWorkbook(buf, fileName) {
    if (!global.ServerWorkbookParser) throw new Error("Workbook parser bundle is not loaded.");
    var res = global.ServerWorkbookParser.parseWorkbookBytes(new Uint8Array(buf), fileName || "workbook.xlsx");
    return {
      fileName: res.data.fileName, sheets: res.data.sheets,
      warnings: res.warnings, skippedSheets: res.skippedSheets,
      summary: global.ServerWorkbookParser.summarizeWorkbook(res.data)
    };
  }
  global.WorkbookParser = { parseWorkbook: parseWorkbook, mapPaid: mapPaid };
  if (typeof module !== "undefined" && module.exports) module.exports = global.WorkbookParser;
})(typeof window !== "undefined" ? window : globalThis);
