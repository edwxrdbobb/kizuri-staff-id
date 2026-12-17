import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Backend, Me } from "./backend/types";
import { errorText } from "./backend/types";

// ---------- routing (hash based: works on Vercel, in the installed PWA and offline) ----------
export type Route =
  | { name: "home" }
  | { name: "staff"; filter: StaffFilter }
  | { name: "new" }
  | { name: "view"; id: string }
  | { name: "edit"; id: string }
  | { name: "verify" }
  | { name: "settings" }
  | { name: "check"; token: string };

export type StaffFilter = "all" | "active" | "expiring" | "expired" | "blocked";
const FILTERS: StaffFilter[] = ["active", "expiring", "expired", "blocked"];

export function parseHash(hash: string): Route {
  const p = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (p[0] === "v" && p[1]) return { name: "check", token: p[1] };
  if (p[0] === "staff" && p[1] === "new") return { name: "new" };
  if (p[0] === "staff" && FILTERS.includes(p[1] as StaffFilter)) return { name: "staff", filter: p[1] as StaffFilter };
  if (p[0] === "staff" && p[1] && p[2] === "edit") return { name: "edit", id: p[1] };
  if (p[0] === "staff" && p[1]) return { name: "view", id: p[1] };
  if (p[0] === "staff") return { name: "staff", filter: "all" };
  if (p[0] === "verify") return { name: "verify" };
  if (p[0] === "settings") return { name: "settings" };
  return { name: "home" };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(location.hash));
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return route;
}

export function go(path: string) {
  location.hash = "#/" + path.replace(/^\//, "");
}

// ---------- app context: backend, signed-in user, toast, confirm ----------
export interface ConfirmOptions {
  title: string;
  message: string;
  ok: string;
  danger?: boolean;
  reason?: boolean; // ask for a reason (returned as the resolved string)
}

interface AppCtx {
  backend: Backend;
  me: Me;
  signOut?: () => void;
  toast(msg: string): void;
  confirm(o: ConfirmOptions): Promise<string | null>;
}

const Ctx = createContext<AppCtx | null>(null);
export const useApp = () => useContext(Ctx)!;

export function AppProvider({
  backend, me, signOut, children,
}: { backend: Backend; me: Me; signOut?: () => void; children: ReactNode }) {
  const [toastMsg, setToastMsg] = useState("");
  const timer = useRef(0);
  const toast = useCallback((m: string) => {
    setToastMsg(m);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToastMsg(""), 3200);
  }, []);

  const [dlg, setDlg] = useState<(ConfirmOptions & { resolve(v: string | null): void }) | null>(null);
  const confirm = useCallback(
    (o: ConfirmOptions) => new Promise<string | null>((resolve) => setDlg({ ...o, resolve })),
    [],
  );

  return (
    <Ctx.Provider value={{ backend, me, signOut, toast, confirm }}>
      {children}
      <div id="toast" className={toastMsg ? "on" : ""} role="status" aria-live="polite">{toastMsg}</div>
      {dlg && <ConfirmDialog o={dlg} done={(v) => { dlg.resolve(v); setDlg(null); }} />}
    </Ctx.Provider>
  );
}

function ConfirmDialog({ o, done }: { o: ConfirmOptions; done(v: string | null): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    const cancel = (e: Event) => { e.preventDefault(); done(null); };
    d.addEventListener("cancel", cancel);
    return () => d.removeEventListener("cancel", cancel);
  }, [done]);
  return (
    <dialog ref={ref} aria-labelledby="dlg-title">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          done(reason.trim() || "");
        }}
      >
        <h2 id="dlg-title">{o.title}</h2>
        <p>{o.message}</p>
        {o.reason && (
          <label className="field">
            <span>Reason (kept in the record)</span>
            <input id="dlg-reason" value={reason} onChange={(e) => setReason(e.target.value)} autoComplete="off" autoFocus />
          </label>
        )}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={() => done(null)}>Cancel</button>
          <button type="submit" className={o.danger ? "btn dangerfill" : "btn"}>{o.ok}</button>
        </div>
      </form>
    </dialog>
  );
}

// ---------- data loading that refreshes after every change ----------
export function useData<T>(load: () => Promise<T>, deps: unknown[]) {
  const { backend } = useApp();
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => backend.subscribe(() => setTick((t) => t + 1)), [backend]);
  useEffect(() => {
    let live = true;
    load().then(
      (data) => live && setState({ data, loading: false }),
      (e) => live && setState({ error: errorText(e), loading: false }),
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}
