import { prisma } from "./src/lib/prisma";

async function main() {
  const user = await prisma.user.findUnique({
    where: { username: "admin@klicl" },
    select: {
      id: true,
      username: true,
      fullName: true,
      role: true,
      isActive: true,
      passwordHash: true,
    },
  });

  console.log({
    found: !!user,
    username: user?.username ?? null,
    role: user?.role ?? null,
    isActive: user?.isActive ?? null,
    hasPasswordHash: !!user?.passwordHash,
  });
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
