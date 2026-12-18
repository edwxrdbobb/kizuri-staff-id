import { useEffect, useState } from "react";
import { useApp, useData } from "../app";
import { errorText, type Role, type Settings as S, type Staff } from "../backend/types";
import { ErrorNote, Icon, IdCard, Loading } from "../components/ui";
import { DESIGNS } from "../lib/exportCard";
import { fmtTime } from "../lib/dates";
import { resetDemo } from "../backend/demo";
import { canInstall, install, onInstallChange } from "../lib/install";

// Shown in the design picker when there are no staff with a photo yet.
const SAMPLE: Staff = {
  id: "sample", staffNo: "KZ-2026-0001", name: "Aminata Sesay", title: "Compliance Officer", dept: "Compliance",
  email: "", phone: "", photoUrl: null, issued: "2026-01-05", expires: "2028-01-05", status: "active",
  statusReason: "", result: "valid", token: "0".repeat(32), version: 1, createdAt: 0, updatedAt: 0,
};

const ROLE_LABEL: Record<Role, string> = { admin: "Admin", verifier: "Verifier", pending: "Waiting for approval" };

export function Settings() {
  const { backend, me, signOut, toast, confirm } = useApp();
  const isAdmin = me.role === "admin";
  return (
    <>
      <h1>Settings</h1>
      <div className="cols" style={{ marginTop: 18 }}>
        {isAdmin && <CardSettings />}
        <section className="panel">
          <h2>Your account</h2>
          <dl className="facts">
            <dt>Signed in as</dt><dd>{me.username}</dd>
            <dt>Role</dt><dd>{ROLE_LABEL[me.role]}</dd>
          </dl>
          <InstallApp />
          <div className="row" style={{ marginTop: 16 }}>
            {signOut && <button className="btn ghost" onClick={signOut}><Icon name="out" />Sign out</button>}
            {backend.mode === "demo" && (
              <button className="btn danger" onClick={async () => {
                const ok = await confirm({ title: "Reset the demo?", message: "This replaces everything in this browser with fresh sample staff.", ok: "Reset demo", danger: true });
                if (ok !== null) { await resetDemo(); toast("Demo reset"); location.hash = "#/"; location.reload(); }
              }}>Reset demo data</button>
            )}
          </div>
        </section>
        {isAdmin && <Users />}
      </div>
    </>
  );
}

function CardSettings() {
  const { backend, toast } = useApp();
  const { data, error } = useData(() => backend.getSettings(), []);
  const staff = useData(() => backend.listStaff(), []).data;
  const sample = staff?.find((x) => x.photoUrl && x.result === "valid") ?? staff?.find((x) => x.result === "valid") ?? SAMPLE;
  const [form, setForm] = useState<S | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { if (data) setForm(data); }, [data]);
  if (error) return <ErrorNote text={error} />;
  if (!form) return <section className="panel"><Loading /></section>;
  return (
    <form className="panel" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      setErr("");
      try { await backend.saveSettings(form); toast("Settings saved"); } catch (x) { setErr(errorText(x)); }
      setBusy(false);
    }}>
      <h2>Card settings</h2>
      <div className="form" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
        <fieldset className="designs">
          <legend>Card design</legend>
          {DESIGNS.map((d) => (
            <label key={d.id} className={`design${form.design === d.id ? " on" : ""}`}>
              <input type="radio" name="design" value={d.id} checked={form.design === d.id}
                onChange={() => setForm({ ...form, design: d.id })} />
              <div className="pv"><IdCard s={sample} side="front" design={d.id} /></div>
              <b>{d.name}{data?.design === d.id && " (in use)"}</b>
              <small>{d.about}</small>
            </label>
          ))}
        </fieldset>
        <p className="muted small" style={{ margin: 0 }}>
          The design is used for every card in the app and every PNG downloaded from now on. Cards already printed keep working: the QR code is the same in every design.
        </p>
        <label className="field"><span>Return address (back of card)</span>
          <input id="address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
        <label className="field"><span>Cards are valid for (years)</span>
          <input id="expiryYears" type="number" min={1} max={10} value={form.expiryYears}
            onChange={(e) => setForm({ ...form, expiryYears: Number(e.target.value) })} /></label>
        <label className="field"><span>App web address for QR codes</span>
          <input id="publicUrl" type="url" value={form.publicUrl} placeholder={location.origin}
            onChange={(e) => setForm({ ...form, publicUrl: e.target.value })} />
          <small>Leave empty to use this site's address. Set it if you move to your own domain, e.g. https://id.kizuri-international.com. Cards printed before a change keep the old address.</small>
        </label>
      </div>
      {err && <ErrorNote text={err} />}
      <button className="btn" style={{ marginTop: 16 }} disabled={busy}>{busy ? "Saving…" : "Save settings"}</button>
    </form>
  );
}

function Users() {
  const { backend, me, toast } = useApp();
  const { data, error } = useData(() => backend.listUsers(), []);
  return (
    <section className="panel">
      <h2>People who can sign in</h2>
      <p className="muted small" style={{ margin: "6px 0 0" }}>
        New accounts wait for approval. Admins manage staff and cards; verifiers can only check cards and view staff.
      </p>
      {backend.mode === "demo" && <p className="note">Accounts and roles work once the app is connected to Convex.</p>}
      {error && <ErrorNote text={error} />}
      <ul className="list">
        {(data ?? []).map((u) => (
          <li key={u.id}>
            <div className="grow">
              <b>{u.username}{u.id === me.id && " (you)"}</b>
              <span className="muted small">Joined {fmtTime(u.createdAt)}</span>
            </div>
            <select aria-label={`Role for ${u.username}`} value={u.role} disabled={backend.mode === "demo" || u.id === me.id}
              onChange={async (e) => {
                try { await backend.setRole(u.id, e.target.value as Role); toast("Role updated"); }
                catch (x) { toast(errorText(x)); }
              }}>
              <option value="admin">Admin</option>
              <option value="verifier">Verifier</option>
              <option value="pending">No access</option>
            </select>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InstallApp() {
  const [can, setCan] = useState(canInstall());
  useEffect(() => onInstallChange(() => setCan(canInstall())), []);
  const standalone = matchMedia("(display-mode: standalone)").matches;
  if (standalone) return <p className="note">Installed as an app on this device.</p>;
  return (
    <div style={{ marginTop: 16 }}>
      {can ? (
        <button className="btn alt" onClick={install}><Icon name="download" />Install the app</button>
      ) : (
        <p className="muted small" style={{ margin: 0 }}>
          To install on a phone: in Chrome, open the menu and choose <b>Add to Home screen</b>; on iPhone, tap <b>Share</b> then <b>Add to Home Screen</b>.
        </p>
      )}
    </div>
  );
}
