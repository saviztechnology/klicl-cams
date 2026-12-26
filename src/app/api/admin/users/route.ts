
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

const HEAD_CATEGORY_CODES: Record<string, string[]> = {
  HEAD_OF_ICT: ["ICT"],
  HCAM: ["FUR", "BLD", "VEH"],
  HEAD_OF_MAINTENANCE_SERVICE: ["ELEC", "MACH", "PROD"],
};

function isHeadRole(role: string): boolean {
  return HEAD_ROLES.includes(role as (typeof HEAD_ROLES)[number]);
}

function isValidRole(role: unknown): role is UserRole {
  return (
    typeof role === "string" &&
    VALID_ROLES.includes(role as UserRole)
  );
}

function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    { success: false, message },
    { status }
  );
}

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

async function validateEmployee(
  employeeId: string | null,
  currentUserId?: string
) {
  if (!employeeId) return null;

  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    select: {
      id: true,
      isActive: true,
      user: {
        select: { id: true },
      },
    },
  });

  if (!employee || !employee.isActive) {
    return "Mfanyakazi huyu hayupo au hafanyi kazi.";
  }

  if (employee.user && employee.user.id !== currentUserId) {
    return "Mfanyakazi huyu tayari ana akaunti nyingine.";
  }

  return null;
}

async function validateManager(
  role: UserRole,
  managerId: string | null,
  currentUserId?: string
) {
  if (role !== "SUBORDINATE") {
    return null;
  }

  if (!managerId) {
    return "Chagua Head Custodian wa kusimamia mtumiaji huyu.";
  }

  if (managerId === currentUserId) {
    return "Mtumiaji hawezi kuwa msimamizi wake mwenyewe.";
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
    !isHeadRole(manager.role)
  ) {
    return "Head Custodian aliyechaguliwa si sahihi au hafanyi kazi.";
  }

  const currentUser = currentUserId
    ? await prisma.user.findUnique({
        where: { id: currentUserId },
        select: { managerId: true },
      })
    : null;

  const alreadyReportsToManager =
    currentUser?.managerId === managerId;

  if (
    manager._count.subordinates >= 5 &&
    !alreadyReportsToManager
  ) {
    return "Head Custodian huyu tayari ana Subordinates watano.";
  }

  return null;
}

async function syncHeadCategories(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
  oldRole: string,
  newRole: string
) {
  if (isHeadRole(oldRole) && oldRole !== newRole) {
    await tx.assetCategory.updateMany({
      where: { headCustodianId: userId },
      data: { headCustodianId: null },
    });
  }

  const categoryCodes = HEAD_CATEGORY_CODES[newRole];

  if (categoryCodes) {
    await tx.assetCategory.updateMany({
      where: { code: { in: categoryCodes } },
      data: { headCustodianId: userId },
    });
  }
}

// GET: List users and management statistics
export async function GET() {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return errorResponse(
        "Huna ruhusa ya kufanya kitendo hiki.",
        403
      );
    }

    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        managerId: true,
        employeeId: true,
        createdAt: true,
        updatedAt: true,
        manager: {
          select: {
            id: true,
            fullName: true,
            role: true,
          },
        },
        employee: {
          select: {
            id: true,
            employeeNo: true,
            fullName: true,
            jobTitle: true,
            department: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        _count: {
          select: {
            subordinates: true,
          },
        },
      },
    });

    const [
      totalUsers,
      activeUsers,
      inactiveUsers,
      employees,
      headCounts,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { isActive: true } }),
      prisma.user.count({ where: { isActive: false } }),
      prisma.employee.findMany({
        where: {
          isActive: true,
          user: null,
        },
        orderBy: { fullName: "asc" },
        select: {
          id: true,
          employeeNo: true,
          fullName: true,
          jobTitle: true,
          department: {
            select: { name: true },
          },
        },
      }),
      prisma.user.groupBy({
        by: ["role"],
        _count: { _all: true },
      }),
    ]);

    const roleCounts = Object.fromEntries(
      headCounts.map((item) => [
        item.role,
        item._count._all,
      ])
    );

    const headCustodians = users.filter((user) =>
      isHeadRole(user.role)
    );

    return NextResponse.json({
      success: true,
      users,
      employees,
      statistics: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        roleCounts,
        headCustodians: headCustodians.length,
      },
    });
  } catch (error) {
    console.error("ADMIN USERS GET ERROR:", error);

    return errorResponse(
      "Imeshindikana kupata taarifa za watumiaji.",
      500
    );
  }
}

// POST: Create a user account
export async function POST(request: Request) {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return errorResponse(
        "Huna ruhusa ya kufanya kitendo hiki.",
        403
      );
    }

    const body = await request.json();

    const username =
      typeof body.username === "string"
        ? body.username.trim()
        : "";

    const fullName =
      typeof body.fullName === "string"
        ? body.fullName.trim()
        : "";

    const password =
      typeof body.password === "string"
        ? body.password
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

    if (!username || !fullName || !password || !role) {
      return errorResponse(
        "Username, jina kamili, password na role vinahitajika."
      );
    }

    if (username.length < 3 || username.length > 50) {
      return errorResponse(
        "Username iwe na herufi 3 hadi 50."
      );
    }

    if (password.length < 8) {
      return errorResponse(
        "Password lazima iwe na angalau herufi 8."
      );
    }

    if (!isValidRole(role)) {
      return errorResponse("Role uliyochagua si sahihi.");
    }

    const existingUser = await prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });

    if (existingUser) {
      return errorResponse(
        "Username hii tayari inatumika.",
        409
      );
    }

    const employeeError = await validateEmployee(employeeId);

    if (employeeError) {
      return errorResponse(employeeError);
    }

    if (isHeadRole(role)) {
      const existingHead = await prisma.user.findFirst({
        where: { role },
        select: { id: true },
      });

      if (existingHead) {
        return errorResponse(
          `Tayari kuna akaunti ya ${role}. Nafasi hii ina Head Custodian mmoja tu.`,
          409
        );
      }
    }

    const managerError = await validateManager(
      role,
      managerId
    );

    if (managerError) {
      return errorResponse(managerError, 409);
    }

    const passwordHash = await hash(password, 12);

    const newUser = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          username,
          fullName,
          passwordHash,
          role,
          isActive: true,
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
          createdAt: true,
        },
      });

      const categoryCodes = HEAD_CATEGORY_CODES[role];

      if (categoryCodes) {
        await tx.assetCategory.updateMany({
          where: { code: { in: categoryCodes } },
          data: { headCustodianId: created.id },
        });
      }

      await tx.auditLog.create({
        data: {
          action: "CREATE_USER",
          entity: "User",
          entityId: created.id,
          performedByUserId: admin.id,
          description: `Admin created user account ${created.username} with role ${created.role}.`,
          metadata: {
            username: created.username,
            role: created.role,
            employeeId: created.employeeId,
            managerId: created.managerId,
          },
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        message: "Akaunti imeundwa kikamilifu.",
        user: newUser,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("ADMIN USERS POST ERROR:", error);

    return errorResponse(
      "Imeshindikana kuunda akaunti.",
      500
    );
  }
}

// PATCH: Edit user, activate/deactivate, or reset password
export async function PATCH(request: Request) {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return errorResponse(
        "Huna ruhusa ya kufanya kitendo hiki.",
        403
      );
    }

    const body = await request.json();

    const id =
      typeof body.id === "string" ? body.id : "";

    if (!id) {
      return errorResponse("User ID inahitajika.");
    }

    const existing = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        fullName: true,
        role: true,
        isActive: true,
        employeeId: true,
        managerId: true,
        _count: {
          select: { subordinates: true },
        },
      },
    });

    if (!existing) {
      return errorResponse(
        "Akaunti haijapatikana.",
        404
      );
    }

    const username =
      body.username === undefined
        ? existing.username
        : typeof body.username === "string"
          ? body.username.trim()
          : "";

    const fullName =
      body.fullName === undefined
        ? existing.fullName
        : typeof body.fullName === "string"
          ? body.fullName.trim()
          : "";

    const role =
      body.role === undefined
        ? (existing.role as UserRole)
        : body.role;

    const employeeId =
      body.employeeId === undefined
        ? existing.employeeId
        : typeof body.employeeId === "string" && body.employeeId
          ? body.employeeId
          : null;

    const managerId =
      body.managerId === undefined
        ? existing.managerId
        : typeof body.managerId === "string" && body.managerId
          ? body.managerId
          : null;

    const isActive =
      body.isActive === undefined
        ? existing.isActive
        : body.isActive;

    const password =
      typeof body.password === "string"
        ? body.password
        : "";

    if (!username || username.length < 3 || username.length > 50) {
      return errorResponse(
        "Username iwe na herufi 3 hadi 50."
      );
    }

    if (!fullName) {
      return errorResponse("Jina kamili linahitajika.");
    }

    if (!isValidRole(role)) {
      return errorResponse("Role uliyochagua si sahihi.");
    }

    if (typeof isActive !== "boolean") {
      return errorResponse(
        "Hali ya akaunti si sahihi."
      );
    }

    if (password && password.length < 8) {
      return errorResponse(
        "Password mpya lazima iwe na angalau herufi 8."
      );
    }

    if (id === admin.id && !isActive) {
      return errorResponse(
        "Huwezi kuzima akaunti unayotumia sasa."
      );
    }

    if (id === admin.id && role !== "SYSTEM_ADMIN") {
      return errorResponse(
        "Huwezi kuondoa SYSTEM_ADMIN role kwenye akaunti unayotumia sasa."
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
      return errorResponse(
        "Username hii tayari inatumiwa na akaunti nyingine.",
        409
      );
    }

    const employeeError = await validateEmployee(
      employeeId,
      id
    );

    if (employeeError) {
      return errorResponse(employeeError);
    }

    if (isHeadRole(role)) {
      const existingHead = await prisma.user.findFirst({
        where: {
          role,
          NOT: { id },
        },
        select: { id: true },
      });

      if (existingHead) {
        return errorResponse(
          `Tayari kuna akaunti nyingine ya ${role}. Nafasi hii ina Head Custodian mmoja tu.`,
          409
        );
      }
    }

    if (role === "SUBORDINATE") {
      const managerError = await validateManager(
        role,
        managerId,
        id
      );

      if (managerError) {
        return errorResponse(managerError, 409);
      }
    }

    // A manager with subordinates cannot be deactivated.
    if (
      !isActive &&
      isHeadRole(existing.role) &&
      existing._count.subordinates > 0
    ) {
      return errorResponse(
        "Hamwezi kuzima Head Custodian mwenye Subordinates. Hamisheni au shughulikieni timu yake kwanza.",
        409
      );
    }

    // Do not deactivate the last active SYSTEM_ADMIN.
    if (
      existing.role === "SYSTEM_ADMIN" &&
      existing.isActive &&
      !isActive
    ) {
      const activeAdmins = await prisma.user.count({
        where: {
          role: "SYSTEM_ADMIN",
          isActive: true,
        },
      });

      if (activeAdmins <= 1) {
        return errorResponse(
          "Huwezi kuzima SYSTEM_ADMIN wa mwisho kwenye mfumo.",
          409
        );
      }
    }

    const passwordHash = password
      ? await hash(password, 12)
      : undefined;


const updatedUser = await prisma.$transaction(async (tx) => {
  const previousManager = existing.managerId
    ? await tx.user.findUnique({
        where: { id: existing.managerId },
        select: { id: true, fullName: true },
      })
    : null;

  const nextManager = managerId
    ? await tx.user.findUnique({
        where: { id: managerId },
        select: { id: true, fullName: true },
      })
    : null;

  const updated = await tx.user.update({
    where: { id },
    data: {
      username,
      fullName,
      role,
      employeeId,
      managerId: role === "SUBORDINATE" ? managerId : null,
      isActive,
      ...(passwordHash ? { passwordHash } : {}),
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      role: true,
      isActive: true,
      employeeId: true,
      managerId: true,
      updatedAt: true,
    },
  });

  await syncHeadCategories(
    tx,
    id,
    existing.role,
    role
  );

  const changes: string[] = [];

  if (existing.username !== username) changes.push("username");
  if (existing.fullName !== fullName) changes.push("fullName");
  if (existing.role !== role) changes.push("role");
  if (existing.employeeId !== employeeId) changes.push("employee");
  if (existing.managerId !== updated.managerId) changes.push("manager");
  if (existing.isActive !== isActive) changes.push("account status");
  if (passwordHash) changes.push("password reset");

  const managerChanged = existing.managerId !== updated.managerId;

  let assignmentAction: string | null = null;

  if (managerChanged) {
    if (!existing.managerId && updated.managerId) {
      assignmentAction = "ASSIGN_SUBORDINATE";
    } else if (existing.managerId && updated.managerId) {
      assignmentAction = "TRANSFER_SUBORDINATE";
    } else if (existing.managerId && !updated.managerId) {
      assignmentAction = "UNASSIGN_SUBORDINATE";
    }
  }

  const auditDescription = assignmentAction
    ? `${assignmentAction}: ${updated.fullName} assigned from ${
        previousManager?.fullName ?? "No previous Head Custodian"
      } to ${
        nextManager?.fullName ?? "No Head Custodian"
      }.`
    : `Admin updated user account ${updated.username}. Changes: ${
        changes.join(", ") || "No changes"
      }.`;

  await tx.auditLog.create({
    data: {
      action: assignmentAction ??
        (passwordHash
          ? "UPDATE_USER_AND_RESET_PASSWORD"
          : "UPDATE_USER"),
      entity: "User",
      entityId: id,
      performedByUserId: admin.id,
      description: auditDescription,
      metadata: {
        changes,
        username: updated.username,
        fullName: updated.fullName,
        role: updated.role,
        isActive: updated.isActive,
        employeeId: updated.employeeId,
        managerId: updated.managerId,

        assignment: managerChanged
          ? {
              subordinateId: updated.id,
              subordinateName: updated.fullName,
              previousManagerId: previousManager?.id ?? null,
              previousManagerName: previousManager?.fullName ?? null,
              newManagerId: nextManager?.id ?? null,
              newManagerName: nextManager?.fullName ?? null,
            }
          : null,
      },
    },
  });

  return updated;
});


    return NextResponse.json({
      success: true,
      message: passwordHash
        ? "Taarifa zimehifadhiwa na password imebadilishwa."
        : "Taarifa za akaunti zimebadilishwa kikamilifu.",
      user: updatedUser,
    });
  } catch (error) {
    console.error("ADMIN USERS PATCH ERROR:", error);

    const code = (error as { code?: string })?.code;

    if (code === "P2002") {
      return errorResponse(
        "Username au mfanyakazi huyu tayari ameunganishwa na akaunti nyingine.",
        409
      );
    }

    return errorResponse(
      "Imeshindikana kubadilisha taarifa za akaunti.",
      500
    );
  }
}

// DELETE: Permanently delete a user account
export async function DELETE(request: Request) {
  try {
    const admin = await getAdmin();

    if (!admin) {
      return errorResponse(
        "Huna ruhusa ya kufanya kitendo hiki.",
        403
      );
    }

    const body = await request.json();

    const id =
      typeof body.id === "string" ? body.id : "";

    if (!id) {
      return errorResponse("User ID inahitajika.");
    }

    if (id === admin.id) {
      return errorResponse(
        "Huwezi kufuta akaunti unayotumia sasa."
      );
    }

    const target = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        role: true,
        isActive: true,
        _count: {
          select: { subordinates: true },
        },
      },
    });

    if (!target) {
      return errorResponse(
        "Akaunti haijapatikana.",
        404
      );
    }

    // Head Custodians own asset categories. Preserve that ownership.
    if (isHeadRole(target.role)) {
      return errorResponse(
        "Head Custodian hawezi kufutwa moja kwa moja kwa sababu anamiliki Asset Categories. Zima akaunti badala yake au fanya utaratibu rasmi wa kubadilisha umiliki wa categories.",
        409
      );
    }

    if (target._count.subordinates > 0) {
      return errorResponse(
        "Akaunti hii ina Subordinates. Hamisheni Subordinates hao kabla ya kufuta akaunti.",
        409
      );
    }

    if (target.role === "SYSTEM_ADMIN" && target.isActive) {
      const activeAdmins = await prisma.user.count({
        where: {
          role: "SYSTEM_ADMIN",
          isActive: true,
        },
      });

      if (activeAdmins <= 1) {
        return errorResponse(
          "Huwezi kufuta SYSTEM_ADMIN wa mwisho kwenye mfumo.",
          409
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      // Preserve an audit record of the deletion before removing the account.
      await tx.auditLog.create({
        data: {
          action: "DELETE_USER",
          entity: "User",
          entityId: target.id,
          performedByUserId: admin.id,
          description: `Admin deleted user account ${target.username}.`,
          metadata: {
            username: target.username,
            role: target.role,
            deletedUserId: target.id,
          },
        },
      });

      await tx.user.delete({
        where: { id },
      });
    });

    return NextResponse.json({
      success: true,
      message: "Akaunti imefutwa kikamilifu.",
      deletedUserId: id,
    });
  } catch (error) {
    console.error("ADMIN USERS DELETE ERROR:", error);

    const code = (error as { code?: string })?.code;

    if (code === "P2003" || code === "P2014") {
      return errorResponse(
        "Akaunti hii ina historia au miamala inayotegemea mtumiaji. Haiwezi kufutwa bila kuathiri historia ya mfumo. Tumia Deactivate badala yake.",
        409
      );
    }

    return errorResponse(
      "Imeshindikana kufuta akaunti.",
      500
    );
  }
}
