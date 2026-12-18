import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const vStatus = v.union(
  v.literal("active"),
  v.literal("suspended"),
  v.literal("revoked"),
);
export const vResult = v.union(
  v.literal("valid"),
  v.literal("expired"),
  v.literal("suspended"),
  v.literal("revoked"),
  v.literal("replaced"),
  v.literal("unknown"),
);
export const vDesign = v.union(
  v.literal("classic"),
  v.literal("bold"),
  v.literal("clean"),
  v.literal("landscape"),
);

export default defineSchema({
  // The one shared admin user every sign-in maps to (created on first sign-in).
  // The password is the ADMIN_PASSWORD env var; nothing about it is stored here.
  users: defineTable({
    role: v.literal("admin"),
  }),

  // Failed sign-in attempts in the current window (one row, key "admin").
  signInThrottle: defineTable({
    key: v.literal("admin"),
    windowStart: v.number(),
    failures: v.number(),
  }).index("by_key", ["key"]),

  staff: defineTable({
    staffNo: v.string(), // e.g. KZ-2026-0001
    name: v.string(),
    title: v.string(),
    dept: v.string(),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    photoId: v.optional(v.id("_storage")),
    issued: v.string(), // YYYY-MM-DD
    expires: v.string(), // YYYY-MM-DD
    status: vStatus,
    statusReason: v.optional(v.string()),
    token: v.string(), // random 128-bit hex, printed in the QR code
    version: v.number(), // card version, +1 on each reissue
    updatedAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_staffNo", ["staffNo"]),

  // Tokens of cards that were reissued: scanning them must say "replaced".
  retiredTokens: defineTable({
    token: v.string(),
    staffId: v.id("staff"),
    version: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_staff", ["staffId"]),

  verifications: defineTable({
    staffId: v.optional(v.id("staff")),
    result: vResult,
    method: v.union(v.literal("scan"), v.literal("link"), v.literal("manual")),
    by: v.optional(v.id("users")),
  }).index("by_staff", ["staffId"]),

  audit: defineTable({
    actor: v.id("users"),
    action: v.string(),
    staffId: v.optional(v.id("staff")),
    detail: v.optional(v.string()),
  }).index("by_staff", ["staffId"]),

  settings: defineTable({
    key: v.literal("org"),
    address: v.string(),
    expiryYears: v.number(),
    publicUrl: v.optional(v.string()),
    design: v.optional(vDesign), // missing means "classic"
  }).index("by_key", ["key"]),
});
