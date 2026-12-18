import { v, ConvexError } from "convex/values";
import { env, internalMutation, query, type MutationCtx } from "./_generated/server";
import { currentUser } from "./lib";

/** The shared admin user every sign-in maps to, or null before the first sign-in. */
async function sharedUser(ctx: MutationCtx) {
  return await ctx.db.query("users").first();
}

/**
 * Called by Convex Auth on the first sign-in. Everyone signs in as the same
 * admin user, so this returns that user, creating it only if it is missing.
 */
export const createUser = internalMutation({
  args: { method: v.object({ name: v.string(), profile: v.any() }) },
  returns: v.id("users"),
  handler: async (ctx) => {
    const existing = await sharedUser(ctx);
    return existing?._id ?? (await ctx.db.insert("users", { role: "admin" }));
  },
});

// Brute-force protection: at most MAX_FAILURES wrong passwords per window,
// counted for everyone together (there is only one password).
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 8;
const MAX_INPUT_LENGTH = 1024;

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

/** Compare two strings in constant time (hashing first hides the lengths). */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/**
 * Check a sign-in password against ADMIN_PASSWORD, with a rate limit on
 * failures. Wrong passwords are returned, not thrown, so the failure count
 * is saved. On success, returns the shared user's id (null before the first
 * sign-in, when Convex Auth creates it through `createUser`).
 */
export const checkPassword = internalMutation({
  args: { password: v.string() },
  returns: v.union(
    v.object({ ok: v.literal(true), userId: v.union(v.id("users"), v.null()) }),
    v.object({ ok: v.literal(false), message: v.string() }),
  ),
  handler: async (ctx, { password }) => {
    const expected = env.ADMIN_PASSWORD;
    if (!expected || expected.length < MIN_PASSWORD_LENGTH) {
      throw new ConvexError(
        "Sign-in isn't set up: set ADMIN_PASSWORD on the Convex deployment (at least 8 characters).",
      );
    }

    const now = Date.now();
    const throttle = await ctx.db
      .query("signInThrottle")
      .withIndex("by_key", (q) => q.eq("key", "admin"))
      .unique();
    const inWindow = throttle !== null && now - throttle.windowStart < WINDOW_MS;
    if (inWindow && throttle.failures >= MAX_FAILURES) {
      const minutes = Math.max(1, Math.ceil((throttle.windowStart + WINDOW_MS - now) / 60000));
      throw new ConvexError(
        `Too many attempts, try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
      );
    }

    const ok = password.length <= MAX_INPUT_LENGTH && (await sameSecret(password, expected));
    if (!ok) {
      if (throttle === null) {
        await ctx.db.insert("signInThrottle", { key: "admin", windowStart: now, failures: 1 });
      } else if (inWindow) {
        await ctx.db.patch("signInThrottle", throttle._id, { failures: throttle.failures + 1 });
      } else {
        await ctx.db.patch("signInThrottle", throttle._id, { windowStart: now, failures: 1 });
      }
      return { ok: false as const, message: "Wrong password." };
    }

    // A success doesn't reset the count: that would hand a guesser a fresh
    // allowance every time an admin signs in.
    const user = await sharedUser(ctx);
    return { ok: true as const, userId: user?._id ?? null };
  },
});

/** The signed-in user, or null. */
export const me = query({
  args: {},
  returns: v.union(v.object({ id: v.id("users") }), v.null()),
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    return user ? { id: user._id } : null;
  },
});
