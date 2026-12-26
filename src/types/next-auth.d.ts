
import type { DefaultSession } from "next-auth";

type KliclUserRole =
  | "SYSTEM_ADMIN"
  | "MANAGING_DIRECTOR"
  | "HEAD_OF_ICT"
  | "HCAM"
  | "HEAD_OF_MAINTENANCE_SERVICE"
  | "HEAD_OF_FINANCE"
  | "FINANCE_OFFICER"
  | "SUBORDINATE";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      username: string;
      role: KliclUserRole;
    } & DefaultSession["user"];
  }

  interface User {
    username: string;
    role: KliclUserRole;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string;
    username?: string;
    role?: KliclUserRole;
  }
}
