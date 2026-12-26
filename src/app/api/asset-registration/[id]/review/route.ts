
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";

type ReviewAction = "APPROVE" | "REJECT" | "RETURN";

const categoryHeadRoles: Record<string, string> = {
  ICT: "HEAD_OF_ICT",
  FUR: "HCAM",
  BLD: "HCAM",
  VEH: "HCAM",
  ELEC: "HEAD_OF_MAINTENANCE_SERVICE",
  MACH: "HEAD_OF_MAINTENANCE_SERVICE",
  PROD: "HEAD_OF_MAINTENANCE_SERVICE",
};

const optionalSerialCategories = ["FUR", "PROD"];
const MAX_REVIEW_NOTES_LENGTH = 2000;

function isPrismaError(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

function getErrorResponse(errorMessage: string) {
  const errors: Record<string, { message: string; status: number }> = {
    REVIEWER_INVALID: {
      message: "Your account is inactive or invalid.",
      status: 403,
    },
    REVIEWER_NOT_AUTHORIZED: {
      message: "You are not authorized to review asset registrations.",
      status: 403,
    },
    REQUEST_NOT_FOUND: {
      message: "Asset registration request was not found.",
      status: 404,
    },
    SELF_APPROVAL_NOT_ALLOWED: {
      message: "You cannot review your own submission.",
      status: 403,
    },
    REQUEST_ALREADY_REVIEWED: {
      message: "This request has already been reviewed.",
      status: 409,
    },
    NOT_RESPONSIBLE_HEAD: {
      message:
        "You are not the responsible Head Custodian for this category.",
      status: 403,
    },
    CATEGORY_INACTIVE: {
      message: "This asset category is inactive.",
      status: 400,
    },
    ASSET_CODE_MISSING: {
      message: "This request has no generated Asset Code.",
      status: 400,
    },
    ASSET_CODE_INVALID: {
      message:
        "The Asset Code format is invalid or does not match the asset category.",
      status: 400,
    },
    ASSET_CODE_DUPLICATE: {
      message:
        "This Asset Code already exists or is used by another pending request.",
      status: 409,
    },
    SERIAL_REQUIRED: {
      message: "Serial Number is required for this asset category.",
      status: 400,
    },
    SERIAL_DUPLICATE_ASSET: {
      message:
        "This Serial Number already belongs to another registered asset.",
      status: 409,
    },
    SERIAL_DUPLICATE_REQUEST: {
      message:
        "Another pending registration already uses this Serial Number.",
      status: 409,
    },
    REVIEW_NOTES_REQUIRED: {
      message: "Review notes are required for rejection or return.",
      status: 400,
    },
    REVIEW_NOTES_TOO_LONG: {
      message: `Review notes cannot exceed ${MAX_REVIEW_NOTES_LENGTH} characters.`,
      status: 400,
    },
    INVALID_ACTION: {
      message: "Invalid review action.",
      status: 400,
    },
    ASSIGNEE_INVALID: {
      message: "The selected employee is inactive or no longer exists.",
      status: 400,
    },
  };

  return errors[errorMessage] || null;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Authenticate user.
    const session = await auth();

    if (!session?.user?.id || !session.user.role) {
      return NextResponse.json(
        { success: false, message: "Please login first." },
        { status: 401 }
      );
    }

    const sessionRole = session.user.role;

    // 2. Reviewer authorization.
    const allowedReviewerRoles = [
      "HEAD_OF_ICT",
      "HCAM",
      "HEAD_OF_MAINTENANCE_SERVICE",
    ];

    if (
      !allowedReviewerRoles.includes(sessionRole) ||
      !hasPermission(sessionRole, "assets:review_registration")
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "You are not authorized to review asset requests.",
        },
        { status: 403 }
      );
    }

    // 3. Registration request ID.
    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        {
          success: false,
          message: "Registration request ID is required.",
        },
        { status: 400 }
      );
    }

    // 4. Validate request body.
    let body: {
      action?: unknown;
      reviewNotes?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid request body." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: "Invalid request body." },
        { status: 400 }
      );
    }

    const action = body.action;

    if (
      action !== "APPROVE" &&
      action !== "REJECT" &&
      action !== "RETURN"
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid review action." },
        { status: 400 }
      );
    }

    const reviewNotes =
      typeof body.reviewNotes === "string"
        ? body.reviewNotes.trim()
        : "";

    if (
      (action === "REJECT" || action === "RETURN") &&
      !reviewNotes
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Review notes are required for rejection or return.",
        },
        { status: 400 }
      );
    }

    if (reviewNotes.length > MAX_REVIEW_NOTES_LENGTH) {
      return NextResponse.json(
        {
          success: false,
          message: `Review notes cannot exceed ${MAX_REVIEW_NOTES_LENGTH} characters.`,
        },
        { status: 400 }
      );
    }

    // 5. Serializable review transaction.
    let result: {
      id: string;
      name: string;
      approvalStatus: string;
      reviewNotes?: string | null;
      approvedAssetId?: string | null;
      assetCode?: string;
    } | null = null;

    let completed = false;

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        result = await prisma.$transaction(
          async (tx) => {
            // Recheck reviewer from database.
            const reviewer = await tx.user.findUnique({
              where: { id: session.user.id },
              select: {
                id: true,
                role: true,
                isActive: true,
              },
            });

            if (
              !reviewer ||
              !reviewer.isActive ||
              reviewer.role !== sessionRole
            ) {
              throw new Error("REVIEWER_INVALID");
            }

            if (
              !hasPermission(
                reviewer.role,
                "assets:review_registration"
              )
            ) {
              throw new Error("REVIEWER_NOT_AUTHORIZED");
            }

            // Load registration and category.
            const registration =
              await tx.assetRegistrationRequest.findUnique({
                where: { id },
                include: {
                  category: {
                    select: {
                      id: true,
                      code: true,
                      headCustodianId: true,
                      isActive: true,
                    },
                  },
                },
              });

            if (!registration) {
              throw new Error("REQUEST_NOT_FOUND");
            }

            // Maker-checker restriction.
            if (registration.submittedById === reviewer.id) {
              throw new Error("SELF_APPROVAL_NOT_ALLOWED");
            }

            if (registration.approvalStatus !== "PENDING") {
              throw new Error("REQUEST_ALREADY_REVIEWED");
            }

            // Confirm responsible Head Custodian.
            const categoryCode =
              registration.category.code.trim().toUpperCase();

            const expectedRole = categoryHeadRoles[categoryCode];

            if (
              !expectedRole ||
              reviewer.role !== expectedRole ||
              registration.category.headCustodianId !== reviewer.id
            ) {
              throw new Error("NOT_RESPONSIBLE_HEAD");
            }

            // 6. Reject or return.
            if (action === "REJECT" || action === "RETURN") {
              return await tx.assetRegistrationRequest.update({
                where: { id },
                data: {
                  approvalStatus:
                    action === "REJECT" ? "REJECTED" : "RETURNED",
                  reviewNotes,
                  reviewedById: reviewer.id,
                  reviewedAt: new Date(),
                },
                select: {
                  id: true,
                  name: true,
                  approvalStatus: true,
                  reviewNotes: true,
                },
              });
            }

            // 7. Approval validation.
            if (!registration.category.isActive) {
              throw new Error("CATEGORY_INACTIVE");
            }

            const assetCode =
              registration.proposedAssetCode?.trim() || "";

            if (!assetCode) {
              throw new Error("ASSET_CODE_MISSING");
            }

            const expectedPrefix =
              `klicl/${categoryCode.toLowerCase()}/`;

            const validAssetCode =
              /^klicl\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+-\d{4}$/.test(
                assetCode
              );

            if (
              !validAssetCode ||
              assetCode !== assetCode.toLowerCase() ||
              !assetCode.startsWith(expectedPrefix)
            ) {
              throw new Error("ASSET_CODE_INVALID");
            }

            // Duplicate official Asset Code.
            const duplicateCode = await tx.asset.findFirst({
              where: {
                assetCode: {
                  equals: assetCode,
                  mode: "insensitive",
                },
              },
              select: { id: true },
            });

            if (duplicateCode) {
              throw new Error("ASSET_CODE_DUPLICATE");
            }

            // Duplicate pending Asset Code.
            const duplicatePendingCode =
              await tx.assetRegistrationRequest.findFirst({
                where: {
                  id: { not: registration.id },
                  proposedAssetCode: {
                    equals: assetCode,
                    mode: "insensitive",
                  },
                  approvalStatus: "PENDING",
                },
                select: { id: true },
              });

            if (duplicatePendingCode) {
              throw new Error("ASSET_CODE_DUPLICATE");
            }

            // 8. Serial Number validation.
            const serialNumber =
              registration.serialNumber?.trim() || null;

            const serialIsOptional =
              optionalSerialCategories.includes(categoryCode);

            if (!serialIsOptional && !serialNumber) {
              throw new Error("SERIAL_REQUIRED");
            }

            if (serialNumber) {
              const duplicateAsset = await tx.asset.findFirst({
                where: {
                  serialNumber: {
                    equals: serialNumber,
                    mode: "insensitive",
                  },
                },
                select: { id: true },
              });

              if (duplicateAsset) {
                throw new Error("SERIAL_DUPLICATE_ASSET");
              }

              const duplicateRequest =
                await tx.assetRegistrationRequest.findFirst({
                  where: {
                    id: { not: registration.id },
                    serialNumber: {
                      equals: serialNumber,
                      mode: "insensitive",
                    },
                    approvalStatus: "PENDING",
                  },
                  select: { id: true },
                });

              if (duplicateRequest) {
                throw new Error("SERIAL_DUPLICATE_REQUEST");
              }
            }

            // 9. Validate legacy Employee database assignment if used.
            if (registration.assignedToEmployeeId) {
              const assignedEmployee = await tx.employee.findUnique({
                where: {
                  id: registration.assignedToEmployeeId,
                },
                select: {
                  id: true,
                  isActive: true,
                },
              });

              if (!assignedEmployee || !assignedEmployee.isActive) {
                throw new Error("ASSIGNEE_INVALID");
              }
            }

            // 10. Create official Asset Register record.
            const asset = await tx.asset.create({
              data: {
                assetCode,
                name: registration.name,
                description: registration.description,
                manufacturer: registration.manufacturer,
                model: registration.model,
                serialNumber,
                purchaseDate: registration.purchaseDate,
                purchasePrice: registration.purchasePrice,
                currency: registration.currency,
                warrantyUntil: registration.warrantyUntil,
                condition: registration.condition,
                categoryId: registration.categoryId,
                departmentId: registration.departmentId,
                locationId: registration.locationId,
                trackingMethod: registration.trackingMethod,
                quantity: registration.quantity,
                status: "AVAILABLE",
              },
              select: {
                id: true,
                assetCode: true,
              },
            });

            // 11. Create assignment only after approval.
            // Supports both legacy Employee ID and manual employee details.
            const assignedToName =
              registration.assignedToName?.trim() || null;

            const assignedToEmployeeNo =
              registration.assignedToEmployeeNo?.trim() || null;

            const hasAssignment =
              Boolean(registration.assignedToEmployeeId) ||
              Boolean(assignedToName) ||
              Boolean(assignedToEmployeeNo);

            if (hasAssignment) {
              await tx.assetAssignment.create({
                data: {
                  assetId: asset.id,

                  // Legacy Employee database reference.
                  // Null when manual assignment is used.
                  assignedToId:
                    registration.assignedToEmployeeId || null,

                  // Manual employee details.
                  assignedToName,
                  assignedToEmployeeNo,

                  issuedById: null,
                  notes:
                    "Initial assignment created after asset registration approval.",
                },
              });
            }

            // 12. Mark registration as approved.
            const updated =
              await tx.assetRegistrationRequest.update({
                where: { id },
                data: {
                  approvalStatus: "APPROVED",
                  reviewNotes: reviewNotes || null,
                  reviewedById: reviewer.id,
                  reviewedAt: new Date(),
                  approvedAssetId: asset.id,
                },
                select: {
                  id: true,
                  name: true,
                  approvalStatus: true,
                  approvedAssetId: true,
                },
              });

            return {
              ...updated,
              assetCode: asset.assetCode,
            };
          },
          {
            isolationLevel: "Serializable",
          }
        );

        completed = true;
        break;
      } catch (error) {
        if (isPrismaError(error, "P2034") && attempt < 3) {
          continue;
        }

        throw error;
      }
    }

    if (!completed || !result) {
      throw new Error("REVIEW_TRANSACTION_FAILED");
    }

    return NextResponse.json({
      success: true,
      message:
        action === "APPROVE"
          ? "Asset registration approved and asset created successfully."
          : action === "REJECT"
            ? "Asset registration request rejected."
            : "Asset registration request returned for correction.",
      result,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "UNKNOWN_ERROR";

    const errorInfo = getErrorResponse(errorMessage);

    if (errorInfo) {
      return NextResponse.json(
        {
          success: false,
          message: errorInfo.message,
        },
        { status: errorInfo.status }
      );
    }

    if (isPrismaError(error, "P2002")) {
      return NextResponse.json(
        {
          success: false,
          message:
            "A duplicate Asset Code or Serial Number was detected.",
        },
        { status: 409 }
      );
    }

    if (isPrismaError(error, "P2034")) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Another review operation is running. Please refresh and try again.",
        },
        { status: 409 }
      );
    }

    console.error("Asset review error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to review asset registration request.",
      },
      { status: 500 }
    );
  }
}
