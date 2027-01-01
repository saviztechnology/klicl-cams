import { prisma } from "./src/lib/prisma";
import { compare } from "bcryptjs";

async function main() {
  const user = await prisma.user.findUnique({
    where: { username: "admin@klicl" },
    select: { passwordHash: true },
  });

  if (!user) throw new Error("Admin not found");

  const valid = await compare(
    process.env.ADMIN_TEST_PASSWORD!,
    user.passwordHash
  );

  console.log("Password verification:", valid ? "MATCH" : "NO MATCH");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
