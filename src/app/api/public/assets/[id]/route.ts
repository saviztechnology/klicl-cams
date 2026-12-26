
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RouteContext) {
  try {
    const { id } = await params;

    const asset = await prisma.asset.findUnique({
      where: { id },
      select: {
        id: true,
        assetCode: true,
        name: true,
        manufacturer: true,
        model: true,
        status: true,
        condition: true,
        category: {
          select: {
            name: true,
          },
        },
      },
    });

    if (!asset) {
      return NextResponse.json(
        { success: false, message: "Asset not found." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        asset,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("PUBLIC_ASSET_GET_ERROR:", error);

    return NextResponse.json(
      { success: false, message: "Failed to load public asset details." },
      { status: 500 }
    );
  }
}
