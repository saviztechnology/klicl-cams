
import type { ReactNode } from "react";
import { Suspense } from "react";
import { connection } from "next/server";
import { auth } from "@/lib/auth";
import { canAccessFinance } from "@/lib/finance-permissions";
import { redirect } from "next/navigation";
import FinanceShell from "./FinanceShell";

async function FinanceContent({
  children,
}: {
  children: ReactNode;
}) {
  // Hakikisha code inayofuata inaendeshwa wakati wa request halisi
  await connection();

  const session = await auth();
  const role = session?.user?.role;

  if (!role) {
    redirect("/login");
  }

  if (!canAccessFinance(role)) {
    redirect("/");
  }

  return <FinanceShell role={role}>{children}</FinanceShell>;
}

export default function FinanceLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          Loading Finance...
        </div>
      }
    >
      <FinanceContent>{children}</FinanceContent>
    </Suspense>
  );
}
