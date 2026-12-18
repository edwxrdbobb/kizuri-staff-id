import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { vDesign } from "./schema";
import { audit, DEFAULT_SETTINGS, getSettingsDoc, requireRole } from "./lib";

export const get = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, ["admin", "verifier"]);
    const doc = await getSettingsDoc(ctx);
    return {
      address: doc?.address ?? DEFAULT_SETTINGS.address,
      expiryYears: doc?.expiryYears ?? DEFAULT_SETTINGS.expiryYears,
      publicUrl: doc?.publicUrl ?? DEFAULT_SETTINGS.publicUrl,
      design: doc?.design ?? DEFAULT_SETTINGS.design,
    };
  },
});

export const update = mutation({
  args: {
    address: v.string(),
    expiryYears: v.number(),
    publicUrl: v.string(),
    design: vDesign,
  },
  handler: async (ctx, args) => {
    const me = await requireRole(ctx, ["admin"]);
    const expiryYears = Math.min(10, Math.max(1, Math.round(args.expiryYears)));
    const value = {
      address: args.address.trim().slice(0, 200),
      expiryYears,
      publicUrl: args.publicUrl.trim().replace(/\/+$/, ""),
      design: args.design,
    };
    const doc = await getSettingsDoc(ctx);
    if (doc) await ctx.db.patch("settings", doc._id, value);
    else await ctx.db.insert("settings", { key: "org", ...value });
    await audit(ctx, me._id, "settings.update");
  },
});
