import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { cardResult, currentUser, photoUrl, requireRole, type Result } from "./lib";

const TOKEN = /^[0-9a-f]{32}$/;

/**
 * Check a card's QR token. Anyone can call this (the QR code may be scanned
 * with any phone camera); people signed in as admin or verifier see more.
 * Every check is logged.
 */
export const check = mutation({
  args: {
    token: v.string(),
    method: v.union(v.literal("scan"), v.literal("link"), v.literal("manual")),
  },
  handler: async (ctx, { token, method }) => {
    const user = await currentUser(ctx);
    const insider = user !== null && (user.role === "admin" || user.role === "verifier");
    const t = token.trim().toLowerCase();

    let result: Result = "unknown";
    let staff = TOKEN.test(t)
      ? await ctx.db.query("staff").withIndex("by_token", (q) => q.eq("token", t)).unique()
      : null;
    if (staff) {
      result = cardResult(staff);
    } else if (TOKEN.test(t)) {
      const old = await ctx.db.query("retiredTokens").withIndex("by_token", (q) => q.eq("token", t)).unique();
      if (old) {
        result = "replaced";
        staff = await ctx.db.get("staff", old.staffId);
      }
    }

    await ctx.db.insert("verifications", {
      staffId: staff?._id,
      result,
      method,
      by: user?._id,
    });

    const checkedAt = Date.now();
    if (!staff) return { result, checkedAt, staff: null };
    return {
      result,
      checkedAt,
      staff: {
        name: staff.name,
        title: staff.title,
        dept: staff.dept,
        photoUrl: await photoUrl(ctx, staff.photoId),
        // Only for signed-in admins and verifiers:
        ...(insider
          ? {
              id: staff._id,
              staffNo: staff.staffNo,
              issued: staff.issued,
              expires: staff.expires,
              statusReason: staff.statusReason ?? "",
            }
          : {}),
      },
    };
  },
});

export const recent = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => {
    await requireRole(ctx, ["admin", "verifier"]);
    const rows = await ctx.db.query("verifications").order("desc").take(Math.min(limit ?? 10, 100));
    return await Promise.all(
      rows.map(async (r) => {
        const s = r.staffId ? await ctx.db.get("staff", r.staffId) : null;
        return {
          id: r._id,
          at: r._creationTime,
          result: r.result,
          method: r.method,
          staffId: s?._id ?? null,
          name: s?.name ?? "Unknown card",
        };
      }),
    );
  },
});

