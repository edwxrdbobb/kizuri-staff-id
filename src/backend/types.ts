// The one interface the screens talk to. Two implementations:
//   convex.ts — the real app (Convex database, file storage and auth)
//   demo.ts   — a browser-only demo (IndexedDB), used for previews and offline UI work

export type Status = "active" | "suspended" | "revoked";
export type Result = "valid" | "expired" | "suspended" | "revoked" | "replaced" | "unknown";
export type Role = "admin" | "verifier" | "pending";
export type Method = "scan" | "link" | "manual";
export type CardDesign = "classic" | "bold" | "clean" | "landscape";

export interface Staff {
  id: string;
  staffNo: string;
  name: string;
  title: string;
  dept: string;
  email: string;
  phone: string;
  photoUrl: string | null;
  issued: string; // YYYY-MM-DD
  expires: string; // YYYY-MM-DD
  status: Status;
  statusReason: string;
  result: Result; // what a scan says right now
  token: string;
  version: number;
  createdAt: number;
  updatedAt: number;
}

export interface CheckRow {
  id: string;
  at: number;
  result: Result;
  method: Method;
}

export interface StaffDetail extends Staff {
  checks: CheckRow[];
}

export interface StaffInput {
  name: string;
  title: string;
  dept: string;
  email: string;
  phone: string;
  issued: string;
  expires: string;
  staffNo: string; // empty = generate
}

/** undefined: keep the photo, null: remove it, Blob: replace it */
export type PhotoChange = Blob | null | undefined;

export interface VerifyResult {
  result: Result;
  checkedAt: number;
  staff: null | {
    name: string;
    title: string;
    dept: string;
    photoUrl: string | null;
    // only for signed-in admins and verifiers
    id?: string;
    staffNo?: string;
    issued?: string;
    expires?: string;
    statusReason?: string;
  };
}

export interface RecentCheck extends CheckRow {
  staffId: string | null;
  name: string;
}

export interface Stats {
  total: number;
  valid: number;
  expiring: number;
  expired: number;
  blocked: number;
}

export interface Settings {
  address: string;
  expiryYears: number;
  publicUrl: string;
  design: CardDesign;
}

export interface Me {
  id: string;
  role: Role;
  username: string;
}

export interface UserRow {
  id: string;
  role: Role;
  username: string;
  createdAt: number;
}

export interface Backend {
  mode: "convex" | "demo";
  me(): Promise<Me | null>;
  listStaff(): Promise<Staff[]>;
  getStaff(id: string): Promise<StaffDetail | null>;
  stats(): Promise<Stats>;
  defaults(): Promise<{ issued: string; expires: string }>;
  createStaff(input: StaffInput, photo: Blob | null): Promise<string>;
  updateStaff(id: string, input: StaffInput, photo: PhotoChange): Promise<void>;
  setStatus(id: string, status: Status, reason?: string): Promise<void>;
  reissue(id: string, reason?: string): Promise<void>;
  removeStaff(id: string): Promise<void>;
  verify(token: string, method: Method): Promise<VerifyResult>;
  recentChecks(limit: number): Promise<RecentCheck[]>;
  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;
  listUsers(): Promise<UserRow[]>;
  setRole(id: string, role: Role): Promise<void>;
  /** Called after every change so open screens reload. */
  subscribe(fn: () => void): () => void;
}

/** A readable message from any error a backend throws. */
export function errorText(e: unknown): string {
  const data = (e as { data?: unknown })?.data;
  if (typeof data === "string") return data;
  const msg = (e as Error)?.message ?? String(e);
  const m = msg.match(/Uncaught ConvexError: (.*?)(\n|$)/);
  return m ? m[1] : msg.replace(/^\[CONVEX[^\]]*\]\s*/, "").split("\n")[0];
}
