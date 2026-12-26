
import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import { hash } from "bcryptjs";
import { prisma } from "../src/lib/prisma";

const rl = createInterface({ input: stdin, output: stdout });

const HEAD_CUSTODIANS = [
  {
    role: "HEAD_OF_ICT" as const,
    title: "HEAD OF ICT",
  },
  {
    role: "HCAM" as const,
    title: "HUMAN RESOURCE AND CAPITAL MANAGER",
  },
  {
    role: "HEAD_OF_MAINTENANCE_SERVICE" as const,
    title: "HEAD OF MAINTENANCE AND SERVICE",
  },
];

function ask(question: string): Promise<string> {
  return new Promise((resolve) => rl.question(question, resolve));
}

function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
      reject(new Error("Tumia terminal ya kawaida kuendesha script hii."));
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

      if (char >= " ") answer += char;
    };

    stdin.on("data", onData);
  });
}

async function main() {
  console.log("\nKLICL CAMS - Head Custodians Account Setup\n");

  for (const custodian of HEAD_CUSTODIANS) {
    const existing = await prisma.user.findFirst({
      where: { role: custodian.role },
    });

    if (existing) {
      console.log(`${custodian.title}: tayari ipo. Inarukwa.`);
      continue;
    }

    console.log(`\n--- ${custodian.title} ---`);

    const username = (await ask("Username: ")).trim();
    const fullName = (await ask("Full name: ")).trim();
    const password = await askHidden("Password: ");
    const confirmPassword = await askHidden("Confirm password: ");

    if (!username || !fullName) {
      throw new Error("Username na full name vinahitajika.");
    }

    if (password.length < 12) {
      throw new Error("Password lazima iwe na angalau herufi 12.");
    }

    if (password !== confirmPassword) {
      throw new Error("Passwords hazifanani.");
    }

    const existingUser = await prisma.user.findUnique({
      where: { username },
    });

    if (existingUser) {
      throw new Error(`Username ${username} tayari inatumika.`);
    }

    const passwordHash = await hash(password, 12);

    await prisma.user.create({
      data: {
        username,
        fullName,
        passwordHash,
        role: custodian.role,
        isActive: true,
      },
    });

    console.log(`${custodian.title} account created successfully.`);
  }

  console.log("\nHead Custodians setup imekamilika.");
}

main()
  .catch((error) => {
    console.error("\nSetup failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    rl.close();
    await prisma.$disconnect();
  });
