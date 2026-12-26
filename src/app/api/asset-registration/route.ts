
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { generateAssetCode } from "@/lib/asset-code";
import { hasPermission } from "@/lib/permissions";

const categoryHeadRoles: Record<string, string> = {
  ICT: "HEAD_OF_ICT",
  FUR: "HCAM",
  BLD: "HCAM",
  VEH: "HCAM",
  ELEC: "HEAD_OF_MAINTENANCE_SERVICE",
  MACH: "HEAD_OF_MAINTENANCE_SERVICE",
  PROD: "HEAD_OF_MAINTENANCE_SERVICE",
};

const validConditions = [
  "NEW",
  "GOOD",
  "FAIR",
  "POOR",
  "DAMAGED",
] as const;

type Condition = (typeof validConditions)[number];
type TrackingMethod = "INDIVIDUAL" | "QUANTITY";

type RegistrationItem = {
  name: string;
  categoryId: string;
  locationId: string;
  departmentId: string | null;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  description: string | null;
  currency: string;
  condition: Condition;
  purchasePrice: string | null;
  purchaseDate: Date | null;
  warrantyUntil: Date | null;
  trackingMethod: TrackingMethod;
  quantity: number;

  // Manual employee assignment details.
  assignedToName: string | null;
  assignedToEmployeeNo: string | null;

  // Legacy Employee database compatibility.
  assignedToEmployeeId: string | null;
};

function optionalText(value: unknown): string | null {
  return typeof value === "string" ? value.trim() || null : null;
}

function normalizeItem(value: unknown): RegistrationItem {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("INVALID_ITEM");
  }

  const item = value as Record<string, unknown>;

  const name = typeof item.name === "string" ? item.name.trim() : "";
  const categoryId =
    typeof item.categoryId === "string" ? item.categoryId.trim() : "";
  const locationId =
    typeof item.locationId === "string" ? item.locationId.trim() : "";

  if (!name || !categoryId || !locationId) {
    throw new Error("ASSET_NAME_CATEGORY_AND_LOCATION_REQUIRED");
  }

  const condition =
    typeof item.condition === "string" ? item.condition : "GOOD";

  if (!validConditions.includes(condition as Condition)) {
    throw new Error("INVALID_CONDITION");
  }

  // Support old Excel imports and existing payloads.
  const requestedTrackingMethod =
    item.trackingMethod === undefined || item.trackingMethod === null
      ? "INDIVIDUAL"
      : item.trackingMethod;

  if (
    requestedTrackingMethod !== "INDIVIDUAL" &&
    requestedTrackingMethod !== "QUANTITY"
  ) {
    throw new Error("INVALID_TRACKING_METHOD");
  }

  const trackingMethod: TrackingMethod = requestedTrackingMethod;

  const quantity =
    item.quantity === undefined ||
    item.quantity === null ||
    item.quantity === ""
      ? 1
      : Number(item.quantity);

  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new Error("INVALID_QUANTITY");
  }

  if (trackingMethod === "INDIVIDUAL" && quantity !== 1) {
    throw new Error("INDIVIDUAL_QUANTITY_MUST_BE_ONE");
  }

  const serialNumber = optionalText(item.serialNumber);

  // A quantity-group asset cannot have one serial number representing
  // multiple physical items.
  if (trackingMethod === "QUANTITY" && serialNumber) {
    throw new Error("QUANTITY_ASSET_CANNOT_HAVE_SINGLE_SERIAL");
  }

  let purchasePrice: string | null = null;

  if (
    item.purchasePrice !== undefined &&
    item.purchasePrice !== null &&
    item.purchasePrice !== ""
  ) {
    const price = Number(item.purchasePrice);

    if (!Number.isFinite(price) || price < 0) {
      throw new Error("INVALID_PURCHASE_PRICE");
    }

    purchasePrice = price.toFixed(2);
  }

  const purchaseDate = item.purchaseDate
    ? new Date(String(item.purchaseDate))
    : null;

  const warrantyUntil = item.warrantyUntil
    ? new Date(String(item.warrantyUntil))
    : null;

  if (
    (purchaseDate && Number.isNaN(purchaseDate.getTime())) ||
    (warrantyUntil && Number.isNaN(warrantyUntil.getTime()))
  ) {
    throw new Error("INVALID_DATE");
  }

  return {
    name,
    categoryId,
    locationId,
    departmentId: optionalText(item.departmentId),
    manufacturer: optionalText(item.manufacturer),
    model: optionalText(item.model),
    serialNumber,
    description: optionalText(item.description),
    currency:
      typeof item.currency === "string" && item.currency.trim()
        ? item.currency.trim().toUpperCase()
        : "TZS",
    condition: condition as Condition,
    purchasePrice,
    purchaseDate,
    warrantyUntil,
    trackingMethod,
    quantity,

    // Both manual fields are optional.
    assignedToName: optionalText(item.assignedToName),
    assignedToEmployeeNo: optionalText(item.assignedToEmployeeNo),

    // Retained for backward compatibility.
    assignedToEmployeeId: optionalText(item.assignedToEmployeeId),
  };
}

async function getAuthorizedSubmitter() {
  const session = await auth();

  if (!session?.user?.id) {
    return {
      error: NextResponse.json(
        { success: false, message: "Please login first." },
        { status: 401 }
      ),
      user: null,
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      role: true,
      isActive: true,
      managerId: true,
    },
  });

  if (
    !user ||
    !user.isActive ||
    user.role !== session.user.role ||
    !hasPermission(user.role, "assets:submit_registration")
  ) {
    return {
      error: NextResponse.json(
        { success: false, message: "Your account is not authorized." },
        { status: 403 }
      ),
      user: null,
    };
  }

  return { error: null, user };
}

// GET: Load categories, nested locations and departments.
export async function GET() {
  try {
    const { error, user } = await getAuthorizedSubmitter();

    if (error || !user) return error;

    let categoryWhere: {
      isActive: boolean;
      headCustodianId?: string;
    };

    if (user.role === "SYSTEM_ADMIN") {
      categoryWhere = { isActive: true };
    } else if (user.role === "SUBORDINATE") {
      if (!user.managerId) {
        return NextResponse.json({
          success: true,
          categories: [],
          locations: [],
          departments: [],
          employees: [],
          categoryMessage:
            "Your account has not been assigned to a Head Custodian.",
        });
      }

      categoryWhere = {
        isActive: true,
        headCustodianId: user.managerId,
      };
    } else {
      categoryWhere = {
        isActive: true,
        headCustodianId: user.id,
      };
    }

    const [categories, locations, departments] = await Promise.all([
      prisma.assetCategory.findMany({
        where: categoryWhere,
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          code: true,
        },
      }),

      // Keep main locations and their active sublocations nested.
      prisma.location.findMany({
        where: {
          isActive: true,
          parentId: null,
        },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          code: true,
          children: {
            where: { isActive: true },
            orderBy: { name: "asc" },
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      }),

      prisma.department.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
        },
      }),
    ]);

    let categoryMessage: string | null = null;

    if (categories.length === 0) {
      categoryMessage =
        "No asset categories have been assigned to your account or Head Custodian.";
    }

    return NextResponse.json({
      success: true,
      categories,
      locations,
      departments,

      // Retained as an empty array for older frontend compatibility.
      // New registration uses manually entered employee details.
      employees: [],

      categoryMessage,
    });
  } catch (error) {
    console.error("Asset registration data error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load asset registration data.",
      },
      { status: 500 }
    );
  }
}

// POST: Submit one or multiple asset registration requests.
export async function POST(request: Request) {
  try {
    const { error, user } = await getAuthorizedSubmitter();

    if (error || !user) return error;

    const body = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: "Invalid request data." },
        { status: 400 }
      );
    }

    const payload = body as Record<string, unknown>;

    const rawItems = Array.isArray(payload.items)
      ? payload.items
      : [payload];

    if (rawItems.length === 0 || rawItems.length > 100) {
      return NextResponse.json(
        {
          success: false,
          message: "A batch must contain between 1 and 100 assets.",
        },
        { status: 400 }
      );
    }

    const items = rawItems.map(normalizeItem);

    const serialNumbers = items
      .map((item) => item.serialNumber)
      .filter((value): value is string => Boolean(value));

    if (new Set(serialNumbers).size !== serialNumbers.length) {
      return NextResponse.json(
        {
          success: false,
          message: "The batch contains duplicate serial numbers.",
        },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        // Recheck account authorization inside the transaction.
        const submitter = await tx.user.findUnique({
          where: { id: user.id },
          select: {
            id: true,
            role: true,
            isActive: true,
            managerId: true,
          },
        });

        if (
          !submitter ||
          !submitter.isActive ||
          submitter.role !== user.role ||
          !hasPermission(
            submitter.role,
            "assets:submit_registration"
          )
        ) {
          throw new Error("SUBMITTER_NOT_AUTHORIZED");
        }

        if (
          submitter.role === "SUBORDINATE" &&
          !submitter.managerId
        ) {
          throw new Error("SUBMITTER_HAS_NO_HEAD");
        }

        const categoryIds = [
          ...new Set(items.map((item) => item.categoryId)),
        ];

        const categories = await tx.assetCategory.findMany({
          where: {
            id: { in: categoryIds },
            isActive: true,
          },
          select: {
            id: true,
            code: true,
            headCustodianId: true,
          },
        });

        if (categories.length !== categoryIds.length) {
          throw new Error("CATEGORY_NOT_FOUND");
        }

        // Verify category ownership and assigned Head Custodian.
        for (const category of categories) {
          const expectedHeadRole = categoryHeadRoles[category.code];

          if (!expectedHeadRole || !category.headCustodianId) {
            throw new Error("CATEGORY_HEAD_NOT_CONFIGURED");
          }

          if (
            submitter.role !== "SYSTEM_ADMIN" &&
            submitter.role === "SUBORDINATE" &&
            category.headCustodianId !== submitter.managerId
          ) {
            throw new Error("CATEGORY_NOT_ASSIGNED_TO_YOUR_HEAD");
          }

          if (
            submitter.role !== "SYSTEM_ADMIN" &&
            submitter.role !== "SUBORDINATE" &&
            category.headCustodianId !== submitter.id
          ) {
            throw new Error("CATEGORY_NOT_ASSIGNED_TO_YOU");
          }

          const head = await tx.user.findUnique({
            where: { id: category.headCustodianId },
            select: {
              id: true,
              role: true,
              isActive: true,
            },
          });

          if (
            !head ||
            !head.isActive ||
            head.role !== expectedHeadRole
          ) {
            throw new Error("CATEGORY_HEAD_INVALID");
          }
        }

        // Validate active sublocations and their active parent locations.
        const locationIds = [
          ...new Set(items.map((item) => item.locationId)),
        ];

        const locations = await tx.location.findMany({
          where: {
            id: { in: locationIds },
            isActive: true,
          },
          select: {
            id: true,
            parentId: true,
            parent: {
              select: {
                id: true,
                isActive: true,
              },
            },
          },
        });

        if (locations.length !== locationIds.length) {
          throw new Error("LOCATION_NOT_FOUND");
        }

        for (const location of locations) {
          if (!location.parentId || !location.parent?.isActive) {
            throw new Error("LOCATION_MUST_BE_ACTIVE_SUBLOCATION");
          }
        }

        // Validate departments.
        const departmentIds = [
          ...new Set(
            items
              .map((item) => item.departmentId)
              .filter((value): value is string => Boolean(value))
          ),
        ];

        if (departmentIds.length > 0) {
          const departments = await tx.department.findMany({
            where: { id: { in: departmentIds } },
            select: { id: true },
          });

          if (departments.length !== departmentIds.length) {
            throw new Error("DEPARTMENT_NOT_FOUND");
          }
        }

        // Validate legacy Employee database references only.
        // Manual employee names and numbers need no Employee DB lookup.
        const employeeIds = [
          ...new Set(
            items
              .map((item) => item.assignedToEmployeeId)
              .filter((value): value is string => Boolean(value))
          ),
        ];

        if (employeeIds.length > 0) {
          const employees = await tx.employee.findMany({
            where: {
              id: { in: employeeIds },
              isActive: true,
            },
            select: {
              id: true,
            },
          });

          if (employees.length !== employeeIds.length) {
            throw new Error("EMPLOYEE_NOT_FOUND_OR_INACTIVE");
          }
        }

        // Check duplicate serial numbers in assets and pending requests.
        if (serialNumbers.length > 0) {
          const [existingAssets, existingRequests] =
            await Promise.all([
              tx.asset.findMany({
                where: {
                  serialNumber: { in: serialNumbers },
                },
                select: {
                  serialNumber: true,
                },
              }),

              tx.assetRegistrationRequest.findMany({
                where: {
                  serialNumber: { in: serialNumbers },
                  approvalStatus: "PENDING",
                },
                select: {
                  serialNumber: true,
                },
              }),
            ]);

          if (
            existingAssets.length > 0 ||
            existingRequests.length > 0
          ) {
            throw new Error("DUPLICATE_SERIAL_NUMBER");
          }
        }

        const batch = await tx.assetRegistrationBatch.create({
          data: {
            submittedById: submitter.id,
          },
          select: {
            id: true,
            submittedAt: true,
          },
        });

        const createdRequests = [];

        for (const item of items) {
          const proposedAssetCode = await generateAssetCode(
            tx,
            item.categoryId,
            item.locationId
          );

          const created =
            await tx.assetRegistrationRequest.create({
              data: {
                batchId: batch.id,
                proposedAssetCode,
                name: item.name,
                description: item.description,
                manufacturer: item.manufacturer,
                model: item.model,
                serialNumber: item.serialNumber,
                purchaseDate: item.purchaseDate,
                purchasePrice: item.purchasePrice,
                currency: item.currency,
                warrantyUntil: item.warrantyUntil,
                condition: item.condition,
                categoryId: item.categoryId,
                departmentId: item.departmentId,
                locationId: item.locationId,

                // Tracking information.
                trackingMethod: item.trackingMethod,
                quantity: item.quantity,

                // Manual employee assignment details.
                // These are stored on the request and applied
                // to AssetAssignment only after approval.
                assignedToName: item.assignedToName,
                assignedToEmployeeNo: item.assignedToEmployeeNo,

                // Legacy compatibility.
                assignedToEmployeeId: item.assignedToEmployeeId,

                submittedById: submitter.id,
                approvalStatus: "PENDING",
              },
              select: {
                id: true,
                proposedAssetCode: true,
                name: true,
                categoryId: true,
                trackingMethod: true,
                quantity: true,
                assignedToName: true,
                assignedToEmployeeNo: true,
                assignedToEmployeeId: true,
                approvalStatus: true,
                submittedAt: true,
              },
            });

          createdRequests.push(created);
        }

        await tx.auditLog.create({
          data: {
            action: "ASSET_REGISTRATION_BATCH_SUBMITTED",
            entity: "AssetRegistrationBatch",
            entityId: batch.id,
            description: `Submitted a batch containing ${createdRequests.length} asset registration requests.`,
            performedByUserId: submitter.id,
          },
        });

        return {
          batch,
          requests: createdRequests,
        };
      },
      {
        maxWait: 10000,
        timeout: 60000,
      }
    );

    return NextResponse.json(
      {
        success: true,
        message: `${result.requests.length} asset registration request(s) submitted successfully.`,
        batch: result.batch,
        requests: result.requests,
        totalItems: result.requests.length,
      },
      { status: 201 }
    );
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "UNKNOWN_ERROR";

    const messages: Record<string, string> = {
      INVALID_ITEM:
        "One of the submitted asset records is invalid.",

      ASSET_NAME_CATEGORY_AND_LOCATION_REQUIRED:
        "Every asset must have a name, category and location.",

      INVALID_CONDITION:
        "One of the asset conditions is invalid.",

      INVALID_TRACKING_METHOD:
        "The selected asset tracking method is invalid.",

      INVALID_QUANTITY:
        "Quantity must be a valid whole number greater than zero.",

      INDIVIDUAL_QUANTITY_MUST_BE_ONE:
        "An individually tracked asset must have a quantity of 1.",

      QUANTITY_ASSET_CANNOT_HAVE_SINGLE_SERIAL:
        "A quantity-tracked asset cannot have one serial number for the entire group.",

      INVALID_PURCHASE_PRICE:
        "Purchase price must be a valid non-negative number.",

      INVALID_DATE:
        "One of the purchase or warranty dates is invalid.",

      SUBMITTER_NOT_AUTHORIZED:
        "Your account is not authorized to submit requests.",

      SUBMITTER_HAS_NO_HEAD:
        "Your account has not been assigned to a Head Custodian.",

      CATEGORY_NOT_FOUND:
        "One or more selected categories were not found or are inactive.",

      CATEGORY_HEAD_NOT_CONFIGURED:
        "One or more categories have not been assigned to a Head Custodian.",

      CATEGORY_NOT_ASSIGNED_TO_YOUR_HEAD:
        "You cannot register assets under a category managed by another Head Custodian.",

      CATEGORY_NOT_ASSIGNED_TO_YOU:
        "You can only register assets under your assigned categories.",

      CATEGORY_HEAD_INVALID:
        "The assigned Head Custodian account is invalid or inactive.",

      LOCATION_NOT_FOUND:
        "One or more selected locations were not found or are inactive.",

      LOCATION_MUST_BE_ACTIVE_SUBLOCATION:
        "Every asset must be assigned to a sublocation under an active main location.",

      DEPARTMENT_NOT_FOUND:
        "One or more selected departments were not found.",

      EMPLOYEE_NOT_FOUND_OR_INACTIVE:
        "One or more legacy employee records were not found or are inactive.",

      DUPLICATE_SERIAL_NUMBER:
        "A serial number in this batch already exists in a registered asset or pending request.",
    };

    if (messages[errorMessage]) {
      const status =
        errorMessage === "CATEGORY_HEAD_NOT_CONFIGURED" ||
        errorMessage === "CATEGORY_HEAD_INVALID"
          ? 409
          : 400;

      return NextResponse.json(
        {
          success: false,
          message: messages[errorMessage],
        },
        { status }
      );
    }

    console.error(
      "Asset registration batch submission error:",
      error
    );

    return NextResponse.json(
      {
        success: false,
        message: "Failed to submit asset registration batch.",
      },
      { status: 500 }
    );
  }
}
