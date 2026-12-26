
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateAssetCode } from "@/lib/asset-code";

const ALLOWED_STATUSES = [
  "MISSING",
  "CONDITION_MISMATCH",
  "LOCATION_MISMATCH",
  "DETAILS_MISMATCH",
  "NOT_IN_REGISTER",
] as const;

type ReconciliationStatus = (typeof ALLOWED_STATUSES)[number];

const VALID_CONDITIONS = [
  "NEW",
  "GOOD",
  "FAIR",
  "POOR",
  "DAMAGED",
] as const;

type ValidCondition = (typeof VALID_CONDITIONS)[number];

const CATEGORY_HEAD_ROLES: Record<string, string> = {
  ICT: "HEAD_OF_ICT",
  FUR: "HCAM",
  BLD: "HCAM",
  VEH: "HCAM",
  ELEC: "HEAD_OF_MAINTENANCE_SERVICE",
  MACH: "HEAD_OF_MAINTENANCE_SERVICE",
  PROD: "HEAD_OF_MAINTENANCE_SERVICE",
};

function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    { success: false, message },
    { status }
  );
}

function isObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function isValidCondition(value: string): value is ValidCondition {
  return VALID_CONDITIONS.includes(value as ValidCondition);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ verificationId: string }> }
) {
  try {
    // 1. Authenticate System Admin.
    const session = await auth();

    if (!session?.user?.id) {
      return errorResponse("Unauthorized.", 401);
    }

    if (session.user.role !== "SYSTEM_ADMIN") {
      return errorResponse(
        "Only System Admin can apply reconciliation.",
        403
      );
    }

    const admin = await prisma.user.findFirst({
      where: {
        id: session.user.id,
        isActive: true,
        role: "SYSTEM_ADMIN",
      },
      select: {
        id: true,
      },
    });

    if (!admin) {
      return errorResponse(
        "Active System Admin account not found.",
        403
      );
    }

    const { verificationId } = await context.params;

    if (!verificationId?.trim()) {
      return errorResponse("Verification ID is required.");
    }

    // 2. Validate request body.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse(
        "Request body must contain valid JSON."
      );
    }

    if (!isObject(body)) {
      return errorResponse("Invalid request body.");
    }

    const notes =
      typeof body.notes === "string"
        ? body.notes.trim()
        : "";

    if (notes.length > 2000) {
      return errorResponse(
        "Notes cannot exceed 2000 characters."
      );
    }

    const requestedLocationId =
      typeof body.locationId === "string"
        ? body.locationId.trim()
        : "";

    const requestedCategoryId =
      typeof body.categoryId === "string"
        ? body.categoryId.trim()
        : "";

    const requestedDepartmentId =
      typeof body.departmentId === "string"
        ? body.departmentId.trim()
        : "";

    const requestedName =
      typeof body.name === "string"
        ? body.name.trim()
        : "";

    const requestedCondition =
      typeof body.condition === "string"
        ? body.condition.trim()
        : "";

    // 3. Perform reconciliation inside a serializable transaction.
    const result = await prisma.$transaction(
      async (tx) => {
        const verification =
          await tx.stocktakingVerification.findUnique({
            where: {
              id: verificationId,
            },
            include: {
              assignment: {
                include: {
                  inspector: {
                    select: {
                      id: true,
                      isActive: true,
                    },
                  },
                },
              },
              exercise: {
                select: {
                  id: true,
                  status: true,
                },
              },
              asset: true,
              stocktakingReviews: {
                orderBy: [
                  { reviewedAt: "desc" },
                  { createdAt: "desc" },
                ],
                take: 1,
              },
              reconciliation: true,
              registrationRequest: true,
            },
          });

        if (!verification) {
          throw new Error("VERIFICATION_NOT_FOUND");
        }

        if (!verification.assignment.completedAt) {
          throw new Error("ASSIGNMENT_NOT_SUBMITTED");
        }

        if (
          !["ACTIVE", "UNDER_REVIEW", "RECONCILIATION"].includes(
            verification.exercise.status
          )
        ) {
          throw new Error("EXERCISE_NOT_RECONCILABLE");
        }

        const latestReview = verification.stocktakingReviews[0];

        if (
          !latestReview ||
          latestReview.decision !== "CONFIRMED"
        ) {
          throw new Error("CONFIRMED_REVIEW_REQUIRED");
        }

        if (verification.reconciliation) {
          throw new Error("ALREADY_RECONCILED");
        }

        if (
          !ALLOWED_STATUSES.includes(
            verification.status as ReconciliationStatus
          )
        ) {
          throw new Error("INVALID_VERIFICATION_STATUS");
        }

        const status =
          verification.status as ReconciliationStatus;

        if (
          status === "NOT_IN_REGISTER" &&
          verification.assetId !== null
        ) {
          throw new Error(
            "UNREGISTERED_ASSET_MUST_NOT_HAVE_ASSET_ID"
          );
        }

        if (status !== "NOT_IN_REGISTER" && !verification.asset) {
          throw new Error("ASSET_NOT_FOUND");
        }

        if (verification.asset?.status === "DISPOSED") {
          throw new Error(
            "DISPOSED_ASSET_CANNOT_BE_RECONCILED"
          );
        }

        const beforeSnapshot = {
          verificationStatus: verification.status,
          observed: {
            assetCode: verification.observedAssetCode,
            name: verification.observedName,
            condition: verification.observedCondition,
            location: verification.observedLocation,
          },
          asset: verification.asset
            ? {
                id: verification.asset.id,
                assetCode: verification.asset.assetCode,
                name: verification.asset.name,
                condition: verification.asset.condition,
                locationId: verification.asset.locationId,
                departmentId: verification.asset.departmentId,
                status: verification.asset.status,
              }
            : null,
        };

        let afterSnapshot: Record<string, unknown> = {};

        let reconciliationStatus:
          | "APPLIED"
          | "NOT_REGISTERED_PENDING" = "APPLIED";

        let linkedAssetId: string | null =
          verification.assetId;

        // -------------------------------------------------
        // 1. MISSING
        // Record the finding without automatically marking LOST.
        // -------------------------------------------------
        if (status === "MISSING") {
          if (!notes) {
            throw new Error("MISSING_NOTES_REQUIRED");
          }

          afterSnapshot = {
            action: "MISSING_FINDING_RECORDED",
            assetId: verification.asset?.id,
            assetStatusUnchanged:
              verification.asset?.status,
            notes,
          };
        }

        // -------------------------------------------------
        // 2. CONDITION MISMATCH
        // Use the Inspector's recorded condition only.
        // -------------------------------------------------
        if (status === "CONDITION_MISMATCH") {
          const inspectorCondition =
            verification.observedCondition;

          if (
            !inspectorCondition ||
            !isValidCondition(inspectorCondition)
          ) {
            throw new Error("OBSERVED_CONDITION_REQUIRED");
          }

          if (
            requestedCondition &&
            requestedCondition !== inspectorCondition
          ) {
            throw new Error("OBSERVED_CONDITION_MISMATCH");
          }

          const updatedAsset = await tx.asset.update({
            where: {
              id: verification.asset!.id,
            },
            data: {
              condition: inspectorCondition,
            },
          });

          afterSnapshot = {
            action: "ASSET_CONDITION_UPDATED",
            assetId: updatedAsset.id,
            previousCondition:
              verification.asset!.condition,
            observedCondition: inspectorCondition,
            appliedCondition: updatedAsset.condition,
          };
        }

        // -------------------------------------------------
        // 3. LOCATION MISMATCH
        // Verify the selected location against Inspector's observation.
        // -------------------------------------------------
        if (status === "LOCATION_MISMATCH") {
          if (!requestedLocationId) {
            throw new Error("LOCATION_ID_REQUIRED");
          }

          const observedLocation =
            verification.observedLocation?.trim();

          if (!observedLocation) {
            throw new Error("OBSERVED_LOCATION_REQUIRED");
          }

          const location = await tx.location.findFirst({
            where: {
              id: requestedLocationId,
              isActive: true,
              parentId: {
                not: null,
              },
              parent: {
                isActive: true,
              },
            },
            select: {
              id: true,
              name: true,
              parentId: true,
              parent: {
                select: {
                  id: true,
                  name: true,
                  isActive: true,
                },
              },
            },
          });

          if (!location || !location.parent) {
            throw new Error("INVALID_LOCATION");
          }

          const observed = normalizeText(observedLocation);

          const acceptableLocationNames = [
            normalizeText(location.name),
            normalizeText(
              `${location.parent.name} / ${location.name}`
            ),
            normalizeText(
              `${location.parent.name} - ${location.name}`
            ),
          ];

          if (!acceptableLocationNames.includes(observed)) {
            throw new Error("OBSERVED_LOCATION_MISMATCH");
          }

          const updatedAsset = await tx.asset.update({
            where: {
              id: verification.asset!.id,
            },
            data: {
              locationId: location.id,
            },
          });

          afterSnapshot = {
            action: "ASSET_LOCATION_UPDATED",
            assetId: updatedAsset.id,
            previousLocationId:
              verification.asset!.locationId,
            observedLocation,
            appliedLocation: {
              id: location.id,
              name: location.name,
              parentId: location.parentId,
              parentName: location.parent.name,
            },
          };
        }

        // -------------------------------------------------
        // 4. DETAILS MISMATCH
        // Update only the asset name.
        // -------------------------------------------------
        if (status === "DETAILS_MISMATCH") {
          if (!requestedName) {
            throw new Error("CORRECTED_NAME_REQUIRED");
          }

          if (requestedName.length > 200) {
            throw new Error("NAME_TOO_LONG");
          }

          const updatedAsset = await tx.asset.update({
            where: {
              id: verification.asset!.id,
            },
            data: {
              name: requestedName,
            },
          });

          afterSnapshot = {
            action: "ASSET_NAME_UPDATED",
            assetId: updatedAsset.id,
            previousName: verification.asset!.name,
            observedName: verification.observedName,
            appliedName: updatedAsset.name,
            assetCodeUnchanged: updatedAsset.assetCode,
          };
        }

        // -------------------------------------------------
        // 5. NOT IN REGISTER
        // Create a PENDING registration request only.
        // Do not create an Asset directly.
        // -------------------------------------------------
        if (status === "NOT_IN_REGISTER") {
          const inspector = verification.assignment.inspector;

          if (!inspector || !inspector.isActive) {
            throw new Error("INSPECTOR_NOT_ACTIVE");
          }

          // Admin must explicitly select a category.
          if (!requestedCategoryId) {
            throw new Error("CATEGORY_ID_REQUIRED");
          }

          const category = await tx.assetCategory.findFirst({
            where: {
              id: requestedCategoryId,
              isActive: true,
            },
            include: {
              headCustodian: {
                select: {
                  id: true,
                  role: true,
                  isActive: true,
                },
              },
            },
          });

          if (!category) {
            throw new Error("INVALID_CATEGORY");
          }

          const expectedHeadRole =
            CATEGORY_HEAD_ROLES[category.code];

          if (
            !expectedHeadRole ||
            !category.headCustodian ||
            !category.headCustodian.isActive ||
            category.headCustodian.role !== expectedHeadRole
          ) {
            throw new Error(
              "CATEGORY_HEAD_CUSTODIAN_INVALID"
            );
          }

          // Admin must explicitly select an active sublocation.
          if (!requestedLocationId) {
            throw new Error("LOCATION_ID_REQUIRED");
          }

          const location = await tx.location.findFirst({
            where: {
              id: requestedLocationId,
              isActive: true,
              parentId: {
                not: null,
              },
              parent: {
                isActive: true,
              },
            },
            select: {
              id: true,
              name: true,
              parentId: true,
              parent: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          });

          if (!location) {
            throw new Error("INVALID_LOCATION");
          }

          // Require a valid asset name.
          const registrationName =
            requestedName ||
            verification.observedName?.trim() ||
            "";

          if (!registrationName) {
            throw new Error("REGISTRATION_NAME_REQUIRED");
          }

          if (registrationName.length > 200) {
            throw new Error("NAME_TOO_LONG");
          }

          // Require an explicitly selected or Inspector-recorded condition.
          const registrationCondition =
            requestedCondition ||
            verification.observedCondition ||
            "";

          if (!isValidCondition(registrationCondition)) {
            throw new Error("VALID_CONDITION_REQUIRED");
          }

          const departmentId =
            requestedDepartmentId ||
            verification.assignment.departmentId ||
            null;

          if (departmentId) {
            const department = await tx.department.findFirst({
              where: {
                id: departmentId,
              },
              select: {
                id: true,
              },
            });

            if (!department) {
              throw new Error("INVALID_DEPARTMENT");
            }
          }

          // Generate proposed code; do not create an Asset here.
          const proposedAssetCode = await generateAssetCode(
            tx,
            category.id,
            location.id
          );

          // Registration remains PENDING for Head Custodian approval.
          const registration =
            await tx.assetRegistrationRequest.create({
              data: {
                proposedAssetCode,
                name: registrationName,
                condition: registrationCondition,
                categoryId: category.id,
                departmentId,
                locationId: location.id,
                submittedById: inspector.id,
                approvalStatus: "PENDING",
                stocktakingVerificationId: verification.id,
                description:
                  verification.notes ||
                  "Discovered during physical stocktaking.",
              },
            });

          linkedAssetId = null;
          reconciliationStatus = "NOT_REGISTERED_PENDING";

          afterSnapshot = {
            action: "REGISTRATION_REQUEST_CREATED",
            registrationRequestId: registration.id,
            proposedAssetCode: registration.proposedAssetCode,
            approvalStatus: registration.approvalStatus,
            submittedById: registration.submittedById,
            categoryId: category.id,
            location: {
              id: location.id,
              name: location.name,
              parentId: location.parentId,
              parentName: location.parent?.name ?? null,
            },
            name: registration.name,
            condition: registration.condition,
            departmentId,
          };
        }

        // 6. Save reconciliation record.
        const reconciliation =
          await tx.stocktakingReconciliation.create({
            data: {
              verificationId: verification.id,
              assetId: linkedAssetId,
              status: reconciliationStatus,
              beforeSnapshot:
                beforeSnapshot as Prisma.InputJsonValue,
              afterSnapshot:
                afterSnapshot as Prisma.InputJsonValue,
              notes: notes || null,
              approvedById: admin.id,
              appliedAt: new Date(),
            },
          });

        const registrationRequestId =
          typeof afterSnapshot.registrationRequestId === "string"
            ? afterSnapshot.registrationRequestId
            : null;

        // 7. Audit log.
        await tx.auditLog.create({
          data: {
            action: "STOCKTAKING_RECONCILIATION_APPLIED",
            entity: "StocktakingVerification",
            entityId: verification.id,
            description:
              `Stocktaking reconciliation applied: ${status}`,
            performedByUserId: admin.id,
            metadata: {
              reconciliationId: reconciliation.id,
              verificationStatus: status,
              reconciliationStatus,
              assetId: linkedAssetId,
              registrationRequestId,
              notes: notes || null,
            },
          },
        });

        return {
          reconciliationId: reconciliation.id,
          verificationId: verification.id,
          verificationStatus: status,
          reconciliationStatus,
          registrationRequestId,
        };
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
      }
    );

    return NextResponse.json({
      success: true,
      message:
        result.verificationStatus === "NOT_IN_REGISTER"
          ? "Registration request created and sent for Head Custodian approval."
          : "Stocktaking reconciliation applied successfully.",
      data: result,
    });
  } catch (error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2034") {
        return errorResponse(
          "Concurrent update detected. Please retry the operation.",
          409
        );
      }

      if (error.code === "P2002") {
        return errorResponse(
          "This verification has already been reconciled or a duplicate record exists.",
          409
        );
      }

      if (error.code === "P2025") {
        return errorResponse(
          "A required record could not be found. Refresh and try again.",
          404
        );
      }
    }

    const message =
      error instanceof Error
        ? error.message
        : "Unexpected server error.";

    const errors: Record<
      string,
      { message: string; status: number }
    > = {
      VERIFICATION_NOT_FOUND: {
        message: "Stocktaking verification not found.",
        status: 404,
      },
      ASSIGNMENT_NOT_SUBMITTED: {
        message:
          "Inspector must submit the assignment before reconciliation.",
        status: 409,
      },
      EXERCISE_NOT_RECONCILABLE: {
        message:
          "This stocktaking exercise cannot be reconciled in its current status.",
        status: 409,
      },
      CONFIRMED_REVIEW_REQUIRED: {
        message:
          "Head Custodian must CONFIRM this verification first.",
        status: 409,
      },
      ALREADY_RECONCILED: {
        message:
          "This verification has already been reconciled.",
        status: 409,
      },
      INVALID_VERIFICATION_STATUS: {
        message:
          "This verification status cannot be reconciled.",
        status: 400,
      },
      ASSET_NOT_FOUND: {
        message:
          "The registered asset linked to this verification was not found.",
        status: 404,
      },
      DISPOSED_ASSET_CANNOT_BE_RECONCILED: {
        message: "Disposed assets cannot be reconciled.",
        status: 409,
      },
      MISSING_NOTES_REQUIRED: {
        message:
          "Provide investigation notes for a missing asset.",
        status: 400,
      },
      VALID_CONDITION_REQUIRED: {
        message: "Select a valid asset condition.",
        status: 400,
      },
      OBSERVED_CONDITION_REQUIRED: {
        message:
          "Inspector's observed condition is missing. Correct the verification before reconciliation.",
        status: 409,
      },
      OBSERVED_CONDITION_MISMATCH: {
        message:
          "The submitted condition does not match the Inspector's recorded observation.",
        status: 400,
      },
      LOCATION_ID_REQUIRED: {
        message: "Select a valid location.",
        status: 400,
      },
      INVALID_LOCATION: {
        message:
          "Selected location is invalid or inactive.",
        status: 400,
      },
      OBSERVED_LOCATION_REQUIRED: {
        message:
          "Inspector's observed location is missing. Verify the inspection record before reconciliation.",
        status: 409,
      },
      OBSERVED_LOCATION_MISMATCH: {
        message:
          "The selected location does not match the Inspector's recorded location.",
        status: 400,
      },
      CORRECTED_NAME_REQUIRED: {
        message: "Provide the corrected asset name.",
        status: 400,
      },
      NAME_TOO_LONG: {
        message: "Asset name cannot exceed 200 characters.",
        status: 400,
      },
      INSPECTOR_NOT_ACTIVE: {
        message:
          "The Inspector account is inactive or unavailable.",
        status: 400,
      },
      CATEGORY_ID_REQUIRED: {
        message: "Select an asset category.",
        status: 400,
      },
      INVALID_CATEGORY: {
        message:
          "Selected asset category is invalid or inactive.",
        status: 400,
      },
      CATEGORY_HEAD_CUSTODIAN_INVALID: {
        message:
          "The category does not have a valid responsible Head Custodian.",
        status: 400,
      },
      REGISTRATION_NAME_REQUIRED: {
        message: "Provide the asset name for registration.",
        status: 400,
      },
      INVALID_DEPARTMENT: {
        message: "Selected department does not exist.",
        status: 400,
      },
      UNREGISTERED_ASSET_MUST_NOT_HAVE_ASSET_ID: {
        message:
          "An unregistered asset must not have a registered Asset ID.",
        status: 400,
      },
    };

    const knownError = errors[message];

    if (knownError) {
      return errorResponse(
        knownError.message,
        knownError.status
      );
    }

    console.error(
      "Stocktaking reconciliation apply error:",
      error
    );

    return errorResponse(
      "Failed to apply stocktaking reconciliation.",
      500
    );
  }
}
