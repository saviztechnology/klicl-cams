import { prisma } from "../src/lib/prisma";

async function main() {
  const user = await prisma.user.findUnique({
    where: { username: "headict@klicl" },
    select: {
      username: true,
      fullName: true,
      role: true,
    },
  });

  console.log("\nHEAD OF ICT ACCOUNT:");
  console.log(user ?? "ACCOUNT NOT FOUND");
}

main()
  .catch(console.error)
  .finally(async () => {
    await prisma.$disconnect();
  });
