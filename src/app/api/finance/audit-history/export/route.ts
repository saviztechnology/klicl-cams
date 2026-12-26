
import { NextResponse, connection } from "next/server";
import ExcelJS from "exceljs";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasFinancePermission } from "@/lib/finance-permissions";

const allowedActions = [
  "DEPRECIATION_SAVED",
  "DEPRECIATION_SETTINGS_UPDATED",
];

type MetadataObject = Record<string, unknown>;
type ExcelRow = Record<string, string | number>;

function getMetadata(value: unknown): MetadataObject {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value)
  ) {
    return value as MetadataObject;
  }

  return {};
}

function toExcelValue(value: unknown): string | number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    return value;
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  return value === null || value === undefined
    ? ""
    : String(value);
}

function formatSettingValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "Not specified";
  }

  if (key === "availableForUseDate") {
    const date = new Date(String(value));

    return Number.isNaN(date.getTime())
      ? String(value)
      : date.toLocaleDateString();
  }

  if (key === "usefulLifeMonths") {
    return `${String(value)} months`;
  }

  if (key === "residualValue") {
    const amount = Number(value);

    return Number.isFinite(amount)
      ? amount.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })
      : String(value);
  }

  return String(value).replaceAll("_", " ");
}

function addWorksheet(
  workbook: ExcelJS.Workbook,
  name: string,
  headers: string[],
  rows: ExcelRow[],
  widths: number[]
) {
  const sheet = workbook.addWorksheet(name);

  // Add header row even when there are no records.
  sheet.addRow(headers);

  if (rows.length === 0) {
    sheet.addRow(["No data available"]);

    sheet.getColumn(1).width = 25;

    sheet.getCell("A2").font = {
      italic: true,
      color: { argb: "FF808080" },
    };
  } else {
    rows.forEach((row) => {
      sheet.addRow(
        headers.map((header) => row[header] ?? "")
      );
    });

    // Set column widths.
    headers.forEach((header, index) => {
      const columnNumber = index + 1;
      const values = sheet.getColumn(columnNumber).values;

      const contentWidth = Math.max(
        header.length + 2,
        ...values
          .filter(
            (value): value is string | number =>
              typeof value === "string" ||
              typeof value === "number"
          )
          .map((value) => String(value).length + 2)
      );

      const configuredWidth = widths[index] ?? 18;

      sheet.getColumn(columnNumber).width = Math.min(
        Math.max(configuredWidth, contentWidth),
        45
      );
    });
  }

  // Style header.
  const headerRow = sheet.getRow(1);

  headerRow.font = {
    bold: true,
    color: { argb: "FFFFFFFF" },
  };

  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF49301F" },
  };

  headerRow.alignment = {
    vertical: "middle",
    horizontal: "left",
    wrapText: true,
  };

  headerRow.height = 30;

  // Freeze header row.
  sheet.views = [
    {
      state: "frozen",
      ySplit: 1,
    },
  ];

  // Enable filters when records exist.
  if (rows.length > 0) {
    sheet.autoFilter = {
      from: {
        row: 1,
        column: 1,
      },
      to: {
        row: 1,
        column: headers.length,
      },
    };
  }

  // Apply borders and alignment to data.
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber);

    row.alignment = {
      vertical: "middle",
      wrapText: true,
    };

    row.eachCell((cell) => {
      cell.border = {
        bottom: {
          style: "hair",
          color: { argb: "FFE5E7EB" },
        },
      };
    });
  }

  return sheet;
}

const auditHeaders = [
  "Date & Time",
  "Action",
  "Asset Code",
  "Asset Name",
  "Asset ID",
  "Description",
  "Performed By",
  "Role",
  "Employee Number",
  "Batch Number",
  "Periods Saved",
  "Total Depreciation",
  "Book Value",
  "Currency",
  "Source",
  "Previous Available For Use Date",
  "New Available For Use Date",
  "Previous Useful Life",
  "New Useful Life",
  "Previous Residual Value",
  "New Residual Value",
  "Previous Depreciation Method",
  "New Depreciation Method",
  "Audit Record ID",
];

const auditWidths = [
  24, 32, 18, 35, 28, 45, 25, 25,
  20, 20, 15, 22, 20, 15, 20, 28,
  28, 22, 22, 24, 24, 28, 28, 28,
];

const settingsHeaders = [
  "Date & Time",
  "Asset Code",
  "Asset Name",
  "Asset ID",
  "Performed By",
  "Role",
  "Previous Available For Use Date",
  "New Available For Use Date",
  "Previous Useful Life",
  "New Useful Life",
  "Previous Residual Value",
  "New Residual Value",
  "Previous Depreciation Method",
  "New Depreciation Method",
  "Description",
  "Audit Record ID",
];

const settingsWidths = [
  24, 18, 35, 28, 25, 25, 28, 28,
  22, 22, 24, 24, 28, 28, 45, 28,
];

export async function GET(request: Request) {
  await connection();

  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { error: "Unauthorised. Please log in." },
        { status: 401 }
      );
    }

    if (
      !hasFinancePermission(
        session.user.role,
        "EXPORT_EXCEL"
      )
    ) {
      return NextResponse.json(
        {
          error:
            "You do not have permission to export Finance audit history.",
        },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);

    const entityId = searchParams.get("entityId")?.trim();
    const action = searchParams.get("action")?.trim();

    if (action && !allowedActions.includes(action)) {
      return NextResponse.json(
        { error: "Invalid audit action filter." },
        { status: 400 }
      );
    }

    const where = {
      entity: "Asset",
      action: {
        in: allowedActions,
        ...(action ? { equals: action } : {}),
      },
      ...(entityId ? { entityId } : {}),
    };

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        action: true,
        entity: true,
        entityId: true,
        description: true,
        metadata: true,
        createdAt: true,
        performedByUser: {
          select: {
            fullName: true,
            username: true,
            role: true,
          },
        },
        performedBy: {
          select: {
            fullName: true,
            employeeNo: true,
          },
        },
      },
    });

    // Get asset information for all audit records.
    const assetIds = [
      ...new Set(
        logs
          .map((log) => log.entityId)
          .filter((id): id is string => Boolean(id))
      ),
    ];

    const assets = assetIds.length
      ? await prisma.asset.findMany({
          where: {
            id: {
              in: assetIds,
            },
          },
          select: {
            id: true,
            assetCode: true,
            name: true,
          },
        })
      : [];

    const assetMap = new Map(
      assets.map((asset) => [asset.id, asset])
    );

    // Main audit history worksheet data.
    const auditRows: ExcelRow[] = logs.map((log) => {
      const userName =
        log.performedByUser?.fullName ||
        log.performedBy?.fullName ||
        log.performedByUser?.username ||
        "Unknown user";

      const role =
        log.performedByUser?.role || "Employee";

      const metadata = getMetadata(log.metadata);

      const asset = log.entityId
        ? assetMap.get(log.entityId)
        : null;

      return {
        "Date & Time": log.createdAt.toISOString(),
        Action: log.action.replaceAll("_", " "),
        "Asset Code": asset?.assetCode || "",
        "Asset Name": asset?.name || "",
        "Asset ID": log.entityId || "",
        Description: log.description || "",
        "Performed By": userName,
        Role: role.replaceAll("_", " "),
        "Employee Number":
          log.performedBy?.employeeNo || "",

        "Batch Number": String(metadata.batchNumber ?? ""),
        "Periods Saved": String(
          metadata.periodsSaved ??
            metadata.monthsSaved ??
            ""
        ),
        "Total Depreciation": toExcelValue(
          metadata.totalDepreciation
        ),
        "Book Value": toExcelValue(metadata.bookValue),
        Currency: String(metadata.currency ?? ""),
        Source: String(metadata.source ?? ""),

        "Previous Available For Use Date":
          log.action === "DEPRECIATION_SETTINGS_UPDATED"
            ? formatSettingValue(
                "availableForUseDate",
                getMetadata(metadata.previousSettings)
                  .availableForUseDate
              )
            : "",

        "New Available For Use Date":
          log.action === "DEPRECIATION_SETTINGS_UPDATED"
            ? formatSettingValue(
                "availableForUseDate",
                getMetadata(metadata.newSettings)
                  .availableForUseDate
              )
            : "",

        "Previous Useful Life":
          log.action === "DEPRECIATION_SETTINGS_UPDATED"
            ? formatSettingValue(
                "usefulLifeMonths",
                getMetadata(metadata.previousSettings)
                  .usefulLifeMonths
              )
            : "",

        "New Useful Life":
          log.action === "DEPRECIATION_SETTINGS_UPDATED"
            ? formatSettingValue(
                "usefulLifeMonths",
                getMetadata(metadata.newSettings)
                  .usefulLifeMonths
              )
            : "",

        "Previous Residual Value":
          log.action === "DEPRECIATION_SETTINGS_UPDATED"
            ? formatSettingValue(
                "residualValue",
                getMetadata(metadata.previousSettings)
                  .residualValue
              )
            : "",

        "New Residual Value":
          log.action === "DEPRECIATION_SETTINGS_UPDATED"
            ? formatSettingValue(
                "residualValue",
                getMetadata(metadata.newSettings)
                  .residualValue
              )
            : "",

        "Previous Depreciation Method": String(
          getMetadata(metadata.previousSettings)
            .depreciationMethod ?? ""
        ),

        "New Depreciation Method": String(
          getMetadata(metadata.newSettings)
            .depreciationMethod ?? ""
        ),

        "Audit Record ID": log.id,
      };
    });

    // Separate worksheet for depreciation settings changes.
    const settingsRows: ExcelRow[] = logs
      .filter(
        (log) =>
          log.action === "DEPRECIATION_SETTINGS_UPDATED"
      )
      .map((log) => {
        const metadata = getMetadata(log.metadata);

        const previous = getMetadata(
          metadata.previousSettings
        );

        const next = getMetadata(metadata.newSettings);

        const asset = log.entityId
          ? assetMap.get(log.entityId)
          : null;

        return {
          "Date & Time": log.createdAt.toISOString(),
          "Asset Code": asset?.assetCode || "",
          "Asset Name": asset?.name || "",
          "Asset ID": log.entityId || "",

          "Performed By":
            log.performedByUser?.fullName ||
            log.performedBy?.fullName ||
            log.performedByUser?.username ||
            "Unknown user",

          Role:
            log.performedByUser?.role?.replaceAll("_", " ") ||
            "Employee",

          "Previous Available For Use Date":
            formatSettingValue(
              "availableForUseDate",
              previous.availableForUseDate
            ),

          "New Available For Use Date":
            formatSettingValue(
              "availableForUseDate",
              next.availableForUseDate
            ),

          "Previous Useful Life":
            formatSettingValue(
              "usefulLifeMonths",
              previous.usefulLifeMonths
            ),

          "New Useful Life":
            formatSettingValue(
              "usefulLifeMonths",
              next.usefulLifeMonths
            ),

          "Previous Residual Value":
            formatSettingValue(
              "residualValue",
              previous.residualValue
            ),

          "New Residual Value":
            formatSettingValue(
              "residualValue",
              next.residualValue
            ),

          "Previous Depreciation Method": String(
            previous.depreciationMethod ?? ""
          ),

          "New Depreciation Method": String(
            next.depreciationMethod ?? ""
          ),

          Description: log.description || "",
          "Audit Record ID": log.id,
        };
      });

    // Create Excel workbook.
   const workbook = new ExcelJS.Workbook();

workbook.creator = "KLICL CAMS";
workbook.subject = "Finance Audit History";
workbook.title = "KLICL Finance Audit History";
workbook.created = new Date();
workbook.modified = new Date();

    // Worksheet 1: Audit History.
    addWorksheet(
      workbook,
      "Audit History",
      auditHeaders,
      auditRows,
      auditWidths
    );

    // Worksheet 2: Settings Changes.
    addWorksheet(
      workbook,
      "Settings Changes",
      settingsHeaders,
      settingsRows,
      settingsWidths
    );

    // Generate Excel file.
    const excelBuffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(
      Buffer.from(excelBuffer),
      {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",

          "Content-Disposition":
            'attachment; filename="KLICL-Finance-Audit-History.xlsx"',

          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error(
      "FINANCE_AUDIT_EXPORT_ERROR:",
      error
    );

    return NextResponse.json(
      {
        error: "Failed to export Finance audit history.",
      },
      {
        status: 500,
      }
    );
  }
}
