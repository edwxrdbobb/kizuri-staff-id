import type { ReactNode } from "react";
import { useApp, type Route } from "../app";
import { Icon, Mark } from "./ui";

const TABS = [
  { key: "home", label: "Home", icon: "home", href: "#/" },
  { key: "staff", label: "Staff", icon: "users", href: "#/staff" },
  { key: "verify", label: "Verify", icon: "scan", href: "#/verify" },
  { key: "settings", label: "Settings", icon: "gear", href: "#/settings" },
] as const;

function tabOf(r: Route): string {
  if (r.name === "new" || r.name === "view" || r.name === "edit") return "staff";
  if (r.name === "check") return "verify";
  return r.name;
}

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const { backend } = useApp();
  const current = tabOf(route);
  return (
    <>
      <header className="bar">
        <a className="brand" href="#/" aria-label="Kizuri Staff ID home">
          <span className="plate"><Mark /><span className="wm">KIZURI</span></span>
          <span className="appname">Staff ID</span>
        </a>
        <nav className="tabs" aria-label="Main">
          {TABS.map((t) => (
            <a key={t.key} href={t.href} aria-current={current === t.key ? "page" : undefined}>
              <Icon name={t.icon} size={22} />
              <span>{t.label}</span>
            </a>
          ))}
        </nav>
      </header>
      {backend.mode === "demo" && (
        <p className="demo-band">
          Demo mode: sample data, saved only in this browser. Connect Convex to share records across devices.
        </p>
      )}
      <main id="view">{children}</main>
    </>
  );
}

/** Minimal frame for the public check page and sign-in. */
export function Bare({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="bar">
        <span className="brand">
          <span className="plate"><Mark /><span className="wm">KIZURI</span></span>
          <span className="appname">Staff ID</span>
        </span>
      </header>
      <main id="view">{children}</main>
    </>
  );
}
