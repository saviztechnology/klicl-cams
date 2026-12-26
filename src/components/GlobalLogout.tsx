
"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { LogOut, LoaderCircle } from "lucide-react";

export default function GlobalLogout() {
  const pathname = usePathname();
  const { status } = useSession();

  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Subiri hydration ikamilike
  if (!mounted) {
    return null;
  }

  // Usionyeshe logout kwenye login au kwa ambaye hajaingia
  if (pathname === "/login" || status !== "authenticated") {
    return null;
  }

  async function handleLogout() {
    setLoading(true);

    try {
      await signOut({
        redirectTo: "/login",
      });
    } catch (error) {
      console.error("Logout failed:", error);
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      aria-label="Logout"
      className="fixed bottom-5 right-5 z-[100] flex items-center gap-2 border border-[#dfcbbb] bg-[#241812] px-4 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-[#6b4a32] disabled:opacity-60"
    >
      {loading ? (
        <LoaderCircle size={17} className="animate-spin" />
      ) : (
        <LogOut size={17} />
      )}

      {loading ? "Signing out..." : "Logout"}
    </button>
  );
}
