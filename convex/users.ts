import { v, ConvexError } from "convex/values";
import { internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { components } from "./_generated/api";
import { vRole } from "./schema";
import { audit, currentUser, requireRole } from "./lib";

/**
 * Called by Convex Auth when someone creates an account.
 * The very first account becomes an admin; everyone after that waits as
 * "pending" until an admin gives them a role in Settings.
 */
export const createUser = internalMutation({
  args: { method: v.object({ name: v.string(), profile: v.any() }) },
  returns: v.id("users"),
  handler: async (ctx) => {
    const anyone = await ctx.db.query("users").first();
    return await ctx.db.insert("users", { role: anyone ? "pending" : "admin" });
  },
});

async function usernameOf(ctx: QueryCtx, userId: string) {
  return await ctx.runQuery(components.authUsername.public.getUsername, { userId });
}

/** The signed-in user, or null. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) return null;
    return {
      id: user._id,
      role: user.role,
      username: (await usernameOf(ctx, user._id)) ?? "",
    };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, ["admin"]);
    const users = await ctx.db.query("users").collect();
    return await Promise.all(
      users.map(async (u) => ({
        id: u._id,
        role: u.role,
        username: (await usernameOf(ctx, u._id)) ?? "(no username)",
        createdAt: u._creationTime,
      })),
    );
  },
});

export const setRole = mutation({
  args: { id: v.id("users"), role: vRole },
  handler: async (ctx, { id, role }) => {
    const me = await requireRole(ctx, ["admin"]);
    const target = await ctx.db.get("users", id);
    if (!target) throw new ConvexError("User not found.");
    if (target.role === "admin" && role !== "admin") {
      const admins = (await ctx.db.query("users").collect()).filter((u) => u.role === "admin");
      if (admins.length <= 1) throw new ConvexError("There must be at least one admin.");
    }
    await ctx.db.patch("users", id, { role });
    await audit(ctx, me._id, "user.role", undefined, `${id} → ${role}`);
  },
});
