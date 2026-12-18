import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { QueryCtx, MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

export type Role = Doc<"users">["role"];
export type Result = Doc<"verifications">["result"];

/** The signed-in user, or null. */
export async function currentUser(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  if (userId === null) return null;
  return await ctx.db.get("users", userId);
}

/** Throw unless the caller is signed in with one of `roles`. */
export async function requireRole(ctx: QueryCtx, roles: Role[]) {
  const user = await currentUser(ctx);
  if (user === null) throw new ConvexError("Please sign in.");
  if (!roles.includes(user.role)) {
    throw new ConvexError("Your account doesn't have access to this.");
  }
  return user;
}

/** Today's date as YYYY-MM-DD (UTC, which is Freetown time). */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addYears(date: string, years: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const out = new Date(Date.UTC(y + years, m - 1, d));
  return out.toISOString().slice(0, 10);
}

/** A random 128-bit token as 32 hex characters. */
export function newToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** What a scan of this card should say right now. */
export function cardResult(s: Doc<"staff">): Result {
  if (s.status === "revoked") return "revoked";
  if (s.status === "suspended") return "suspended";
  if (s.expires < today()) return "expired";
  return "valid";
}

export async function photoUrl(ctx: QueryCtx, id?: Id<"_storage">) {
  return id ? await ctx.storage.getUrl(id) : null;
}

export async function audit(
  ctx: MutationCtx,
  actor: Id<"users">,
  action: string,
  staffId?: Id<"staff">,
  detail?: string,
) {
  await ctx.db.insert("audit", { actor, action, staffId, detail });
}

export async function getSettingsDoc(ctx: QueryCtx) {
  return await ctx.db
    .query("settings")
    .withIndex("by_key", (q) => q.eq("key", "org"))
    .unique();
}

export const DEFAULT_SETTINGS = {
  address: "Kizuri International, Freetown, Sierra Leone",
  expiryYears: 2,
  publicUrl: "",
  design: "classic" as const,
};
