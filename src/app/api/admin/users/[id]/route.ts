
import { NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const HEAD_ROLES = [
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
] as const;

const VALID_ROLES = [
  "SYSTEM_ADMIN",
  "MANAGING_DIRECTOR",
  "HEAD_OF_ICT",
  "HCAM",
  "HEAD_OF_MAINTENANCE_SERVICE",
  "HEAD_OF_FINANCE",
  "FINANCE_OFFICER",
  "SUBORDINATE",
] as const;

type UserRole = (typeof VALID_ROLES)[number];

type Action =
  | "UPDATE_DETAILS"
  | "TOGGLE_STATUS"
  | "RESET_PASSWORD";

const HEAD_CATEGORY_CODES: Record<string, string[]> = {
  HEAD_OF_ICT: ["ICT"],
  HCAM: ["FUR", "BLD", "VEH"],
  HEAD_OF_MAINTENANCE_SERVICE: ["ELEC", "MACH", "PROD"],
};

async function getAdmin() {
  const session = await auth();

  if (!session?.user?.id || session.user.role !== "SYSTEM_ADMIN") {
    return null;
  }

  const admin = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      role: true,
      isActive: true,
    },
  });

  if (!admin || !admin.isActive || admin.role !== "SYSTEM_ADMIN") {
    return null;
  }

  return admin;
}

function badRequest(message: string, status = 400) {
  return NextResponse.json(
    { success: false, message },
    { status }
  );
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return badRequest("Huna ruhusa ya kufanya kitendo hiki.", 403);
    }

    const { id } = await context.params;
    const body = await request.json();
    const action = body.action as Action;

    const target = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        managerId: true,
        employeeId: true,
        _count: {
          select: { subordinates: true },
        },
      },
    });

    if (!target) {
      return badRequest("Mtumiaji huyu hakupatikana.", 404);
    }

    // 1. UPDATE USER DETAILS
    if (action === "UPDATE_DETAILS") {
      const username =
        typeof body.username === "string"
          ? body.username.trim()
          : "";

      const fullName =
        typeof body.fullName === "string"
          ? body.fullName.trim()
          : "";

      const role = body.role as UserRole;

      const employeeId =
        typeof body.employeeId === "string" && body.employeeId
          ? body.employeeId
          : null;

      const managerId =
        typeof body.managerId === "string" && body.managerId
          ? body.managerId
          : null;

      if (!username || !fullName || !role) {
        return badRequest("Jina, username na role vinahitajika.");
      }

      if (username.length < 3 || username.length > 50) {
        return badRequest("Username iwe na herufi 3 hadi 50.");
      }

      if (!VALID_ROLES.includes(role)) {
        return badRequest("Role uliyochagua si sahihi.");
      }

      if (target.id === admin.id && role !== "SYSTEM_ADMIN") {
        return badRequest(
          "Huwezi kubadilisha role ya akaunti yako mwenyewe."
        );
      }

      if (
        HEAD_ROLES.includes(target.role as (typeof HEAD_ROLES)[number]) &&
        target.role !== role &&
        target._count.subordinates > 0
      ) {
        return badRequest(
          "Hamisha Subordinates wote kwenda kwa Head Custodian mwingine kabla ya kubadilisha role."
        );
      }

      const duplicateUsername = await prisma.user.findFirst({
        where: {
          username,
          NOT: { id },
        },
        select: { id: true },
      });

      if (duplicateUsername) {
        return badRequest("Username hii tayari inatumika.", 409);
      }

      if (HEAD_ROLES.includes(role as (typeof HEAD_ROLES)[number])) {
        const duplicateHead = await prisma.user.findFirst({
          where: {
            role,
            NOT: { id },
          },
          select: { id: true },
        });

        if (duplicateHead) {
          return badRequest(
            "Tayari kuna akaunti nyingine yenye nafasi hii ya Head Custodian.",
            409
          );
        }
      }

      if (employeeId) {
        const employee = await prisma.employee.findUnique({
          where: { id: employeeId },
          include: {
            user: {
              select: { id: true },
            },
          },
        });

        if (!employee || !employee.isActive) {
          return badRequest(
            "Mfanyakazi huyu hayupo au hafanyi kazi."
          );
        }

        if (employee.user && employee.user.id !== target.id) {
          return badRequest(
            "Mfanyakazi huyu tayari ameunganishwa na akaunti nyingine.",
            409
          );
        }
      }

      if (role === "SUBORDINATE") {
        if (!managerId) {
          return badRequest(
            "Chagua Head Custodian wa kusimamia Subordinate."
          );
        }

        if (managerId === target.id) {
          return badRequest(
            "Mtumiaji hawezi kujisimamia mwenyewe."
          );
        }

        const manager = await prisma.user.findUnique({
          where: { id: managerId },
          select: {
            id: true,
            role: true,
            isActive: true,
            _count: {
              select: { subordinates: true },
            },
          },
        });

        if (
          !manager ||
          !manager.isActive ||
          !HEAD_ROLES.includes(
            manager.role as (typeof HEAD_ROLES)[number]
          )
        ) {
          return badRequest(
            "Head Custodian aliyechaguliwa si sahihi au hafanyi kazi."
          );
        }

        const managerCount = await prisma.user.count({
          where: {
            managerId,
            id: { not: target.id },
          },
        });

        if (managerCount >= 5) {
          return badRequest(
            "Head Custodian huyu tayari ana Subordinates watano.",
            409
          );
        }
      }

      const oldHeadRole = HEAD_ROLES.includes(
        target.role as (typeof HEAD_ROLES)[number]
      );

      const newHeadRole = HEAD_ROLES.includes(
        role as (typeof HEAD_ROLES)[number]
      );

      const newCategoryCodes = HEAD_CATEGORY_CODES[role] ?? [];

      const updated = await prisma.$transaction(async (tx) => {
        if (newHeadRole) {
          const categories = await tx.assetCategory.findMany({
            where: {
              code: { in: newCategoryCodes },
            },
            select: {
              code: true,
              headCustodianId: true,
            },
          });

          const missingCodes = newCategoryCodes.filter(
            (code) => !categories.some((category) => category.code === code)
          );

          if (missingCodes.length > 0) {
            throw new Error(
              `Missing categories: ${missingCodes.join(", ")}`
            );
          }

          const assignedElsewhere = categories.filter(
            (category) =>
              category.headCustodianId &&
              category.headCustodianId !== target.id
          );

          if (assignedElsewhere.length > 0) {
            throw new Error(
              "Moja au zaidi ya categories hizi tayari yamekabidhiwa kwa Head Custodian mwingine."
            );
          }
        }

        if (oldHeadRole && target.role !== role) {
          await tx.assetCategory.updateMany({
            where: { headCustodianId: target.id },
            data: { headCustodianId: null },
          });
        }

        const updatedUser = await tx.user.update({
          where: { id },
          data: {
            username,
            fullName,
            role,
            employeeId,
            managerId: role === "SUBORDINATE" ? managerId : null,
          },
          select: {
            id: true,
            username: true,
            fullName: true,
            role: true,
            isActive: true,
            managerId: true,
            employeeId: true,
          },
        });

        if (newHeadRole) {
          await tx.assetCategory.updateMany({
            where: {
              code: { in: newCategoryCodes },
              OR: [
                { headCustodianId: null },
                { headCustodianId: target.id },
              ],
            },
            data: { headCustodianId: target.id },
          });
        }

        await tx.auditLog.create({
          data: {
            action: "UPDATE_USER",
            entity: "User",
            entityId: target.id,
            performedByUserId: admin.id,
            description: `Admin updated user account ${target.username}.`,
            metadata: {
              oldUsername: target.username,
              newUsername: username,
              oldRole: target.role,
              newRole: role,
              employeeId,
              managerId: role === "SUBORDINATE" ? managerId : null,
            },
          },
        });

        return updatedUser;
      });

      return NextResponse.json({
        success: true,
        message: "Taarifa za mtumiaji zimebadilishwa.",
        user: updated,
      });
    }

    // 2. ACTIVATE / DEACTIVATE ACCOUNT
    if (action === "TOGGLE_STATUS") {
      if (typeof body.isActive !== "boolean") {
        return badRequest("Hali mpya ya akaunti haijatumwa.");
      }

      if (target.id === admin.id && body.isActive === false) {
        return badRequest(
          "Huwezi kusimamisha akaunti unayotumia sasa."
        );
      }

      if (target.isActive && body.isActive === false) {
        if (
          HEAD_ROLES.includes(
            target.role as (typeof HEAD_ROLES)[number]
          ) &&
          target._count.subordinates > 0
        ) {
          return badRequest(
            "Hamisha Subordinates wote kabla ya kusimamisha akaunti ya Head Custodian."
          );
        }

        if (target.role === "SYSTEM_ADMIN") {
          const activeAdmins = await prisma.user.count({
            where: {
              role: "SYSTEM_ADMIN",
              isActive: true,
            },
          });

          if (activeAdmins <= 1) {
            return badRequest(
              "Huwezi kusimamisha System Admin wa mwisho."
            );
          }
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id },
          data: { isActive: body.isActive },
          select: {
            id: true,
            username: true,
            fullName: true,
            role: true,
            isActive: true,
          },
        });

        await tx.auditLog.create({
          data: {
            action: body.isActive ? "ACTIVATE_USER" : "DEACTIVATE_USER",
            entity: "User",
            entityId: target.id,
            performedByUserId: admin.id,
            description: `Admin ${body.isActive ? "activated" : "deactivated"} user account ${target.username}.`,
            metadata: {
              username: target.username,
              previousStatus: target.isActive,
              newStatus: body.isActive,
            },
          },
        });

        return user;
      });

      return NextResponse.json({
        success: true,
        message: body.isActive
          ? "Akaunti imewezeshwa."
          : "Akaunti imesimamishwa.",
        user: updated,
      });
    }

    // 3. RESET PASSWORD
    if (action === "RESET_PASSWORD") {
      const password =
        typeof body.password === "string" ? body.password : "";

      if (password.length < 8) {
        return badRequest(
          "Password mpya lazima iwe na angalau herufi 8."
        );
      }

      const passwordHash = await hash(password, 12);

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id },
          data: { passwordHash },
        });

        await tx.auditLog.create({
          data: {
            action: "RESET_USER_PASSWORD",
            entity: "User",
            entityId: target.id,
            performedByUserId: admin.id,
            description: `Admin reset password for user account ${target.username}.`,
            metadata: {
              username: target.username,
            },
          },
        });
      });

      return NextResponse.json({
        success: true,
        message: "Password mpya imewekwa kikamilifu.",
      });
    }

    return badRequest("Kitendo ulichochagua hakitambuliki.");
  } catch (error) {
    console.error("ADMIN USER PATCH ERROR:", error);

    const message =
      error instanceof Error ? error.message : "";

    if (
      message.startsWith("Missing categories:") ||
      message.includes("categories hizi tayari")
    ) {
      return badRequest(message, 409);
    }

    return badRequest(
      "Imeshindikana kusimamia akaunti. Kagua taarifa na ujaribu tena.",
      500
    );
  }
}
