import { prisma } from "../src/lib/prisma";

async function main() {
  const categories = await prisma.assetCategory.findMany({
    orderBy: { name: "asc" },
    select: {
      name: true,
      code: true,
      headCustodianId: true,
    },
  });

  console.table(categories);
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
