
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export default auth((request) => {
  const isLoggedIn = Boolean(request.auth);
  const { pathname, search } = request.nextUrl;

  // Get the logged-in user's role.
  const role = String(
    (request.auth?.user as { role?: string } | undefined)?.role || ""
  )
    .trim()
    .toUpperCase();

  // Role-based dashboard destinations.
  const destinations: Record<string, string> = {
    SYSTEM_ADMIN: "/admin/users",
    MANAGING_DIRECTOR: "/managing-director",
    HEAD_OF_FINANCE: "/finance",
    FINANCE_OFFICER: "/finance",
  };

  const destination = destinations[role];

  // Identify restricted roles.
  const isFinanceRole =
    role === "FINANCE_OFFICER" ||
    role === "HEAD_OF_FINANCE";

  const isInspectorRole = role === "SUBORDINATE";

  // Public asset detail pages.
  const isPublicAssetPage = /^\/assets\/[^/]+$/.test(pathname);

  // Require login for protected pages.
  if (!isLoggedIn && pathname !== "/login" && !isPublicAssetPage) {
    const loginUrl = new URL("/login", request.url);

    loginUrl.searchParams.set(
      "callbackUrl",
      `${pathname}${search}`
    );

    return NextResponse.redirect(loginUrl);
  }

  // Redirect authenticated users from login to their dashboard.
  if (isLoggedIn && pathname === "/login" && destination) {
    return NextResponse.redirect(
      new URL(destination, request.url)
    );
  }

  // Redirect authenticated users from root to their dashboard.
  if (isLoggedIn && pathname === "/" && destination) {
    return NextResponse.redirect(
      new URL(destination, request.url)
    );
  }

  // Subordinates may access their homepage,
  // Inspector Workspace, managed assets, and public asset pages.
  const isSubordinateAllowedPage =
  pathname === "/" ||
  pathname === "/my-managed-assets" ||
  pathname === "/inspector" ||
  pathname.startsWith("/inspector/") ||
  pathname === "/assets/register/import" ||
  isPublicAssetPage;

  if (
    isLoggedIn &&
    isInspectorRole &&
    !isSubordinateAllowedPage &&
    pathname !== "/login"
  ) {
    return NextResponse.redirect(
      new URL("/", request.url)
    );
  }

  // Finance users must use the Finance dashboard.
  if (
    isLoggedIn &&
    isFinanceRole &&
    pathname !== "/finance" &&
    !pathname.startsWith("/finance/") &&
    !isPublicAssetPage
  ) {
    return NextResponse.redirect(
      new URL("/finance", request.url)
    );
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!api|_next/|favicon.ico|scan(?:/|$)|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|css|js|woff2?)$).*)",
  ],
};
