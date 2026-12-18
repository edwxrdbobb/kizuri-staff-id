// Browser-only backend for the demo: same rules as convex/*.ts, data in IndexedDB.
import type {
  Backend, Method, RecentCheck, Result, Role, Settings, Staff, StaffDetail, StaffInput, Status,
} from "./types";
import { addDays, addYears, today } from "../lib/dates";

interface StaffRow extends Omit<Staff, "result" | "photoUrl"> {
  photo: string | null; // data URL
}
interface CheckDoc { id: string; at: number; result: Result; method: Method; staffId: string | null }
interface Retired { token: string; staffId: string }
interface Db { staff: StaffRow[]; checks: CheckDoc[]; retired: Retired[]; settings: Settings }

const KEY = "kizuri-id-demo-v1";
const DEFAULT_SETTINGS: Settings = {
  address: "Kizuri International, Freetown, Sierra Leone",
  expiryYears: 2,
  publicUrl: "",
  design: "classic",
};

// ---- storage: one JSON document in IndexedDB (memory only if blocked) ----
let memory: Db | null = null;

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("kizuri-id-demo", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function load(): Promise<Db> {
  if (memory) return memory;
  try {
    const d = await idb();
    const v = await new Promise<Db | undefined>((res, rej) => {
      const q = d.transaction("kv").objectStore("kv").get(KEY);
      q.onsuccess = () => res(q.result as Db | undefined);
      q.onerror = () => rej(q.error);
    });
    memory = v ?? seed();
  } catch {
    memory = seed();
  }
  return memory;
}
async function save(db: Db) {
  memory = db;
  try {
    const d = await idb();
    await new Promise<void>((res, rej) => {
      const t = d.transaction("kv", "readwrite");
      t.objectStore("kv").put(db, KEY);
      t.oncomplete = () => res();
      t.onerror = () => rej(t.error);
    });
  } catch {
    /* stays in memory for this visit */
  }
}

// ---- helpers mirrored from convex/lib.ts ----
function newToken() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}
function newId() {
  return newToken().slice(0, 16);
}
function resultOf(s: StaffRow): Result {
  if (s.status === "revoked") return "revoked";
  if (s.status === "suspended") return "suspended";
  if (s.expires < today()) return "expired";
  return "valid";
}
function view(s: StaffRow): Staff {
  const { photo, ...rest } = s;
  return { ...rest, photoUrl: photo, result: resultOf(s) };
}
function fail(msg: string): never {
  throw Object.assign(new Error(msg), { data: msg });
}
function clean(i: StaffInput) {
  const out = {
    name: i.name.trim().replace(/\s+/g, " ").slice(0, 80),
    title: i.title.trim().slice(0, 80),
    dept: i.dept.trim().slice(0, 60),
    email: i.email.trim().toLowerCase(),
    phone: i.phone.trim().slice(0, 30),
    issued: i.issued,
    expires: i.expires,
  };
  if (!out.name || !out.title || !out.dept) fail("Name, job title and department are required.");
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) fail("That email address doesn't look right.");
  if (out.expires <= out.issued) fail("The expiry date must be after the issue date.");
  return out;
}
function nextStaffNo(db: Db, year: string) {
  const prefix = `KZ-${year}-`;
  let max = 0;
  for (const s of db.staff) if (s.staffNo.startsWith(prefix)) max = Math.max(max, Number(s.staffNo.slice(prefix.length)) || 0);
  return prefix + String(max + 1).padStart(4, "0");
}
function checkStaffNo(db: Db, no: string, except?: string) {
  if (!/^[A-Z0-9][A-Z0-9-]{2,30}$/.test(no)) fail("Staff ID can use capital letters, numbers and dashes.");
  if (db.staff.some((s) => s.staffNo === no && s.id !== except)) fail(`Staff ID ${no} is already used.`);
}
function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
}

// ---- sample data ----
function seed(): Db {
  const t = today();
  const year = t.slice(0, 4);
  const people: Array<[string, string, string, string, string, Status, number, string?]> = [
    ["Desta Betula Ali", "Director of Compliance", "Compliance", "desta.ali@kizuri-international.com", "+232 90 363 610", "active", 0],
    ["Mohamed Sesay", "Operations Manager", "Operations", "mohamed.sesay@kizuri-international.com", "+232 76 410 225", "active", -40],
    ["Fatmata Kamara", "Finance Officer", "Finance", "fatmata.kamara@kizuri-international.com", "+232 88 214 907", "active", -700],
    ["Ibrahim Conteh", "IT Support Lead", "Technology", "ibrahim.conteh@kizuri-international.com", "+232 77 302 118", "active", -120],
    ["Aminata Koroma", "HR Officer", "Human Resources", "aminata.koroma@kizuri-international.com", "+232 79 556 341", "suspended", -200, "On leave pending review"],
    ["Abdul Bangura", "Driver", "Logistics", "", "+232 78 990 412", "active", -760],
  ];
  const staff: StaffRow[] = people.map(([name, title, dept, email, phone, status, issuedOffset, reason], i) => {
    const issued = addDays(t, issuedOffset);
    return {
      id: newId(),
      staffNo: `KZ-${year}-${String(i + 1).padStart(4, "0")}`,
      name, title, dept, email, phone,
      photo: null,
      issued,
      expires: addYears(issued, 2),
      status,
      statusReason: reason ?? "",
      token: newToken(),
      version: 1,
      createdAt: Date.now() - (people.length - i) * 86400000,
      updatedAt: Date.now(),
    };
  });
  const now = Date.now();
  const checks: CheckDoc[] = [
    { id: newId(), at: now - 25 * 60000, result: "valid", method: "scan", staffId: staff[1].id },
    { id: newId(), at: now - 3 * 3600000, result: "suspended", method: "scan", staffId: staff[4].id },
    { id: newId(), at: now - 26 * 3600000, result: "valid", method: "link", staffId: staff[0].id },
  ];
  return { staff, checks, retired: [], settings: { ...DEFAULT_SETTINGS } };
}

// ---- the backend ----
export function demoBackend(): Backend {
  const listeners = new Set<() => void>();
  async function mutate<T>(fn: (db: Db) => T | Promise<T>): Promise<T> {
    const db = await load();
    const out = await fn(db);
    await save(db);
    listeners.forEach((l) => l());
    return out;
  }
  const find = (db: Db, id: string) => db.staff.find((s) => s.id === id) ?? fail("Staff record not found.");

  return {
    mode: "demo",
    me: async () => ({ id: "demo", role: "admin" as Role, username: "demo admin" }),
    listStaff: async () => (await load()).staff.map(view).sort((a, b) => a.name.localeCompare(b.name)),
    async getStaff(id) {
      const db = await load();
      const s = db.staff.find((x) => x.id === id);
      if (!s) return null;
      const checks = db.checks.filter((c) => c.staffId === id).sort((a, b) => b.at - a.at).slice(0, 20);
      return { ...view(s), checks } as StaffDetail;
    },
    async stats() {
      const db = await load();
      const soon = addDays(today(), 30);
      const out = { total: db.staff.length, valid: 0, expiring: 0, expired: 0, blocked: 0 };
      for (const s of db.staff) {
        const r = resultOf(s);
        if (r === "valid") { out.valid++; if (s.expires <= soon) out.expiring++; }
        else if (r === "expired") out.expired++;
        else out.blocked++;
      }
      return out;
    },
    async defaults() {
      const db = await load();
      const issued = today();
      return { issued, expires: addYears(issued, db.settings.expiryYears) };
    },
    createStaff: (input, photo) =>
      mutate(async (db) => {
        const data = clean(input);
        const staffNo = input.staffNo.trim().toUpperCase() || nextStaffNo(db, data.issued.slice(0, 4));
        checkStaffNo(db, staffNo);
        const row: StaffRow = {
          ...data, staffNo, id: newId(), photo: photo ? await blobToDataUrl(photo) : null,
          status: "active", statusReason: "", token: newToken(), version: 1,
          createdAt: Date.now(), updatedAt: Date.now(),
        };
        db.staff.push(row);
        return row.id;
      }),
    updateStaff: (id, input, photo) =>
      mutate(async (db) => {
        const s = find(db, id);
        const data = clean(input);
        const staffNo = input.staffNo.trim().toUpperCase() || s.staffNo;
        if (staffNo !== s.staffNo) checkStaffNo(db, staffNo, id);
        Object.assign(s, data, { staffNo, updatedAt: Date.now() });
        if (photo !== undefined) s.photo = photo ? await blobToDataUrl(photo) : null;
      }),
    setStatus: (id, status, reason) =>
      mutate((db) => {
        const s = find(db, id);
        s.status = status;
        s.statusReason = status === "active" ? "" : (reason ?? "").trim().slice(0, 200);
        s.updatedAt = Date.now();
      }),
    reissue: (id) =>
      mutate((db) => {
        const s = find(db, id);
        db.retired.push({ token: s.token, staffId: id });
        const issued = today();
        Object.assign(s, {
          token: newToken(), version: s.version + 1, issued,
          expires: addYears(issued, db.settings.expiryYears),
          status: "active", statusReason: "", updatedAt: Date.now(),
        });
      }),
    removeStaff: (id) =>
      mutate((db) => {
        db.staff = db.staff.filter((s) => s.id !== id);
        db.retired = db.retired.filter((r) => r.staffId !== id);
      }),
    verify: (token, method) =>
      mutate((db) => {
        const t = token.trim().toLowerCase();
        let s = db.staff.find((x) => x.token === t) ?? null;
        let result: Result = s ? resultOf(s) : "unknown";
        if (!s) {
          const old = db.retired.find((r) => r.token === t);
          if (old) { s = db.staff.find((x) => x.id === old.staffId) ?? null; result = "replaced"; }
        }
        const at = Date.now();
        db.checks.push({ id: newId(), at, result, method, staffId: s?.id ?? null });
        if (db.checks.length > 500) db.checks = db.checks.slice(-500);
        return {
          result,
          checkedAt: at,
          staff: s && {
            name: s.name, title: s.title, dept: s.dept, photoUrl: s.photo,
            id: s.id, staffNo: s.staffNo, issued: s.issued, expires: s.expires, statusReason: s.statusReason,
          },
        };
      }),
    async recentChecks(limit) {
      const db = await load();
      return db.checks
        .slice()
        .sort((a, b) => b.at - a.at)
        .slice(0, limit)
        .map((c): RecentCheck => {
          const s = c.staffId ? db.staff.find((x) => x.id === c.staffId) : undefined;
          return { ...c, staffId: s?.id ?? null, name: s?.name ?? "Unknown card" };
        });
    },
    getSettings: async () => ({ ...DEFAULT_SETTINGS, ...(await load()).settings }),
    saveSettings: (next) =>
      mutate((db) => {
        db.settings = {
          address: next.address.trim().slice(0, 200),
          expiryYears: Math.min(10, Math.max(1, Math.round(next.expiryYears))),
          publicUrl: next.publicUrl.trim().replace(/\/+$/, ""),
          design: next.design,
        };
      }),
    listUsers: async () => [{ id: "demo", role: "admin", username: "demo admin", createdAt: Date.now() }],
    setRole: async () => fail("Accounts and roles work once the app is connected to Convex."),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

/** Start the demo over with fresh sample data. */
export async function resetDemo() {
  memory = seed();
  await save(memory);
}
