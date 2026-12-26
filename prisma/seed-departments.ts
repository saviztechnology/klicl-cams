
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import "dotenv/config";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const departments = [
  {
    name: "ADMINISTRATION",
    code: "ADMIN",
    description: "Administration Department",
  },
  {
    name: "PRODUCTION",
    code: "PROD",
    description: "Production Department",
  },
  {
    name: "FINANCE",
    code: "FIN",
    description: "Finance Department",
  },
  {
    name: "PROCUREMENT",
    code: "PROC",
    description: "Procurement Department",
  },
  {
    name: "ICT",
    code: "ICT",
    description: "Information and Communication Technology Department",
  },
  {
    name: "ENGINEERING",
    code: "ENG",
    description: "Engineering Department",
  },
  {
    name: "MANUFACTURING",
    code: "MFG",
    description: "Manufacturing Department",
  },
  {
    name: "HEALTH, SAFETY, ENVIRONMENT AND QUALITY",
    code: "HSEQ",
    description: "Health, Safety, Environment and Quality Department",
  },
  {
    name: "INTERNAL AUDIT AND RISK MANAGEMENT",
    code: "IARM",
    description: "Internal Audit and Risk Management Department",
  },
  {
    name: "LEGAL UNIT",
    code: "LEGAL",
    description: "Legal Unit",
  },
  {
    name: "SALES AND MARKETING",
    code: "SM",
    description: "Sales and Marketing Department",
  },
];

async function main() {
  for (const department of departments) {
    await prisma.department.upsert({
      where: { code: department.code },
      update: {
        name: department.name,
        description: department.description,
      },
      create: department,
    });
  }

  console.log("Successfully seeded 11 KLICL departments.");
}

main()
  .catch((error) => {
    console.error("Department seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
