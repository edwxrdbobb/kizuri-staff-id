import type { ConvexReactClient } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Backend, PhotoChange, StaffInput } from "./types";

export function convexBackend(client: ConvexReactClient): Backend {
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((fn) => fn());

  async function upload(photo: Blob): Promise<Id<"_storage">> {
    const url = await client.mutation(api.staff.generateUploadUrl, {});
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": photo.type || "image/jpeg" },
      body: photo,
    });
    if (!res.ok) throw new Error("The photo didn't upload. Check your connection and try again.");
    const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
    return storageId;
  }

  const fields = (i: StaffInput) => ({
    name: i.name,
    title: i.title,
    dept: i.dept,
    email: i.email || undefined,
    phone: i.phone || undefined,
    issued: i.issued,
    expires: i.expires,
    staffNo: i.staffNo || undefined,
  });

  // Run a mutation that returns nothing, then tell open screens to reload.
  async function done(p: Promise<unknown>): Promise<void> {
    await p;
    changed();
  }

  // Run a mutation, then tell open screens to reload.
  async function change<T>(p: Promise<T>): Promise<T> {
    const out = await p;
    changed();
    return out;
  }

  return {
    mode: "convex",
    me: () => client.query(api.users.me, {}),
    listStaff: () => client.query(api.staff.list, {}),
    getStaff: (id) => client.query(api.staff.get, { id: id as Id<"staff"> }),
    stats: () => client.query(api.staff.stats, {}),
    defaults: () => client.query(api.staff.defaults, {}),

    async createStaff(input, photo) {
      const photoId = photo ? await upload(photo) : undefined;
      return change(client.mutation(api.staff.create, { ...fields(input), photoId }));
    },

    async updateStaff(id, input, photo: PhotoChange) {
      const photoId = photo === undefined ? undefined : photo === null ? null : await upload(photo);
      await done(client.mutation(api.staff.update, { id: id as Id<"staff">, ...fields(input), photoId }));
    },

    setStatus: (id, status, reason) =>
      done(client.mutation(api.staff.setStatus, { id: id as Id<"staff">, status, reason })),
    reissue: (id, reason) => done(client.mutation(api.staff.reissue, { id: id as Id<"staff">, reason })),
    removeStaff: (id) => done(client.mutation(api.staff.remove, { id: id as Id<"staff"> })),

    verify: (token, method) => change(client.mutation(api.verify.check, { token, method })),
    recentChecks: (limit) => client.query(api.verify.recent, { limit }),

    getSettings: () => client.query(api.settings.get, {}),
    saveSettings: (s) => done(client.mutation(api.settings.update, s)),

    listUsers: () => client.query(api.users.list, {}),
    setRole: (id, role) => done(client.mutation(api.users.setRole, { id: id as Id<"users">, role })),

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
