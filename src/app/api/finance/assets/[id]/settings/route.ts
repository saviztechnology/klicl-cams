
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hasFinancePermission } from "@/lib/finance-permissions";

type RouteContext = {
  params: Promise<{ id: string }>;
};

type SettingsBody = {
  availableForUseDate?: string;
  usefulLifeMonths?: number;
  residualValue?: number;
  depreciationMethod?: string;
};

export async function GET(
  _request: Request,
  { params }: RouteContext
) {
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
        "VIEW_DEPRECIATION_SETTINGS"
      )
    ) {
      return NextResponse.json(
        { error: "You do not have permission to view depreciation settings." },
        { status: 403 }
      );
    }

    const { id } = await params;

    const asset = await prisma.asset.findUnique({
      where: { id },
      select: {
        id: true,
        assetCode: true,
        name: true,
        purchasePrice: true,
        currency: true,
        availableForUseDate: true,
        usefulLifeMonths: true,
        residualValue: true,
        depreciationMethod: true,
        depreciationRecords: {
          select: { id: true },
          take: 1,
        },
      },
    });

    if (!asset) {
      return NextResponse.json(
        { error: "Asset not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      settings: {
        id: asset.id,
        assetCode: asset.assetCode,
        name: asset.name,
        purchasePrice:
          asset.purchasePrice === null
            ? null
            : Number(asset.purchasePrice),
        currency: asset.currency,
        availableForUseDate: asset.availableForUseDate,
        usefulLifeMonths: asset.usefulLifeMonths,
        residualValue:
          asset.residualValue === null
            ? null
            : Number(asset.residualValue),
        depreciationMethod: asset.depreciationMethod,
        hasDepreciationHistory:
          asset.depreciationRecords.length > 0,
      },
    });
  } catch (error) {
    console.error("FINANCE_SETTINGS_GET_ERROR:", error);

    return NextResponse.json(
      { error: "Failed to retrieve depreciation settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: RouteContext
) {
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
        "CONFIGURE_DEPRECIATION"
      )
    ) {
      return NextResponse.json(
        { error: "You do not have permission to configure depreciation." },
        { status: 403 }
      );
    }

    const { id } = await params;

    let body: SettingsBody;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const allowedFields = [
      "availableForUseDate",
      "usefulLifeMonths",
      "residualValue",
      "depreciationMethod",
    ];

    const suppliedFields = Object.keys(body);

    if (
      suppliedFields.length === 0 ||
      suppliedFields.some((field) => !allowedFields.includes(field))
    ) {
      return NextResponse.json(
        {
          error:
            "Only availableForUseDate, usefulLifeMonths, residualValue and depreciationMethod can be updated.",
        },
        { status: 400 }
      );
    }

    const asset = await prisma.asset.findUnique({
      where: { id },
      select: {
        id: true,
        assetCode: true,
        name: true,
        purchasePrice: true,
        currency: true,
        availableForUseDate: true,
        usefulLifeMonths: true,
        residualValue: true,
        depreciationMethod: true,
        depreciationRecords: {
          select: { id: true },
          take: 1,
        },
      },
    });

    if (!asset) {
      return NextResponse.json(
        { error: "Asset not found." },
        { status: 404 }
      );
    }

    if (asset.depreciationRecords.length > 0) {
      return NextResponse.json(
        {
          error:
            "Depreciation settings cannot be changed after depreciation history has been recorded. A controlled correction process is required.",
        },
        { status: 409 }
      );
    }

    if (
      body.availableForUseDate === undefined ||
      body.usefulLifeMonths === undefined ||
      body.residualValue === undefined ||
      body.depreciationMethod === undefined
    ) {
      return NextResponse.json(
        {
          error:
            "Submit all four depreciation settings together.",
        },
        { status: 400 }
      );
    }

    const availableForUseDate = new Date(
      body.availableForUseDate
    );

    if (
      typeof body.availableForUseDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(body.availableForUseDate) ||
      Number.isNaN(availableForUseDate.getTime()) ||
      availableForUseDate.toISOString().slice(0, 10) !==
        body.availableForUseDate
    ) {
      return NextResponse.json(
        { error: "Available-for-use date must be a valid YYYY-MM-DD date." },
        { status: 400 }
      );
    }

    if (
      typeof body.usefulLifeMonths !== "number" ||
      !Number.isInteger(body.usefulLifeMonths) ||
      body.usefulLifeMonths <= 0
    ) {
      return NextResponse.json(
        { error: "Useful life must be a positive whole number of months." },
        { status: 400 }
      );
    }

    if (
      typeof body.residualValue !== "number" ||
      !Number.isFinite(body.residualValue) ||
      body.residualValue < 0
    ) {
      return NextResponse.json(
        { error: "Residual value must be a valid non-negative amount." },
        { status: 400 }
      );
    }

    if (body.depreciationMethod !== "STRAIGHT_LINE") {
      return NextResponse.json(
        { error: "Only STRAIGHT_LINE depreciation is currently supported." },
        { status: 400 }
      );
    }

    if (asset.purchasePrice === null) {
      return NextResponse.json(
        { error: "Purchase price must be available before configuring depreciation." },
        { status: 422 }
      );
    }

    if (
      body.residualValue >
      Number(asset.purchasePrice)
    ) {
      return NextResponse.json(
        { error: "Residual value cannot exceed purchase price." },
        { status: 422 }
      );
    }

    const updatedAsset = await prisma.$transaction(async (tx) => {
      const updated = await tx.asset.update({
        where: { id },
        data: {
          availableForUseDate,
          usefulLifeMonths: body.usefulLifeMonths,
          residualValue: body.residualValue,
          depreciationMethod: "STRAIGHT_LINE",
        },
        select: {
          id: true,
          assetCode: true,
          name: true,
          currency: true,
          purchasePrice: true,
          availableForUseDate: true,
          usefulLifeMonths: true,
          residualValue: true,
          depreciationMethod: true,
        },
      });

      await tx.auditLog.create({
        data: {
          action: "DEPRECIATION_SETTINGS_UPDATED",
          entity: "Asset",
          entityId: asset.id,
          description: `Depreciation settings updated for ${asset.assetCode}.`,
          performedByUserId: session.user.id,
          metadata: {
            previousSettings: {
              availableForUseDate: asset.availableForUseDate?.toISOString() ?? null,
              usefulLifeMonths: asset.usefulLifeMonths,
              residualValue:
                asset.residualValue === null
                  ? null
                  : Number(asset.residualValue),
              depreciationMethod: asset.depreciationMethod,
            },
            newSettings: {
              availableForUseDate:
                updated.availableForUseDate?.toISOString() ?? null,
              usefulLifeMonths: updated.usefulLifeMonths,
              residualValue:
                updated.residualValue === null
                  ? null
                  : Number(updated.residualValue),
              depreciationMethod: updated.depreciationMethod,
            },
          },
        },
      });

      return updated;
    });

    return NextResponse.json({
      success: true,
      message: "Depreciation settings updated successfully.",
      settings: {
        ...updatedAsset,
        purchasePrice:
          updatedAsset.purchasePrice === null
            ? null
            : Number(updatedAsset.purchasePrice),
        residualValue:
          updatedAsset.residualValue === null
            ? null
            : Number(updatedAsset.residualValue),
      },
    });
  } catch (error) {
    console.error("FINANCE_SETTINGS_UPDATE_ERROR:", error);

    return NextResponse.json(
      { error: "Failed to update depreciation settings." },
      { status: 500 }
    );
  }
}
