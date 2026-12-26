
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { compare } from "bcryptjs";
import { prisma } from "@/lib/prisma";

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: process.env.AUTH_SECRET,
  trustHost: true,

  session: {
    strategy: "jwt",
  },

  pages: {
    signIn: "/login",
  },

  providers: [
    Credentials({
      name: "KLICL CAMS Login",

      credentials: {
        username: {
          label: "Username",
          type: "text",
        },
        password: {
          label: "Password",
          type: "password",
        },
      },

      async authorize(credentials) {
        try {
          if (
            typeof credentials?.username !== "string" ||
            typeof credentials?.password !== "string"
          ) {
            return null;
          }

          const username = credentials.username.trim();
          const password = credentials.password;

          if (!username || !password) {
            return null;
          }

          const user = await prisma.user.findUnique({
            where: { username },
          });

          if (!user || !user.isActive) {
            return null;
          }

          const passwordIsValid = await compare(
            password,
            user.passwordHash
          );

          if (!passwordIsValid) {
            return null;
          }

          return {
            id: user.id,
            name: user.fullName,
            username: user.username,
            role: user.role,
          };
        } catch (error) {
          console.error("Authentication operation failed:", error);
          throw error;
        }
      },
    }),
  ],

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.username = user.username;
        token.role = user.role;
      }

      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.username = token.username as string;

        session.user.role = token.role as
          | "SYSTEM_ADMIN"
          | "MANAGING_DIRECTOR"
          | "HEAD_OF_ICT"
          | "HCAM"
          | "HEAD_OF_MAINTENANCE_SERVICE"
          | "HEAD_OF_FINANCE"
          | "FINANCE_OFFICER"
          | "SUBORDINATE";
      }

      return session;
    },
  },
});
