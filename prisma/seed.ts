
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const categories = [
  {
    name: "ICT Equipment",
    code: "ICT",
    description: "Computers, printers, servers, networking and CCTV equipment",
  },
  {
    name: "Furniture",
    code: "FUR",
    description: "Office furniture, desks, chairs, cabinets and shelves",
  },
  {
    name: "Machinery",
    code: "MACH",
    description: "Industrial and production machinery",
  },
  {
    name: "Production Equipment & Tools",
    code: "PROD",
    description: "Trolleys, production tables, work benches and production tools",
  },
  {
    name: "Vehicles & Transport",
    code: "VEH",
    description: "Company vehicles, motorcycles and transport equipment",
  },
  {
    name: "Electrical & Power Equipment",
    code: "ELEC",
    description: "Generators, transformers, UPS and electrical equipment",
  },
  {
    name: "Buildings & Structures",
    code: "BLD",
    description: "Company buildings, factories, warehouses and other structures",
  },
];

const locations = [
  {
    name: "CUTTING SECTION",
    code: "CUT",
    type: "PRODUCTION_AREA" as const,
    children: ["Cutting Wing A", "Cutting Wing B", "Cutting Wing C"],
  },
  {
    name: "SEWING SECTION",
    code: "SEW",
    type: "PRODUCTION_AREA" as const,
    children: ["Gent's Line", "Ladies' Line", "Children's Line"],
  },
  {
    name: "LASTING SECTION",
    code: "LAS",
    type: "PRODUCTION_AREA" as const,
    children: [
      "Gent's Line",
      "Ladies' Line",
      "Children's Line",
      "Reserve",
    ],
  },
  {
    name: "WAREHOUSE BUILDING",
    code: "WH",
    type: "BUILDING" as const,
    children: [
      "Leather Articles",
      "Insole",
      "Soles",
      "Manufacturing Store A",
      "Manufacturing Store B",
      "Warehouse Open Space",
    ],
  },
  {
    name: "ADMINISTRATION BLOCK",
    code: "ADMIN",
    type: "BUILDING" as const,
    children: [
      "MD's Office",
      "PS Office",
      "Legal Office",
      "HCAM Office",
      "Internal Audit Office",
      "Finance Manager Office",
      "Board Room",
      "Finance Office",
    ],
  },
  {
    name: "LASTING BLOCK",
    code: "LAS-BLOCK",
    type: "BUILDING" as const,
    children: [
      "Engineering Office",
      "Shoe Designer Office",
      "Factory Supervisor Office",
      "Quality Office",
      "Health and Safety Office",
      "Chief Technician Office",
      "ICT Office",
      "Logistic Office",
      "Human Resource Office",
      "PMU Unit Office",
      "Marketing Office",
      "Head of SHEQ Office",
      "Corridor",
      "Head of Security Office",
      "Head of Factory Office",
      "Kitchen",
      "Server Room",
      "Sales and Marketing Manager Office",
      "Head of Manufacturing and Service",
      "Head of Service and Maintenance Office",
      "Production Manager Office",
    ],
  },
  {
    name: "WORKSHOP",
    code: "WORKSHOP",
    type: "BUILDING" as const,
    children: [],
  },
  {
    name: "TANNERY",
    code: "TANNERY",
    type: "BUILDING" as const,
    children: [
      "Raw Hide and Skin Section",
      "Beam House Section",
      "Crust Section",
      "Chemical Specialist Office",
    ],
  },
  {
    name: "ETP",
    code: "ETP",
    type: "BUILDING" as const,
    children: [],
  },
  {
    name: "POWER HOUSE",
    code: "POWER",
    type: "BUILDING" as const,
    children: [
      "Power House Shoe Factory",
      "Power House Tannery",
    ],
  },
  {
    name: "MILITARY FACTORY",
    code: "MILITARY",
    type: "BUILDING" as const,
    children: [
      "Cutting Section",
      "Sewing Section",
      "Lasting Section",
      "Vulcanizing Section",
      "Finishing Section",
      "Administrative Office",
      "Raw Material Secondary Store",
    ],
  },
];

function makeCode(value: string) {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

async function main() {
  // 1. Seed the seven asset categories
  for (const category of categories) {
    await prisma.assetCategory.upsert({
      where: { code: category.code },
      update: {
        name: category.name,
        description: category.description,
        isActive: true,
      },
      create: category,
    });
  }

  // 2. Remove the previous example locations, but only if unused
  const oldLocations = await prisma.location.findMany({
    where: {
      OR: [
        { code: "PROD-BLD" },
        { code: "ADMIN-BLD" },
        { code: { startsWith: "PROD-BLD-" } },
        { code: { startsWith: "ADMIN-BLD-" } },
      ],
    },
    select: { id: true, code: true },
  });

  if (oldLocations.length > 0) {
    const oldIds = oldLocations.map((location) => location.id);

    const usedAssets = await prisma.asset.count({
      where: { locationId: { in: oldIds } },
    });

    if (usedAssets === 0) {
      const childIds = oldLocations
        .filter((location) =>
          location.code !== "PROD-BLD" &&
          location.code !== "ADMIN-BLD"
        )
        .map((location) => location.id);

      if (childIds.length > 0) {
        await prisma.location.deleteMany({
          where: { id: { in: childIds } },
        });
      }

      await prisma.location.deleteMany({
        where: {
          code: { in: ["PROD-BLD", "ADMIN-BLD"] },
        },
      });
    } else {
      console.log(
        "Previous example locations were retained because assets are using them."
      );
    }
  }

  // 3. Seed main locations and their sub-locations
  for (const location of locations) {
    const parent = await prisma.location.upsert({
      where: { code: location.code },
      update: {
        name: location.name,
        type: location.type,
        isActive: true,
      },
      create: {
        name: location.name,
        code: location.code,
        type: location.type,
      },
    });

    for (const childName of location.children) {
      const childCode = `${location.code}-${makeCode(childName)}`;

      await prisma.location.upsert({
        where: { code: childCode },
        update: {
          name: childName,
          parentId: parent.id,
          type: "DEPARTMENT_AREA",
          isActive: true,
        },
        create: {
          name: childName,
          code: childCode,
          type: "DEPARTMENT_AREA",
          parentId: parent.id,
        },
      });
    }
  }

  console.log("Successfully seeded 7 asset categories.");
  console.log("Successfully seeded 11 KLICL main locations.");
  console.log("Successfully seeded 58 sub-locations.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
