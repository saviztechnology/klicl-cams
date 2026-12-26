
import type { Prisma } from "../generated/prisma/client";

type TransactionClient = Prisma.TransactionClient;

/**
 * Converts a location name into a short, readable code.
 * Example: "MD's Office" -> "mdo"
 */
function makeShortName(name: string): string {
  const normalized = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .trim();

  const aliases: Record<string, string> = {
    "MD'S OFFICE": "mdo",
    "PS OFFICE": "pso",
    "ICT OFFICE": "ict",
    "FINANCE OFFICE": "fin",
    "FINANCE MANAGER OFFICE": "fmo",
    "HUMAN RESOURCE OFFICE": "hro",
    "ENGINEERING OFFICE": "eng",
    "LEGAL OFFICE": "leg",
    "BOARD ROOM": "br",
    "SERVER ROOM": "srv",
    "ADMINISTRATION BLOCK": "adm",
  };

  if (aliases[normalized]) {
    return aliases[normalized];
  }

  const words = normalized
    .replace(/[^A-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  return words.map((word) => word[0]).join("").toLowerCase();
}

/**
 * Creates a stable token for a main location.
 * Uses the database location code, with a special short code for Administration.
 */
function makeMainLocationCode(code: string, name: string): string {
  if (name.trim().toUpperCase() === "ADMINISTRATION BLOCK") {
    return "adm";
  }

  return code
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Generates the next KLICL asset code.
 *
 * IMPORTANT:
 * Call this function inside a Prisma transaction.
 *
 * Numbering restarts for each category + sublocation combination.
 * Generated codes are never reused, even if an old request was rejected.
 */
export async function generateAssetCode(
  tx: TransactionClient,
  categoryId: string,
  sublocationId: string
): Promise<string> {
  const [category, sublocation] = await Promise.all([
    tx.assetCategory.findUnique({
      where: { id: categoryId },
      select: {
        code: true,
        isActive: true,
      },
    }),

    tx.location.findUnique({
      where: { id: sublocationId },
      include: {
        parent: true,
      },
    }),
  ]);

  if (!category || !category.isActive) {
    throw new Error("Selected asset category is invalid or inactive.");
  }

  if (!sublocation || !sublocation.isActive || !sublocation.parent) {
    throw new Error("Select a valid active sublocation.");
  }

  if (!sublocation.parent.isActive) {
    throw new Error("The selected main location is inactive.");
  }

  if (!sublocation.code || !sublocation.parent.code) {
    throw new Error(
      "Both the main location and sublocation must have location codes."
    );
  }

  const categoryCode = category.code.toLowerCase();
  const mainCode = makeMainLocationCode(
    sublocation.parent.code,
    sublocation.parent.name
  );
  const subCode = makeShortName(sublocation.name);

  if (!categoryCode || !mainCode || !subCode) {
    throw new Error("Unable to generate an asset code from the selected data.");
  }

  const prefix = `klicl/${categoryCode}/${mainCode}/${subCode}-`;

    // Prevent simultaneous registrations from receiving duplicate asset codes.
  // Return an integer instead of PostgreSQL's native VOID type.
  await tx.$queryRaw`
    WITH lock_acquired AS MATERIALIZED (
      SELECT pg_advisory_xact_lock(
        hashtext('KLICL_CAM_ASSET_CODE'),
        hashtext(${prefix})
      )
    )
    SELECT 1::int AS locked
    FROM lock_acquired
  `;
  // Include all registration requests so rejected or approved codes are not reused.
  const [assets, requests] = await Promise.all([
    tx.asset.findMany({
      where: {
        assetCode: {
          startsWith: prefix,
        },
      },
      select: {
        assetCode: true,
      },
    }),

    tx.assetRegistrationRequest.findMany({
      where: {
        proposedAssetCode: {
          startsWith: prefix,
        },
      },
      select: {
        proposedAssetCode: true,
      },
    }),
  ]);

  let highestNumber = 0;

  const existingCodes = [
    ...assets.map((asset) => asset.assetCode),
    ...requests
      .map((request) => request.proposedAssetCode)
      .filter((code): code is string => Boolean(code)),
  ];

  for (const existingCode of existingCodes) {
    if (!existingCode.startsWith(prefix)) continue;

    const suffix = existingCode.slice(prefix.length);

    if (!/^\d+$/.test(suffix)) continue;

    const number = Number(suffix);

    if (Number.isSafeInteger(number) && number > highestNumber) {
      highestNumber = number;
    }
  }

  const nextNumber = highestNumber + 1;

  if (nextNumber > 9999) {
    throw new Error(
      `Asset numbering limit reached for ${prefix}.`
    );
  }

  return `${prefix}${String(nextNumber).padStart(4, "0")}`;
}
