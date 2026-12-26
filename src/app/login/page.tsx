
"use client";
console.log("KLICL LOGIN PAGE - NEW CODE LOADED");

import { FormEvent, useState } from "react";
import { signIn, getSession } from "next-auth/react";
import {
  Eye,
  EyeOff,
  LockKeyhole,
  UserRound,
  LoaderCircle,
  ShieldCheck,
  ArrowRight,
} from "lucide-react";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    console.log("[LOGIN TEST] HANDLE SUBMIT CALLED");
    event.preventDefault();

    setError("");
    setLoading(true);

    try {
      console.log("[LOGIN] Starting authentication");

      const result = await signIn("credentials", {
        username: username.trim(),
        password,
        redirect: false,
        redirectTo: "/",
      });

      console.log("[LOGIN] Authentication response:", {
        ok: result?.ok,
        error: result?.error,
        status: result?.status,
        url: result?.url,
      });

      if (!result || !result.ok || result.error) {
        console.error("[LOGIN] Authentication failed:", result?.error);

        setError(
          result?.error
            ? `Login failed: ${result.error}`
            : "Authentication server did not return a valid response."
        );

        setLoading(false);
        return;
      }

      console.log("[LOGIN] Checking session");


const session = await getSession();

console.log("[LOGIN DEBUG] FULL SESSION:", session);
console.log("[LOGIN DEBUG] USER ROLE:", session?.user?.role);
console.log("[LOGIN DEBUG] USER ID:", session?.user?.id);
console.log("[LOGIN DEBUG] USERNAME:", session?.user?.username);


      if (!session?.user) {
        setError(
          "Login was accepted, but your session could not be verified. Please try again."
        );

        setLoading(false);
        return;
      }


const role = String(session.user.role || "").trim().toUpperCase();

const destinations: Record<string, string> = {
  SYSTEM_ADMIN: "/admin/users",
  MANAGING_DIRECTOR: "/managing-director",
  HEAD_OF_FINANCE: "/finance",
  FINANCE_OFFICER: "/finance",
  HEAD_OF_ICT: "/",
HCAM: "/",
HEAD_OF_MAINTENANCE_SERVICE: "/",
};

const destination = destinations[role] || "/";

console.log("[LOGIN] User role:", role);
console.log("[LOGIN] Redirecting to:", destination);


      console.log("[LOGIN] Redirecting to:", destination);

      window.location.assign(destination);

    } catch (err) {
      console.error("[LOGIN] Authentication exception:", err);

      setError("Unable to complete login. Please try again.");
      setLoading(false);
    }
  }

  return (
    <main className="relative z-20 pointer-events-auto grid min-h-screen bg-[#f5f3ef] lg:grid-cols-2">
      {/* LEFT PANEL */}
      <section className="relative hidden min-h-screen overflow-hidden bg-[#172536] px-14 py-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 opacity-[0.07] pointer-events-none">
          <div className="absolute -left-32 -top-32 h-96 w-96 border border-white" />
          <div className="absolute -left-20 -top-20 h-96 w-96 border border-white" />
          <div className="absolute -bottom-40 -right-20 h-[500px] w-[500px] border border-white" />
        </div>

        <div className="relative z-10 flex items-center gap-4">
          <img
            src="/klicl-logo.png"
            alt="KLICL Logo"
            className="h-16 w-auto object-contain"
          />

          <div>
            <h1 className="text-xl font-bold tracking-[0.15em]">
              KLICL CAMS
            </h1>
            <p className="mt-1 text-xs tracking-[0.2em] text-gray-300">
              ASSET MANAGEMENT SYSTEM
            </p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <div className="mb-6 h-1 w-16 bg-[#b58b5b]" />

          <p className="mb-5 text-xs font-semibold tracking-[0.3em] text-[#d4b48c]">
            CORPORATE ASSET MANAGEMENT
          </p>

          <h2 className="text-5xl font-semibold leading-tight">
            Managing Assets.
            <br />
            Protecting Value.
          </h2>

          <p className="mt-7 max-w-md text-base leading-8 text-gray-300">
            A centralized platform for managing company assets,
            registrations, assignments, maintenance, assets stocktaking verification and accountability.
          </p>

          <div className="mt-10 flex items-center gap-3 border-t border-white/15 pt-6">
            <ShieldCheck className="h-5 w-5 text-[#d4b48c]" />
            <p className="text-sm text-gray-300">
              Secure access for authorized KLICL personnel
            </p>
          </div>
        </div>

        <div className="relative z-10 border-t border-white/15 pt-6">
          <p className="text-xs tracking-wide text-gray-400">
            KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD
          </p>
          <p className="mt-2 text-xs text-[#d4b48c]">
            Ngozi Zetu, Bidhaa Zetu.
          </p>
        </div>
      </section>

      {/* RIGHT PANEL */}
      <section className="relative z-30 pointer-events-auto flex min-h-screen items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-10 text-center lg:hidden">
            <img
              src="/klicl-logo.png"
              alt="KLICL Logo"
              className="mx-auto mb-5 h-16 w-auto object-contain"
            />

            <h1 className="text-2xl font-bold tracking-wider text-[#172536]">
              KLICL CAMS
            </h1>

            <p className="mt-2 text-xs tracking-widest text-gray-500">
              ASSET MANAGEMENT SYSTEM
            </p>
          </div>

          <div className="mb-9">
            <p className="mb-3 text-xs font-bold tracking-[0.25em] text-[#a77c49]">
              ACCOUNT ACCESS
            </p>

            <h2 className="text-3xl font-bold text-[#172536]">
              Welcome back
            </h2>

            <p className="mt-3 text-sm leading-6 text-gray-500">
              Sign in using your authorized KLICL CAMS account credentials.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="relative z-40 pointer-events-auto space-y-6"
          >
            <div>
              <label
                htmlFor="username"
                className="mb-2 block text-sm font-semibold text-[#263445]"
              >
                Username
              </label>

              <div className="relative">
                <UserRound className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400 pointer-events-none" />

                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  required
                  disabled={loading}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  className="h-14 w-full border border-gray-300 bg-white pl-12 pr-4 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#a77c49] disabled:bg-gray-100"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-semibold text-[#263445]"
              >
                Password
              </label>

              <div className="relative">
                <LockKeyhole className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400 pointer-events-none" />

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={loading}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="h-14 w-full border border-gray-300 bg-white pl-12 pr-12 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#a77c49] disabled:bg-gray-100"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                  className="relative z-50 pointer-events-auto absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 transition hover:text-[#172536]"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="border-l-4 border-red-500 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <button
  type="submit"
  disabled={loading}
  onClick={() => console.log("[LOGIN TEST] BUTTON CLICKED")}
              className="relative z-50 pointer-events-auto flex h-14 w-full items-center justify-center gap-3 bg-[#172536] px-5 text-sm font-bold tracking-wider text-white transition hover:bg-[#263b52] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <LoaderCircle className="h-5 w-5 animate-spin" />
                  AUTHENTICATING...
                </>
              ) : (
                <>
                  SIGN IN
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>
          </form>

          <div className="mt-9 border-t border-gray-200 pt-6">
            <div className="flex items-center justify-center gap-2 text-xs text-gray-500">
              <ShieldCheck className="h-4 w-4 text-[#a77c49]" />
              Authorized personnel only
            </div>

            <p className="mt-5 text-center text-[10px] leading-5 tracking-wide text-gray-400">
              KILIMANJARO INTERNATIONAL LEATHER INDUSTRIES CO. LTD
              <br />
              KLICL CAMS © 2026
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
