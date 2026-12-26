
import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/prisma";

const rl = createInterface({ input: stdin, output: stdout });

function ask(question: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(question, resolve);
  });
}

function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
      reject(new Error("Tumia PowerShell terminal ya kawaida."));
      return;
    }

    stdout.write(question);
    let answer = "";

    stdin.setRawMode(true);
    stdin.resume();

    const onData = (data: Buffer) => {
      const char = data.toString("utf8");

      if (char === "\u0003") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        reject(new Error("Operation cancelled."));
        return;
      }

      if (char === "\r" || char === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        stdout.write("\n");
        resolve(answer);
        return;
      }

      if (char === "\u007f" || char === "\b") {
        answer = answer.slice(0, -1);
        return;
      }

      if (char >= " ") {
        answer += char;
      }
    };

    stdin.on("data", onData);
  });
}

async function main() {
  console.log("\nKLICL CAMS - Change Administrator Password\n");

  const username = (await ask("Admin username: ")).trim();

  const user = await prisma.user.findUnique({
    where: { username },
  });

  if (!user || user.role !== "SYSTEM_ADMIN") {
    throw new Error("SYSTEM_ADMIN account haijapatikana.");
  }

  if (!user.isActive) {
    throw new Error("Akaunti hii haijawezeshwa.");
  }

  const password = await askHidden("New password: ");
  const confirmPassword = await askHidden("Confirm new password: ");

  if (password.length < 12) {
    throw new Error("Password lazima iwe na angalau herufi 12.");
  }

  if (password !== confirmPassword) {
    throw new Error("Passwords hazifanani.");
  }

  const passwordHash = await hash(password, 12);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });

  console.log("\nAdministrator password changed successfully.");
}

main()
  .catch((error) => {
    console.error("\nOperation failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    rl.close();
    await prisma.$disconnect();
  });
