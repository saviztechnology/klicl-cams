
"use client";

import { useState } from "react";
import { FileText, Download, Printer, Search, RefreshCw } from "lucide-react";

const reports = [
  { id: "assets", name: "Asset Register", description: "Assets by category, department, location and status." },
  { id: "financial", name: "Asset Financial Reports", description: "Purchase value, accumulated depreciation and book value. Disposed assets excluded." },
  { id: "maintenance", name: "Maintenance Reports", description: "Maintenance requests, progress and completion history." },
  { id: "disposals", name: "Disposal Reports", description: "Pending, approved, rejected and disposed asset requests." },
  { id: "movements", name: "Movement Reports", description: "Asset movement requests, decisions and location changes." },
  { id: "audit", name: "Audit Reports", description: "System activity and recorded changes." },
];

type ReportRow = Record<string, unknown>;

export default function ManagingDirectorReportsPage() {
  const [type, setType] = useState("assets");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  async function loadReport() {
    setLoading(true);
    setError("");
    setLoaded(false);

    try {
      const query = new URLSearchParams({ type });
      if (from) query.set("from", from);
      if (to) query.set("to", to);

      const response = await fetch(
        `/api/managing-director/reports?${query.toString()}`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Unable to load report.");
      }

      setRows(result.data || []);
      setLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Report loading failed.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }

  function downloadCSV() {
    if (!rows.length) return;

    const columns = Array.from(
      new Set(rows.flatMap((row) => Object.keys(row)))
    );

    const value = (item: unknown): string => {
      if (item === null || item === undefined) return "";
      if (typeof item === "object") return JSON.stringify(item);
      return String(item);
    };

    const escape = (item: unknown) =>
      `"${value(item).replace(/"/g, '""')}"`;

    const csv = [
      columns.map(escape).join(","),
      ...rows.map((row) => columns.map((key) => escape(row[key])).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${type}-report.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function downloadExcel() {
    if (!rows.length) return;

    try {
      const ExcelJS = (await import("exceljs")).default;

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Report");

      const columns = Array.from(
        new Set(rows.flatMap((row) => Object.keys(row)))
      );

      worksheet.columns = columns.map((key) => ({
        header: key,
        key,
        width: Math.min(Math.max(key.length + 5, 15), 35),
      }));

      rows.forEach((row) => {
        const excelRow: Record<string, string | number | boolean | Date | null> = {};

        columns.forEach((key) => {
          const value = row[key];

          excelRow[key] =
            value === null || value === undefined
              ? null
              : typeof value === "object"
                ? JSON.stringify(value)
                : typeof value === "string" ||
                    typeof value === "number" ||
                    typeof value === "boolean"
                  ? value
                  : String(value);
        });

        worksheet.addRow(excelRow);
      });

      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).alignment = { vertical: "middle" };
      worksheet.views = [{ state: "frozen", ySplit: 1 }];
      worksheet.autoFilter = {
        from: "A1",
        to: `${worksheet.getColumn(columns.length).letter}1`,
      };

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${type}-report.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Excel export failed:", error);
      setError("Excel export failed. Please try again.");
    }
  }
  function downloadPDF() {
    if (!rows.length) return;

    const printable = rows.map((row) =>
      `<tr>${Object.values(row).map((value) =>
        `<td>${String(
          value === null || value === undefined
            ? ""
            : typeof value === "object"
              ? JSON.stringify(value)
              : value
        ).replace(/[&<>"']/g, (char) => ({
          "&": "&amp;", "<": "&lt;", ">": "&gt;",
          '"': "&quot;", "'": "&#39;",
        })[char]!)}</td>`
      ).join("")}</tr>`
    ).join("");

    const headers = Object.keys(rows[0]).map((key) => `<th>${key}</th>`).join("");
    const win = window.open("", "_blank");

    if (!win) {
      setError("Allow pop-ups in your browser to print the PDF.");
      return;
    }

    win.document.write(`
      <html><head><title>${type} report</title>
      <style>
        body{font-family:Arial;padding:24px}
        h2{margin-bottom:5px}
        p{color:#555;font-size:12px}
        table{width:100%;border-collapse:collapse;font-size:9px}
        th,td{border:1px solid #ccc;padding:6px;text-align:left}
        th{background:#eee}
        @media print{body{padding:0}}
      </style></head><body>
      <h2>KLICL - Managing Director Report</h2>
      <p>${reports.find((r) => r.id === type)?.name || type}</p>
      <p>Generated: ${new Date().toLocaleString()}</p>
      <table><thead><tr>${headers}</tr></thead>
      <tbody>${printable}</tbody></table>
      <script>window.onload=()=>window.print()</script>
      </body></html>
    `);
    win.document.close();
  }

  const columns = rows.length ? Object.keys(rows[0]) : [];

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-blue-700">
            KLICL / Managing Director
          </p>
          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Reports & Downloads
          </h1>
          <p className="mt-1 text-slate-500">
            View and download organizational asset reports and audit records.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {reports.map((report) => (
            <button
              key={report.id}
              onClick={() => {
                setType(report.id);
                setRows([]);
                setLoaded(false);
                setError("");
              }}
              className={`rounded-xl border bg-white p-5 text-left shadow-sm transition hover:border-blue-400 ${
                type === report.id
                  ? "border-blue-600 ring-2 ring-blue-100"
                  : "border-slate-200"
              }`}
            >
              <FileText className="mb-3 h-6 w-6 text-blue-700" />
              <h2 className="font-semibold text-slate-900">{report.name}</h2>
              <p className="mt-1 text-sm text-slate-500">
                {report.description}
              </p>
            </button>
          ))}
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">
            Report Filters
          </h2>

          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <label className="text-sm text-slate-600">
              From date
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 p-2"
              />
            </label>

            <label className="text-sm text-slate-600">
              To date
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 p-2"
              />
            </label>

            <div className="flex items-end">
              <button
                onClick={loadReport}
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                {loading ? "Loading..." : "Generate Report"}
              </button>
            </div>
          </div>

          {error && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
            <div>
              <h2 className="font-semibold text-slate-900">
                {reports.find((r) => r.id === type)?.name}
              </h2>
              <p className="text-sm text-slate-500">
                {loaded ? `${rows.length} records found` : "Generate a report to view records."}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button onClick={downloadCSV} disabled={!rows.length}
                className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-40">
                <Download className="mr-1 inline h-4 w-4" /> CSV
              </button>
              <button onClick={downloadExcel} disabled={!rows.length}
                className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-40">
                <Download className="mr-1 inline h-4 w-4" /> Excel
              </button>
              <button onClick={downloadPDF} disabled={!rows.length}
                className="rounded-lg border px-3 py-2 text-sm font-medium disabled:opacity-40">
                <Printer className="mr-1 inline h-4 w-4" /> PDF
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            {rows.length ? (
              <table className="min-w-full text-left text-sm">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    {columns.map((column) => (
                      <th key={column} className="whitespace-nowrap px-4 py-3 font-semibold">
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row, index) => (
                    <tr key={index} className="hover:bg-slate-50">
                      {columns.map((column) => (
                        <td key={column} className="max-w-xs whitespace-nowrap px-4 py-3 text-slate-700">
                          {row[column] === null || row[column] === undefined
                            ? "—"
                            : typeof row[column] === "object"
                              ? JSON.stringify(row[column])
                              : String(row[column])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-12 text-center text-sm text-slate-500">
                {loaded ? "No records found for the selected filters." : "Select a report and click Generate Report."}
              </div>
            )}
          </div>
        </section>

        <p className="text-xs text-slate-500">
          Managing Director access is read-only. Financial values retain their original currencies and are not combined across currencies.
        </p>
      </div>
    </div>
  );
}
