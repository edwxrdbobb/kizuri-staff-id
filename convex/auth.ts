import { setupConvexAuth } from "@convex-dev/auth/server";
import type { FunctionReturnType } from "convex/server";
import { v, type Infer } from "convex/values";
import { components, internal } from "./_generated/api";

const auth = setupConvexAuth({
  component: components.auth,
  // Admins stay signed in for at most 12 hours, and 2 hours of inactivity ends a session.
  sessionMaxLifetimeSeconds: 12 * 60 * 60,
  refreshInactivityTimeoutSeconds: 2 * 60 * 60,
});
export const { signOut, refreshSession, isAuthenticated } = auth;

/*
 * Sign-in method: one shared admin password, kept only in the ADMIN_PASSWORD
 * env var. There is no account to create and nothing about the password in
 * the database, so changing the env var changes the password at once.
 *
 * Convex Auth's built-in methods all keep per-user credentials in their own
 * components, so this is a small custom method instead. It uses the core's
 * method hook (`bindMethod`, which the built-in methods use too, but which
 * @convex-dev/auth still marks as internal: see `customConditions` in
 * convex/tsconfig.json). If an upgrade of @convex-dev/auth changes it,
 * `tsc -p convex` will fail here.
 */
// Annotated because `internal` (used here) includes this module's own types.
type Builders = ReturnType<typeof auth.bindMethod<"adminPassword", Record<string, never>>>;
const builders: Builders = auth.bindMethod<"adminPassword", Record<string, never>>({
  name: "adminPassword",
  createUser: internal.users.createUser,
});
const { authMutation } = builders;

const vTokens = v.object({
  accessToken: v.string(),
  refreshToken: v.string(),
  refreshTokenExpiresAt: v.number(),
  userId: v.string(),
});

type SignInResult =
  | { status: "complete"; tokens: Infer<typeof vTokens> }
  | { status: "error"; message: string };
type PasswordCheck = FunctionReturnType<typeof internal.users.checkPassword>;

export const signInWithPassword = authMutation({
  args: { password: v.string() },
  returns: v.union(
    v.object({ status: v.literal("complete"), tokens: vTokens }),
    v.object({ status: v.literal("error"), message: v.string() }),
  ),
  handler: async (ctx, { password }): Promise<SignInResult> => {
    const check: PasswordCheck = await ctx.runMutation(internal.users.checkPassword, { password });
    if (!check.ok) return { status: "error" as const, message: check.message };
    // Everyone shares one user: sign in to it, or create it on the very first sign-in.
    const tokens =
      check.userId === null
        ? await ctx.convexAuth.completeSignUp({ profile: {}, authenticatedBy: components.auth })
        : await ctx.convexAuth.completeSignIn({
            userId: check.userId,
            profile: {},
            authenticatedBy: components.auth,
          });
    return { status: "complete" as const, tokens };
  },
});
