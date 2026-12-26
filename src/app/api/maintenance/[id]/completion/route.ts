
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, message: "Please login first." },
        { status: 401 }
      );
    }

    if (session.user.role !== "SUBORDINATE") {
      return NextResponse.json(
        {
          success: false,
          message: "Only subordinate users can submit completion reports.",
        },
        { status: 403 }
      );
    }

    const { id } = await context.params;

    if (!id) {
      return NextResponse.json(
        { success: false, message: "Maintenance request ID is required." },
        { status: 400 }
      );
    }

    const body = await request.json();

    const completionDescription =
      typeof body.completionDescription === "string"
        ? body.completionDescription.trim()
        : "";

    const providerType = body.providerType;

    const technicianName =
      typeof body.technicianName === "string"
        ? body.technicianName.trim()
        : "";

    const serviceCompany =
      typeof body.serviceCompany === "string"
        ? body.serviceCompany.trim()
        : "";

    const currency =
      typeof body.currency === "string" && body.currency.trim()
        ? body.currency.trim().toUpperCase()
        : "TZS";

    if (!completionDescription) {
      return NextResponse.json(
        {
          success: false,
          message: "Work completion description is required.",
        },
        { status: 400 }
      );
    }

    if (providerType !== "INTERNAL" && providerType !== "EXTERNAL") {
      return NextResponse.json(
        {
          success: false,
          message: "Please select internal or external maintenance.",
        },
        { status: 400 }
      );
    }

    if (providerType === "INTERNAL" && !technicianName) {
      return NextResponse.json(
        {
          success: false,
          message: "Technician name is required for internal maintenance.",
        },
        { status: 400 }
      );
    }

    if (providerType === "EXTERNAL" && !serviceCompany) {
      return NextResponse.json(
        {
          success: false,
          message: "Service company name is required for external maintenance.",
        },
        { status: 400 }
      );
    }

    const finalTechnicianName =
      providerType === "INTERNAL" ? technicianName : null;

    const finalServiceCompany =
      providerType === "EXTERNAL" ? serviceCompany : null;

    const serviceProvider =
      providerType === "INTERNAL" ? technicianName : serviceCompany;

    let cost: string | null = null;

    if (body.cost !== undefined && body.cost !== null && body.cost !== "") {
      const parsedCost = Number(body.cost);

      if (!Number.isFinite(parsedCost) || parsedCost < 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Please enter a valid maintenance cost.",
          },
          { status: 400 }
        );
      }

      cost = parsedCost.toFixed(2);
    }

    const result = await prisma.$transaction(async (tx) => {
      // 1. Verify subordinate account
      const submitter = await tx.user.findUnique({
        where: { id: session.user.id },
        select: {
          id: true,
          role: true,
          isActive: true,
        },
      });

      if (
        !submitter ||
        !submitter.isActive ||
        submitter.role !== "SUBORDINATE"
      ) {
        throw new Error("SUBMITTER_NOT_AUTHORIZED");
      }

      // 2. Find maintenance request
      const maintenance = await tx.maintenance.findUnique({
        where: { id },
        include: {
          asset: {
            select: {
              id: true,
              assetCode: true,
              name: true,
              status: true,
            },
          },
        },
      });

      if (!maintenance) {
        throw new Error("MAINTENANCE_NOT_FOUND");
      }

      // 3. Only original requester can submit
      if (maintenance.submittedById !== submitter.id) {
        throw new Error("NOT_ORIGINAL_SUBMITTER");
      }

      // 4. Only IN_PROGRESS requests can be submitted
      if (maintenance.status !== "IN_PROGRESS") {
        throw new Error("MAINTENANCE_NOT_IN_PROGRESS");
      }

      // 5. Asset must remain under maintenance
      if (maintenance.asset.status !== "UNDER_MAINTENANCE") {
        throw new Error("ASSET_NOT_UNDER_MAINTENANCE");
      }

      // 6. Detect whether this is a resubmission after rejection
      const isResubmission = maintenance.completionReviewedAt !== null;

      // 7. Update completion report
      const updated = await tx.maintenance.updateMany({
        where: {
          id,
          submittedById: submitter.id,
          status: "IN_PROGRESS",
        },
        data: {
          status: "COMPLETION_SUBMITTED",

          completionDescription,
          completionSubmittedAt: new Date(),
          completionSubmittedById: submitter.id,

          providerType,
          technicianName: finalTechnicianName,
          serviceCompany: finalServiceCompany,
          serviceProvider,

          cost,
          currency,

          // Clear the previous review decision.
          // Keep completionReviewNotes so the rejection reason
          // remains available until the next Head Custodian review.
          completionReviewedById: null,
          completionReviewedAt: null,
        },
      });

      if (updated.count !== 1) {
        throw new Error("COMPLETION_ALREADY_SUBMITTED");
      }

      // 8. Record submission or resubmission in Audit Log
      await tx.auditLog.create({
        data: {
          action: isResubmission
            ? "MAINTENANCE_COMPLETION_RESUBMITTED"
            : "MAINTENANCE_COMPLETION_SUBMITTED",

          entity: "Maintenance",
          entityId: maintenance.id,

          description: isResubmission
            ? `Corrected maintenance completion report resubmitted for asset ${maintenance.asset.assetCode}.`
            : `Completion report submitted for asset ${maintenance.asset.assetCode}.`,

          performedByUserId: submitter.id,

          metadata: {
            assetId: maintenance.asset.id,
            assetCode: maintenance.asset.assetCode,
            assetName: maintenance.asset.name,

            completionDescription,
            providerType,
            technicianName: finalTechnicianName,
            serviceCompany: finalServiceCompany,
            serviceProvider,
            cost,
            currency,

            isResubmission,

            previousMaintenanceStatus: "IN_PROGRESS",
            newMaintenanceStatus: "COMPLETION_SUBMITTED",

            previousRejectionReason:
              isResubmission
                ? maintenance.completionReviewNotes
                : null,

            assetStatus: maintenance.asset.status,
          },
        },
      });

      return {
        maintenanceId: maintenance.id,
        assetCode: maintenance.asset.assetCode,
        maintenanceStatus: "COMPLETION_SUBMITTED",
        assetStatus: maintenance.asset.status,
        isResubmission,
        providerType,
        technicianName: finalTechnicianName,
        serviceCompany: finalServiceCompany,
        cost,
        currency,
      };
    });

    return NextResponse.json({
      success: true,
      message: result.isResubmission
        ? "Corrected completion report resubmitted successfully for Head Custodian review."
        : "Completion report submitted successfully for Head Custodian review.",
      result,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "UNKNOWN_ERROR";

    const errors: Record<string, { message: string; status: number }> = {
      SUBMITTER_NOT_AUTHORIZED: {
        message: "Your account is inactive or unauthorized.",
        status: 403,
      },
      MAINTENANCE_NOT_FOUND: {
        message: "Maintenance request not found.",
        status: 404,
      },
      NOT_ORIGINAL_SUBMITTER: {
        message: "Only the original requester can submit this completion report.",
        status: 403,
      },
      MAINTENANCE_NOT_IN_PROGRESS: {
        message: "This maintenance request is not currently in progress or is awaiting review.",
        status: 409,
      },
      ASSET_NOT_UNDER_MAINTENANCE: {
        message: "The asset is not currently marked as under maintenance.",
        status: 409,
      },
      COMPLETION_ALREADY_SUBMITTED: {
        message: "The completion report has already been submitted.",
        status: 409,
      },
    };

    if (errors[errorMessage]) {
      const info = errors[errorMessage];

      return NextResponse.json(
        {
          success: false,
          message: info.message,
        },
        { status: info.status }
      );
    }

    console.error("Maintenance completion submission error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to submit maintenance completion report.",
      },
      { status: 500 }
    );
  }
}
