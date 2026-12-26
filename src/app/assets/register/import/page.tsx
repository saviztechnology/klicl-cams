
"use client";

import { useEffect, useMemo, useState } from "react";
import ExcelJS from "exceljs";
import {
  ArrowLeft,
  Download,
  FileSpreadsheet,
  Upload,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Send,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";

type Category = {
  id: string;
  name: string;
  code: string;
};

type Sublocation = {
  id: string;
  name: string;
  code: string;
};

type Location = {
  id: string;
  name: string;
  code: string;
  children: Sublocation[];
};

type Department = {
  id: string;
  name: string;
};

type TrackingMethod = "INDIVIDUAL" | "QUANTITY";

type ImportItem = {
  rowNumber: number;
  name: string;
  categoryCode: string;
  mainLocation: string;
  sublocation: string;
  department: string;
  serialNumber: string;
  manufacturer: string;
  model: string;
  description: string;
  condition: string;
  purchaseDate: string;
  purchasePrice: number | null;
  currency: string;
  warrantyUntil: string;
  trackingMethod: TrackingMethod;
  quantity: number;
  assignedToName: string;
  assignedToEmployeeNo: string;
  categoryId: string;
  locationId: string;
  departmentId: string | null;
  errors: string[];
};

const HEADERS = [
  "Asset Name",
  "Category Code",
  "Main Location",
  "Sublocation",
  "Department",
  "Serial Number",
  "Manufacturer",
  "Model",
  "Description",
  "Condition",
  "Purchase Date",
  "Purchase Price",
  "Currency",
  "Warranty Until",
  "Tracking Method",
  "Quantity",
  "Employee Name",
  "Employee Number",
];

const REQUIRED_HEADERS = HEADERS.slice(0, 14);

const VALID_CONDITIONS = ["NEW", "GOOD", "FAIR", "POOR", "DAMAGED"];
const OPTIONAL_SERIAL_CATEGORIES = ["FUR", "PROD"];
const VALID_TRACKING_METHODS = ["INDIVIDUAL", "QUANTITY"];

function textValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value).trim();
}

function normalize(value: unknown): string {
  return textValue(value).toLowerCase();
}

function getExcelCellValue(value: unknown): unknown {
  if (value === null || value === undefined) return "";

  if (value instanceof Date || typeof value !== "object") {
    return value;
  }

  const cell = value as {
    result?: unknown;
    text?: string;
    richText?: { text: string }[];
    hyperlink?: string;
  };

  if ("result" in cell) return cell.result ?? "";
  if (cell.richText) {
    return cell.richText.map((part) => part.text).join("");
  }
  if (cell.text !== undefined) return cell.text;
  if (cell.hyperlink) return cell.text || cell.hyperlink;

  return "";
}

function excelDate(value: unknown): string {
  if (!value) return "";

  let date: Date | null = null;

  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "number") {
    // Excel's 1900 date system.
    const excelEpoch = Date.UTC(1899, 11, 30);
    const parsed = new Date(
      excelEpoch + Math.floor(value) * 86400000
    );

    date = new Date(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate()
    );
  } else {
    const parsed = new Date(String(value));

    if (!Number.isNaN(parsed.getTime())) {
      date = parsed;
    }
  }

  if (!date || Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export default function AssetExcelImportPage() {
  const router = useRouter();

  const [categories, setCategories] = useState<Category[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [loadingData, setLoadingData] = useState(true);
  const [readingFile, setReadingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [items, setItems] = useState<ImportItem[]>([]);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadData() {
      try {
        const response = await fetch("/api/asset-registration");
        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Failed to load registration data."
          );
        }

        setCategories(data.categories || []);
        setLocations(data.locations || []);
        setDepartments(data.departments || []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load registration data."
        );
      } finally {
        setLoadingData(false);
      }
    }

    loadData();
  }, []);

  async function downloadTemplate() {
    try {
      const workbook = new ExcelJS.Workbook();

      const exampleRows = [
        HEADERS,
        [
          "HP ProBook Laptop",
          "ICT",
          "ADMINISTRATION BLOCK",
          "MD'S OFFICE",
          "ICT",
          "SN123456",
          "HP",
          "ProBook 450",
          "Office laptop",
          "GOOD",
          "2026-01-15",
          1500000,
          "TZS",
          "2027-01-15",
          "INDIVIDUAL",
          1,
          "John Michael",
          "KLICL001",
        ],
        [
          "Office Chairs",
          "FUR",
          "ADMINISTRATION BLOCK",
          "MD'S OFFICE",
          "ADMINISTRATION",
          "",
          "Generic",
          "Executive Chair",
          "Office furniture",
          "GOOD",
          "2026-01-15",
          250000,
          "TZS",
          "",
          "QUANTITY",
          10,
          "",
          "",
        ],
      ];

      const assetsSheet = workbook.addWorksheet("Assets");

      assetsSheet.addRows(exampleRows);
      assetsSheet.columns = HEADERS.map(() => ({
        width: 22,
      }));

      const instructions = [
        ["KLICL CAMS - ASSET IMPORT TEMPLATE"],
        [""],
        ["IMPORTANT INSTRUCTIONS"],
        ["1. Replace the example rows with your actual asset information."],
        ["2. Do not change the existing column headings."],
        ["3. The first 14 columns are required in the Excel template."],
        ["4. The last four columns are optional for older Excel templates."],
        ["5. Category Code must match an assigned category code."],
        ["6. Main Location and Sublocation must match system names."],
        ["7. Serial Number is optional for FUR and PROD in INDIVIDUAL mode."],
        ["8. Serial Number is required for other INDIVIDUAL categories."],
        ["9. QUANTITY assets must not have a Serial Number."],
        ["10. Tracking Method must be INDIVIDUAL or QUANTITY."],
        ["11. If Tracking Method is blank, the system uses INDIVIDUAL."],
        ["12. Quantity must be a whole number greater than zero."],
        ["13. If Quantity is blank, the system uses 1."],
        ["14. Employee Name and Employee Number are optional."],
        ["15. You can provide Employee Name only, Number only, or both."],
        ["16. Condition must be NEW, GOOD, FAIR, POOR or DAMAGED."],
        ["17. Purchase Price must be a number without currency symbols."],
        ["18. Department is optional."],
        ["19. Do not create or type Asset Codes. The system generates them."],
        [""],
        ["Submitted records will require Head Custodian approval."],
      ];

      const instructionsSheet = workbook.addWorksheet("Instructions");
      instructionsSheet.addRows(instructions);
      instructionsSheet.getColumn(1).width = 110;

      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([new Uint8Array(buffer)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = "KLICL_CAMS_Asset_Import_Template.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to generate the Excel template."
      );
    }
  }

  async function handleFileUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    setError("");
    setMessage("");
    setItems([]);
    setFileName(file.name);
    setReadingFile(true);

    try {
      if (!file.name.toLowerCase().endsWith(".xlsx")) {
        throw new Error(
          "Please upload an .xlsx workbook. Legacy .xls files are not supported."
        );
      }

      const buffer = await file.arrayBuffer();

      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer);

      const sheet = workbook.worksheets[0];

      if (!sheet) {
        throw new Error("The uploaded workbook has no worksheet.");
      }

      const rows: unknown[][] = [];

      sheet.eachRow({ includeEmpty: true }, (row) => {
        const values = Array.from(
          { length: sheet.columnCount },
          (_, index) =>
            getExcelCellValue(row.getCell(index + 1).value)
        );

        rows[row.number - 1] = values;
      });

      if (rows.length < 2) {
        throw new Error(
          "The Excel file has no asset rows. Add data below the headings."
        );
      }

      const uploadedHeaders = (rows[0] || []).map((value) =>
        textValue(value)
      );

      const missingHeaders = REQUIRED_HEADERS.filter(
        (header) => !uploadedHeaders.includes(header)
      );

      if (missingHeaders.length > 0) {
        throw new Error(
          `Missing Excel columns: ${missingHeaders.join(", ")}`
        );
      }

      const columnIndex = new Map(
        uploadedHeaders.map((header, index) => [header, index])
      );

      const getCell = (row: unknown[], header: string): unknown => {
        const index = columnIndex.get(header);
        return index === undefined ? "" : row[index];
      };

      const parsedItems: ImportItem[] = rows
        .slice(1)
        .map((row, index) => {
          const name = textValue(getCell(row, "Asset Name"));

          const categoryCode = textValue(
            getCell(row, "Category Code")
          ).toUpperCase();

          const mainLocation = textValue(
            getCell(row, "Main Location")
          );

          const sublocation = textValue(
            getCell(row, "Sublocation")
          );

          const department = textValue(
            getCell(row, "Department")
          );

          const serialNumber = textValue(
            getCell(row, "Serial Number")
          );

          const manufacturer = textValue(
            getCell(row, "Manufacturer")
          );

          const model = textValue(getCell(row, "Model"));

          const description = textValue(
            getCell(row, "Description")
          );

          const condition =
            textValue(getCell(row, "Condition")).toUpperCase() ||
            "GOOD";

          const purchaseDate = excelDate(
            getCell(row, "Purchase Date")
          );

          const warrantyUntil = excelDate(
            getCell(row, "Warranty Until")
          );

          const rawPrice = getCell(row, "Purchase Price");

          const purchasePrice =
            rawPrice === "" || rawPrice === null ||
            rawPrice === undefined
              ? null
              : Number(rawPrice);

          const currency =
            textValue(getCell(row, "Currency")).toUpperCase() ||
            "TZS";

          const rawTrackingMethod = textValue(
            getCell(row, "Tracking Method")
          ).toUpperCase();

          const trackingMethod: TrackingMethod =
            (rawTrackingMethod || "INDIVIDUAL") as TrackingMethod;

          const rawQuantity = getCell(row, "Quantity");

          const quantity =
            rawQuantity === "" || rawQuantity === null ||
            rawQuantity === undefined
              ? 1
              : Number(rawQuantity);

          const assignedToName = textValue(
            getCell(row, "Employee Name")
          );

          const assignedToEmployeeNo = textValue(
            getCell(row, "Employee Number")
          );

          const errors: string[] = [];

          const category = categories.find(
            (entry) => entry.code.toUpperCase() === categoryCode
          );

          if (!name) {
            errors.push("Asset Name is required.");
          }

          if (!category) {
            errors.push(
              `Category Code '${categoryCode || "(blank)"}' is invalid or not assigned to you.`
            );
          }

          const main = locations.find(
            (entry) =>
              normalize(entry.name) === normalize(mainLocation) ||
              normalize(entry.code) === normalize(mainLocation)
          );

          if (!main) {
            errors.push(
              `Main Location '${mainLocation || "(blank)"}' was not found.`
            );
          }

          const sub = main?.children.find(
            (entry) =>
              normalize(entry.name) === normalize(sublocation) ||
              normalize(entry.code) === normalize(sublocation)
          );

          if (!sub) {
            errors.push(
              `Sublocation '${sublocation || "(blank)"}' was not found under the selected Main Location.`
            );
          }

          const selectedDepartment = department
            ? departments.find(
                (entry) =>
                  normalize(entry.name) === normalize(department)
              )
            : null;

          if (department && !selectedDepartment) {
            errors.push(
              `Department '${department}' was not found.`
            );
          }

          if (!VALID_TRACKING_METHODS.includes(trackingMethod)) {
            errors.push(
              "Tracking Method must be INDIVIDUAL or QUANTITY."
            );
          }

          if (!Number.isInteger(quantity) || quantity <= 0) {
            errors.push(
              "Quantity must be a whole number greater than zero."
            );
          }

          if (
            trackingMethod === "INDIVIDUAL" &&
            quantity !== 1
          ) {
            errors.push(
              "INDIVIDUAL tracking requires Quantity to be 1."
            );
          }

          if (
            trackingMethod === "QUANTITY" &&
            serialNumber
          ) {
            errors.push(
              "Serial Number must be blank for QUANTITY assets."
            );
          }

          if (
            trackingMethod === "INDIVIDUAL" &&
            category &&
            !OPTIONAL_SERIAL_CATEGORIES.includes(category.code) &&
            !serialNumber
          ) {
            errors.push(
              "Serial Number is required for this category."
            );
          }

          if (!VALID_CONDITIONS.includes(condition)) {
            errors.push(
              "Condition must be NEW, GOOD, FAIR, POOR or DAMAGED."
            );
          }

          if (
            rawPrice !== "" &&
            rawPrice !== null &&
            rawPrice !== undefined &&
            (!Number.isFinite(purchasePrice) ||
              (purchasePrice !== null && purchasePrice < 0))
          ) {
            errors.push(
              "Purchase Price must be a valid non-negative number."
            );
          }

          if (
            getCell(row, "Purchase Date") &&
            !purchaseDate
          ) {
            errors.push("Purchase Date is invalid.");
          }

          if (
            getCell(row, "Warranty Until") &&
            !warrantyUntil
          ) {
            errors.push("Warranty Until date is invalid.");
          }

          return {
            rowNumber: index + 2,
            name,
            categoryCode,
            mainLocation,
            sublocation,
            department,
            serialNumber,
            manufacturer,
            model,
            description,
            condition,
            purchaseDate,
            purchasePrice,
            currency,
            warrantyUntil,
            trackingMethod,
            quantity,
            assignedToName,
            assignedToEmployeeNo,
            categoryId: category?.id || "",
            locationId: sub?.id || "",
            departmentId: selectedDepartment?.id || null,
            errors,
          };
        })
        .filter((item) =>
          [
            item.name,
            item.categoryCode,
            item.mainLocation,
            item.sublocation,
            item.serialNumber,
            item.manufacturer,
            item.model,
            item.description,
            item.department,
            item.assignedToName,
            item.assignedToEmployeeNo,
          ].some(Boolean)
        );

      if (parsedItems.length === 0) {
        throw new Error(
          "No asset data rows were found in the workbook."
        );
      }

      // Check duplicate serial numbers inside this workbook.
      const serialRows = new Map<string, number[]>();

      parsedItems.forEach((item) => {
        if (!item.serialNumber) return;

        const key = normalize(item.serialNumber);
        const existing = serialRows.get(key) || [];

        existing.push(item.rowNumber);
        serialRows.set(key, existing);
      });

      parsedItems.forEach((item) => {
        if (!item.serialNumber) return;

        const duplicateRows = serialRows.get(
          normalize(item.serialNumber)
        );

        if (duplicateRows && duplicateRows.length > 1) {
          item.errors.push(
            `Duplicate Serial Number in Excel rows: ${duplicateRows.join(", ")}.`
          );
        }
      });

      setItems(parsedItems);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to read the Excel workbook."
      );
    } finally {
      setReadingFile(false);
      event.target.value = "";
    }
  }

  const invalidCount = useMemo(
    () => items.filter((item) => item.errors.length > 0).length,
    [items]
  );

  const validCount = items.length - invalidCount;

  async function submitImport() {
    setError("");
    setMessage("");

    if (items.length === 0) {
      setError("Upload an Excel workbook first.");
      return;
    }

    if (invalidCount > 0) {
      setError(
        "Please correct all validation errors before submitting the batch."
      );
      return;
    }

    setSubmitting(true);

    let successfulCount = 0;
    const BATCH_SIZE = 100;

    try {
      const payloadItems = items.map((item) => ({
        name: item.name,
        categoryId: item.categoryId,
        locationId: item.locationId,
        departmentId: item.departmentId,
        manufacturer: item.manufacturer || null,
        model: item.model || null,
        serialNumber: item.serialNumber || null,
        description: item.description || null,
        condition: item.condition,
        currency: item.currency,
        purchasePrice: item.purchasePrice,
        purchaseDate: item.purchaseDate || null,
        warrantyUntil: item.warrantyUntil || null,
        trackingMethod: item.trackingMethod,
        quantity: item.quantity,
        assignedToName: item.assignedToName || null,
        assignedToEmployeeNo:
          item.assignedToEmployeeNo || null,
        assignedToEmployeeId: null,
      }));

      const totalBatches = Math.ceil(
        payloadItems.length / BATCH_SIZE
      );

      for (
        let batchIndex = 0;
        batchIndex < totalBatches;
        batchIndex++
      ) {
        const start = batchIndex * BATCH_SIZE;

        const batchItems = payloadItems.slice(
          start,
          start + BATCH_SIZE
        );

        const currentBatch = batchIndex + 1;

        setMessage(
          `Submitting batch ${currentBatch} of ${totalBatches}...`
        );

        const response = await fetch("/api/asset-registration", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            items: batchItems,
          }),
        });

        const data = await response.json().catch(() => null);

        if (!response.ok || !data?.success) {
          throw new Error(
            data?.message ||
              `Batch ${currentBatch} of ${totalBatches} failed.`
          );
        }

        successfulCount += batchItems.length;

        setItems(items.slice(successfulCount));
      }

      setMessage(
        `Successfully submitted all ${successfulCount} asset registration requests in ${totalBatches} batch(es) for Head Custodian approval.`
      );

      setItems([]);
      setFileName("");
    } catch (err) {
      const remainingItems = items.slice(successfulCount);

      setItems(remainingItems);

      const errorMessage =
        err instanceof Error
          ? err.message
          : "Failed to submit the Excel batch.";

      if (successfulCount > 0) {
        setError(
          `${successfulCount} assets were submitted successfully. The remaining ${remainingItems.length} assets were NOT submitted. ${errorMessage} You can submit the remaining assets after checking the batch history.`
        );
      } else {
        setError(errorMessage);
      }

      setMessage("");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f1eb] p-4 md:p-8">
      <div className="mx-auto max-w-7xl">
        <button
          type="button"
          onClick={() => router.push("/assets/register")}
          className="mb-6 flex items-center gap-2 text-sm font-semibold text-[#6b4a32] hover:text-[#241812]"
        >
          <ArrowLeft size={18} />
          Back to Asset Registration
        </button>

        <div className="mb-7">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-[#8a5a35]">
            <FileSpreadsheet size={18} />
            Asset Management
          </div>

          <h1 className="text-3xl font-bold text-[#241812]">
            Excel Bulk Import
          </h1>

          <p className="mt-2 text-sm text-gray-600">
            Upload multiple individual or quantity-based assets using
            the KLICL CAMS Excel template.
          </p>
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {message && (
          <div className="mb-5 flex items-start gap-3 border border-green-200 bg-green-50 p-4 text-sm text-green-800">
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Batch submitted successfully</p>
              <p className="mt-1">{message}</p>
            </div>
          </div>
        )}

        <section className="mb-6 grid gap-5 md:grid-cols-2">
          <div className="border border-[#e5dcd2] bg-white p-6">
            <div className="mb-3 flex items-center gap-3">
              <Download className="text-[#8a5a35]" size={24} />
              <h2 className="font-bold text-[#241812]">
                01. Download Template
              </h2>
            </div>

            <p className="mb-5 text-sm leading-6 text-gray-600">
              Download the workbook and fill in the asset information.
              Keep the column headings unchanged.
            </p>

            <button
              type="button"
              onClick={downloadTemplate}
              disabled={loadingData || categories.length === 0}
              className="flex items-center gap-2 bg-[#241812] px-5 py-3 text-sm font-bold text-white hover:bg-[#8a5a35] disabled:opacity-50"
            >
              <Download size={17} />
              Download Excel Template
            </button>
          </div>

          <div className="border border-[#e5dcd2] bg-white p-6">
            <div className="mb-3 flex items-center gap-3">
              <Upload className="text-[#8a5a35]" size={24} />
              <h2 className="font-bold text-[#241812]">
                02. Upload Completed Workbook
              </h2>
            </div>

            <p className="mb-5 text-sm leading-6 text-gray-600">
              Select a completed .xlsx workbook. The system validates
              every asset row before submission.
            </p>

            <label className="flex cursor-pointer items-center justify-center gap-2 border border-[#8a5a35] px-5 py-3 text-sm font-bold text-[#6b4a32] hover:bg-[#faf8f5]">
              {readingFile ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <Upload size={18} />
              )}

              {readingFile ? "Reading Workbook..." : "Choose Excel File"}

              <input
                type="file"
                accept=".xlsx"
                onChange={handleFileUpload}
                disabled={loadingData || readingFile || submitting}
                className="hidden"
              />
            </label>

            {fileName && (
              <p className="mt-3 break-all text-xs text-gray-500">
                Selected file: {fileName}
              </p>
            )}
          </div>
        </section>

        <section className="mb-6 border border-[#e5dcd2] bg-white p-6">
          <h2 className="mb-3 font-bold text-[#241812]">
            Import Rules
          </h2>

          <div className="grid gap-3 text-sm text-gray-600 md:grid-cols-2">
            <p>• Asset Code is generated automatically.</p>
            <p>• Main Location and Sublocation are required.</p>
            <p>• INDIVIDUAL and QUANTITY tracking are supported.</p>
            <p>• INDIVIDUAL tracking requires Quantity = 1.</p>
            <p>• QUANTITY assets must not have Serial Numbers.</p>
            <p>• FUR and PROD may omit Serial Number in INDIVIDUAL mode.</p>
            <p>• Employee Name and Number are optional.</p>
            <p>• Quantity must be a whole number greater than zero.</p>
            <p>• Duplicate Serial Numbers within the workbook are rejected.</p>
            <p>• Every submitted row requires Head Custodian approval.</p>
          </div>

          <p className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500">
            Older Excel templates remain supported. Missing Tracking Method
            defaults to INDIVIDUAL and missing Quantity defaults to 1.
          </p>
        </section>

        {loadingData ? (
          <div className="flex min-h-40 items-center justify-center gap-3 bg-white text-gray-600">
            <Loader2 className="animate-spin" />
            Loading registration data...
          </div>
        ) : items.length > 0 ? (
          <section className="border border-[#e5dcd2] bg-white">
            <div className="flex flex-col justify-between gap-4 border-b border-gray-200 p-6 md:flex-row md:items-center">
              <div>
                <h2 className="font-bold text-[#241812]">
                  03. Review Import Preview
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Check every row before submitting the batch.
                </p>
              </div>

              <div className="flex flex-wrap gap-3 text-sm">
                <span className="border border-gray-200 px-3 py-2">
                  Total: <strong>{items.length}</strong>
                </span>

                <span className="border border-green-200 bg-green-50 px-3 py-2 text-green-800">
                  Valid: <strong>{validCount}</strong>
                </span>

                <span className="border border-red-200 bg-red-50 px-3 py-2 text-red-700">
                  Errors: <strong>{invalidCount}</strong>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[1600px] border-collapse text-left text-sm">
                <thead className="bg-[#faf8f5] text-xs uppercase text-gray-600">
                  <tr>
                    <th className="p-3">Excel Row</th>
                    <th className="p-3">Asset Name</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Tracking</th>
                    <th className="p-3">Quantity</th>
                    <th className="p-3">Main Location</th>
                    <th className="p-3">Sublocation</th>
                    <th className="p-3">Serial Number</th>
                    <th className="p-3">Employee Name</th>
                    <th className="p-3">Employee Number</th>
                    <th className="p-3">Condition</th>
                    <th className="p-3">Validation</th>
                  </tr>
                </thead>

                <tbody>
                  {items.map((item) => (
                    <tr
                      key={item.rowNumber}
                      className="border-t border-gray-100 align-top"
                    >
                      <td className="p-3">{item.rowNumber}</td>

                      <td className="p-3 font-semibold text-[#241812]">
                        {item.name || "—"}
                      </td>

                      <td className="p-3">{item.categoryCode || "—"}</td>

                      <td className="p-3">{item.trackingMethod}</td>

                      <td className="p-3">{item.quantity}</td>

                      <td className="p-3">{item.mainLocation || "—"}</td>

                      <td className="p-3">{item.sublocation || "—"}</td>

                      <td className="p-3">{item.serialNumber || "—"}</td>

                      <td className="p-3">{item.assignedToName || "—"}</td>

                      <td className="p-3">
                        {item.assignedToEmployeeNo || "—"}
                      </td>

                      <td className="p-3">{item.condition}</td>

                      <td className="p-3">
                        {item.errors.length === 0 ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-green-700">
                            <CheckCircle2 size={15} />
                            Valid
                          </span>
                        ) : (
                          <ul className="list-inside list-disc space-y-1 text-xs text-red-700">
                            {item.errors.map((entry, index) => (
                              <li key={index}>{entry}</li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col justify-between gap-4 border-t border-gray-200 bg-[#faf8f5] p-6 md:flex-row md:items-center">
              <button
                type="button"
                onClick={() => {
                  setItems([]);
                  setFileName("");
                  setError("");
                  setMessage("");
                }}
                disabled={submitting}
                className="flex items-center justify-center gap-2 border border-gray-300 px-5 py-3 text-sm font-semibold text-gray-700 hover:bg-white disabled:opacity-50"
              >
                <Trash2 size={17} />
                Clear Import
              </button>

              <button
                type="button"
                onClick={submitImport}
                disabled={
                  submitting ||
                  readingFile ||
                  invalidCount > 0 ||
                  items.length === 0
                }
                className="flex items-center justify-center gap-2 bg-[#241812] px-7 py-3.5 text-sm font-bold text-white hover:bg-[#8a5a35] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    Submitting Batch...
                  </>
                ) : (
                  <>
                    <Send size={18} />
                    Submit {validCount} Assets for Approval
                  </>
                )}
              </button>
            </div>

            {invalidCount > 0 && (
              <p className="border-t border-red-100 bg-red-50 px-6 py-3 text-xs text-red-700">
                Correct the validation errors in your Excel file and upload
                it again. Submission is disabled while errors exist.
              </p>
            )}
          </section>
        ) : null}
      </div>
    </main>
  );
}
