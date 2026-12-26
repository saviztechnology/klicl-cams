
import { NextRequest, NextResponse, connection } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  await connection();

  try {
    const session = await auth();

    if (!session?.user?.id || session.user.role !== "MANAGING_DIRECTOR") {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 403 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, role: true, isActive: true },
    });

    if (!user || !user.isActive || user.role !== "MANAGING_DIRECTOR") {
      return NextResponse.json(
        { success: false, message: "Account inactive or unauthorized." },
        { status: 403 }
      );
    }

    const params = request.nextUrl.searchParams;
    const type = params.get("type") || "assets";
    const from = params.get("from");
    const to = params.get("to");

    const startDate = from ? new Date(`${from}T00:00:00.000Z`) : undefined;
    const endDate = to ? new Date(`${to}T23:59:59.999Z`) : undefined;

    if (
      (startDate && Number.isNaN(startDate.getTime())) ||
      (endDate && Number.isNaN(endDate.getTime())) ||
      (startDate && endDate && startDate > endDate)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid date range." },
        { status: 400 }
      );
    }

    const dateFilter = startDate || endDate
      ? { gte: startDate, lte: endDate }
      : undefined;

    let data: unknown[] = [];

    switch (type) {
      case "assets":
      case "financial": {
        const assets = await prisma.asset.findMany({
          where: {
            ...(dateFilter ? { purchaseDate: dateFilter } : {}),
            ...(type === "financial" ? { status: { not: "DISPOSED" } } : {}),
          },
          include: {
            category: true,
            department: true,
            location: true,
            depreciationRecords: {
              orderBy: { period: "desc" },
              take: 1,
            },
          },
          orderBy: { purchaseDate: "desc" },
        });

        data = assets.map((asset) => {
          const latest = asset.depreciationRecords[0];
          return {
            assetCode: asset.assetCode,
            name: asset.name,
            manufacturer: asset.manufacturer,
            model: asset.model,
            serialNumber: asset.serialNumber,
            category: asset.category?.name,
            department: asset.department?.name,
            location: asset.location?.name,
            purchaseDate: asset.purchaseDate,
            purchasePrice: Number(asset.purchasePrice),
            currency: asset.currency,
            status: asset.status,
            condition: asset.condition,
            accumulatedDepreciation: latest
              ? Number(latest.accumulatedDepreciation)
              : 0,
            bookValue: latest
              ? Number(latest.bookValue)
              : Number(asset.purchasePrice),
            depreciationPeriod: latest?.period ?? "No depreciation record",
          };
        });
        break;
      }

      case "maintenance": {
        data = await prisma.maintenance.findMany({
          where: dateFilter ? { createdAt: dateFilter } : {},
          include: {
            asset: {
              select: { assetCode: true, name: true, status: true },
            },
          },
          orderBy: { createdAt: "desc" },
        });
        break;
      }

      case "disposals": {
        data = await prisma.assetDisposalRequest.findMany({
          where: dateFilter ? { submittedAt: dateFilter } : {},
          include: {
            asset: {
              include: {
                category: true,
                department: true,
                location: true,
              },
            },
          },
          orderBy: { submittedAt: "desc" },
        });
        break;
      }

      case "movements": {
        data = await prisma.assetMovement.findMany({
          where: dateFilter
            ? { requestedAt: dateFilter }
            : {},
          include: {
            asset: {
              select: { assetCode: true, name: true },
            },
            requestedBy: {
              select: { id: true, fullName: true, username: true },
            },
            reviewedBy: {
              select: { id: true, fullName: true, username: true },
            },
            fromDepartment: { select: { name: true } },
            toDepartment: { select: { name: true } },
            fromLocation: { select: { name: true } },
            toLocation: { select: { name: true } },
          },
          orderBy: { requestedAt: "desc" },
        });
        break;
      }

      case "audit": {
        data = await prisma.auditLog.findMany({
          where: dateFilter ? { createdAt: dateFilter } : {},
          include: {
            performedByUser: {
              select: { fullName: true, username: true, role: true },
            },
            performedBy: {
              select: { fullName: true, employeeNo: true },
            },
          },
          orderBy: { createdAt: "desc" },
        });
        break;
      }

      default:
        return NextResponse.json(
          { success: false, message: "Unknown report type." },
          { status: 400 }
        );
    }

    return NextResponse.json({
      success: true,
      type,
      count: data.length,
      data,
    });
  } catch (error) {
    console.error("MANAGING DIRECTOR REPORT ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Failed to generate report." },
      { status: 500 }
    );
  }
}
