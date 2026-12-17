import { v, ConvexError } from "convex/values";
import { mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { vStatus } from "./schema";
import {
  addYears,
  audit,
  cardResult,
  DEFAULT_SETTINGS,
  getSettingsDoc,
  newToken,
  photoUrl,
  requireRole,
  today,
  type Role,
} from "./lib";
import type { QueryCtx } from "./_generated/server";

const fields = {
  name: v.string(),
  title: v.string(),
  dept: v.string(),
  email: v.optional(v.string()),
  phone: v.optional(v.string()),
  issued: v.string(),
  expires: v.string(),
  staffNo: v.optional(v.string()),
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const STAFF_NO = /^[A-Z0-9][A-Z0-9-]{2,30}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(input: {
  name: string; title: string; dept: string; email?: string; phone?: string;
  issued: string; expires: string;
}) {
  const out = {
    name: input.name.trim().replace(/\s+/g, " ").slice(0, 80),
    title: input.title.trim().slice(0, 80),
    dept: input.dept.trim().slice(0, 60),
    email: input.email?.trim().toLowerCase() || undefined,
    phone: input.phone?.trim().slice(0, 30) || undefined,
    issued: input.issued,
    expires: input.expires,
  };
  if (!out.name || !out.title || !out.dept) {
    throw new ConvexError("Name, job title and department are required.");
  }
  if (out.email && !EMAIL.test(out.email)) throw new ConvexError("That email address doesn't look right.");
  if (!DATE.test(out.issued) || !DATE.test(out.expires)) throw new ConvexError("Dates must be YYYY-MM-DD.");
  if (out.expires <= out.issued) throw new ConvexError("The expiry date must be after the issue date.");
  return out;
}

/** The staff record as the admin screens see it. */
async function view(ctx: QueryCtx, s: Doc<"staff">) {
  return {
    id: s._id,
    staffNo: s.staffNo,
    name: s.name,
    title: s.title,
    dept: s.dept,
    email: s.email ?? "",
    phone: s.phone ?? "",
    photoUrl: await photoUrl(ctx, s.photoId),
    issued: s.issued,
    expires: s.expires,
    status: s.status,
    statusReason: s.statusReason ?? "",
    result: cardResult(s),
    token: s.token,
    version: s.version,
    createdAt: s._creationTime,
    updatedAt: s.updatedAt,
  };
}

async function staffOrThrow(ctx: QueryCtx, id: Id<"staff">) {
  const s = await ctx.db.get("staff", id);
  if (!s) throw new ConvexError("Staff record not found.");
  return s;
}

async function nextStaffNo(ctx: MutationCtx, year: string) {
  const prefix = `KZ-${year}-`;
  const all = await ctx.db.query("staff").collect();
  let max = 0;
  for (const s of all) {
    if (s.staffNo.startsWith(prefix)) max = Math.max(max, Number(s.staffNo.slice(prefix.length)) || 0);
  }
  return prefix + String(max + 1).padStart(4, "0");
}

async function assertStaffNoFree(ctx: MutationCtx, staffNo: string, except?: Id<"staff">) {
  const clash = await ctx.db
    .query("staff")
    .withIndex("by_staffNo", (q) => q.eq("staffNo", staffNo))
    .first();
  if (clash && clash._id !== except) throw new ConvexError(`Staff ID ${staffNo} is already used.`);
}

const READERS: Role[] = ["admin", "verifier"];

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, READERS);
    const all = await ctx.db.query("staff").collect();
    const rows = await Promise.all(all.map((s) => view(ctx, s)));
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const get = query({
  args: { id: v.id("staff") },
  handler: async (ctx, { id }) => {
    await requireRole(ctx, READERS);
    const s = await ctx.db.get("staff", id);
    if (!s) return null;
    const checks = await ctx.db
      .query("verifications")
      .withIndex("by_staff", (q) => q.eq("staffId", id))
      .order("desc")
      .take(20);
    return {
      ...(await view(ctx, s)),
      checks: checks.map((c) => ({ id: c._id, at: c._creationTime, result: c.result, method: c.method })),
    };
  },
});

export const stats = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, READERS);
    const all = await ctx.db.query("staff").collect();
    const soon = addDays(today(), 30);
    let valid = 0, expiring = 0, blocked = 0, expired = 0;
    for (const s of all) {
      const r = cardResult(s);
      if (r === "valid") {
        valid++;
        if (s.expires <= soon) expiring++;
      } else if (r === "expired") expired++;
      else blocked++;
    }
    return { total: all.length, valid, expiring, expired, blocked };
  },
});

function addDays(date: string, days: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, ["admin"]);
    return await ctx.storage.generateUploadUrl();
  },
});

export const defaults = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, ["admin"]);
    const settings = await getSettingsDoc(ctx);
    const issued = today();
    return {
      issued,
      expires: addYears(issued, settings?.expiryYears ?? DEFAULT_SETTINGS.expiryYears),
    };
  },
});

export const create = mutation({
  args: { ...fields, photoId: v.optional(v.id("_storage")) },
  handler: async (ctx, args) => {
    const me = await requireRole(ctx, ["admin"]);
    const data = clean(args);
    const staffNo = args.staffNo?.trim().toUpperCase() || (await nextStaffNo(ctx, data.issued.slice(0, 4)));
    if (!STAFF_NO.test(staffNo)) throw new ConvexError("Staff ID can use capital letters, numbers and dashes.");
    await assertStaffNoFree(ctx, staffNo);
    const id = await ctx.db.insert("staff", {
      ...data,
      staffNo,
      photoId: args.photoId,
      status: "active",
      token: newToken(),
      version: 1,
      updatedAt: Date.now(),
    });
    await audit(ctx, me._id, "staff.create", id, staffNo);
    return id;
  },
});

export const update = mutation({
  args: {
    id: v.id("staff"),
    ...fields,
    // undefined: keep the photo; null: remove it; an id: replace it
    photoId: v.optional(v.union(v.id("_storage"), v.null())),
  },
  handler: async (ctx, { id, photoId, ...args }) => {
    const me = await requireRole(ctx, ["admin"]);
    const s = await staffOrThrow(ctx, id);
    const data = clean(args);
    const staffNo = args.staffNo?.trim().toUpperCase() || s.staffNo;
    if (!STAFF_NO.test(staffNo)) throw new ConvexError("Staff ID can use capital letters, numbers and dashes.");
    if (staffNo !== s.staffNo) await assertStaffNoFree(ctx, staffNo, id);
    let nextPhoto = s.photoId;
    if (photoId !== undefined) {
      if (s.photoId && s.photoId !== photoId) await ctx.storage.delete(s.photoId);
      nextPhoto = photoId ?? undefined;
    }
    await ctx.db.patch("staff", id, { ...data, staffNo, photoId: nextPhoto, updatedAt: Date.now() });
    await audit(ctx, me._id, "staff.update", id);
  },
});

export const setStatus = mutation({
  args: { id: v.id("staff"), status: vStatus, reason: v.optional(v.string()) },
  handler: async (ctx, { id, status, reason }) => {
    const me = await requireRole(ctx, ["admin"]);
    await staffOrThrow(ctx, id);
    await ctx.db.patch("staff", id, {
      status,
      statusReason: status === "active" ? undefined : reason?.trim().slice(0, 200) || undefined,
      updatedAt: Date.now(),
    });
    await audit(ctx, me._id, `staff.${status}`, id, reason);
  },
});

/** New card for a lost or damaged one: the old QR code stops working. */
export const reissue = mutation({
  args: { id: v.id("staff"), reason: v.optional(v.string()) },
  handler: async (ctx, { id, reason }) => {
    const me = await requireRole(ctx, ["admin"]);
    const s = await staffOrThrow(ctx, id);
    const settings = await getSettingsDoc(ctx);
    await ctx.db.insert("retiredTokens", { token: s.token, staffId: id, version: s.version });
    const issued = today();
    await ctx.db.patch("staff", id, {
      token: newToken(),
      version: s.version + 1,
      issued,
      expires: addYears(issued, settings?.expiryYears ?? DEFAULT_SETTINGS.expiryYears),
      status: "active",
      statusReason: undefined,
      updatedAt: Date.now(),
    });
    await audit(ctx, me._id, "staff.reissue", id, reason);
  },
});

export const remove = mutation({
  args: { id: v.id("staff") },
  handler: async (ctx, { id }) => {
    const me = await requireRole(ctx, ["admin"]);
    const s = await staffOrThrow(ctx, id);
    if (s.photoId) await ctx.storage.delete(s.photoId);
    const retired = await ctx.db.query("retiredTokens").withIndex("by_staff", (q) => q.eq("staffId", id)).collect();
    for (const r of retired) await ctx.db.delete(r._id);
    await ctx.db.delete(id);
    await audit(ctx, me._id, "staff.delete", undefined, `${s.staffNo} ${s.name}`);
  },
});
