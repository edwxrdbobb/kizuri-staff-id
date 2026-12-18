import { useEffect, useState } from "react";
import { go, useApp, useData } from "../app";
import { errorText, type PhotoChange, type StaffInput } from "../backend/types";
import { Avatar, ErrorNote, IdCard, Icon, Loading } from "../components/ui";
import { squarePhoto } from "../lib/photo";
import { addYears, today } from "../lib/dates";

const EMPTY: StaffInput = { name: "", title: "", dept: "", email: "", phone: "", issued: "", expires: "", staffNo: "" };
const DEPTS = ["Compliance", "Finance", "Human Resources", "Logistics", "Operations", "Technology", "Administration", "Management"];

export function StaffForm({ id }: { id?: string }) {
  const { backend, toast } = useApp();
  const [form, setForm] = useState<StaffInput | null>(id ? null : null);
  const [photo, setPhoto] = useState<PhotoChange>(undefined);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const design = useData(() => backend.getSettings(), []).data?.design;

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        if (id) {
          const s = await backend.getStaff(id);
          if (!live) return;
          if (!s) return setNotFound(true);
          setForm({ name: s.name, title: s.title, dept: s.dept, email: s.email, phone: s.phone, issued: s.issued, expires: s.expires, staffNo: s.staffNo });
          setPreview(s.photoUrl);
        } else {
          const d = await backend.defaults().catch(() => ({ issued: today(), expires: addYears(today(), 2) }));
          if (live) setForm({ ...EMPTY, ...d });
        }
      } catch (e) {
        if (live) setError(errorText(e));
      }
    })();
    return () => { live = false; };
  }, [backend, id]);

  useEffect(() => () => { if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview); }, [preview]);

  if (notFound) return <ErrorNote text="This staff record no longer exists." />;
  if (!form) return error ? <ErrorNote text={error} /> : <Loading />;

  const set = (k: keyof StaffInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const blob = await squarePhoto(file);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setError("");
    try {
      if (id) {
        await backend.updateStaff(id, form, photo);
        toast("Changes saved");
        go(`staff/${id}`);
      } else {
        const newId = await backend.createStaff(form, photo ?? null);
        toast("Staff member added — their ID card is ready");
        go(`staff/${newId}`);
      }
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const live = {
    id: "preview", staffNo: form.staffNo || "KZ-····-····", name: form.name || "Full name", title: form.title || "Job title",
    dept: form.dept || "Department", email: form.email, phone: form.phone, photoUrl: preview, issued: form.issued,
    expires: form.expires, status: "active" as const, statusReason: "", result: "valid" as const, token: "", version: 1,
    createdAt: 0, updatedAt: 0,
  };

  return (
    <>
      <a className="back" href={id ? `#/staff/${id}` : "#/staff"}><Icon name="back" />{id ? "Back to staff member" : "Back to staff"}</a>
      <h1>{id ? "Edit staff member" : "Add staff member"}</h1>
      <div className="detail">
        <form className="panel" onSubmit={submit} noValidate>
          <div className="photo-pick">
            <Avatar name={form.name || "?"} url={preview} size={112} />
            <div className="row">
              <label className="btn alt file-btn">
                <Icon name="camera" />{preview ? "Change photo" : "Add photo"}
                <input id="photo" type="file" accept="image/*" onChange={pick} />
              </label>
              {preview && (
                <button type="button" className="btn ghost" onClick={() => { setPhoto(null); setPreview(null); }}>Remove</button>
              )}
            </div>
            <p className="muted small" style={{ flexBasis: "100%", margin: 0 }}>A clear, front-facing photo on a plain background. It's cropped to a square.</p>
          </div>

          <div className="form">
            <label className="field full"><span>Full name</span>
              <input id="name" value={form.name} onChange={set("name")} required autoComplete="off" /></label>
            <label className="field"><span>Job title</span>
              <input id="title" value={form.title} onChange={set("title")} required /></label>
            <label className="field"><span>Department</span>
              <input id="dept" value={form.dept} onChange={set("dept")} list="dept-list" required />
              <datalist id="dept-list">{DEPTS.map((d) => <option key={d} value={d} />)}</datalist></label>
            <label className="field"><span>Work email</span>
              <input id="email" type="email" value={form.email} onChange={set("email")} placeholder="name@kizuri-international.com" /></label>
            <label className="field"><span>Work phone</span>
              <input id="phone" type="tel" value={form.phone} onChange={set("phone")} placeholder="+232 …" /></label>
            <label className="field"><span>Issue date</span>
              <input id="issued" type="date" value={form.issued} onChange={set("issued")} required /></label>
            <label className="field"><span>Expiry date</span>
              <input id="expires" type="date" value={form.expires} onChange={set("expires")} required /></label>
            <label className="field full"><span>Staff ID number</span>
              <input id="staffNo" value={form.staffNo} onChange={(e) => setForm({ ...form, staffNo: e.target.value.toUpperCase() })}
                placeholder="Leave empty to create one, e.g. KZ-2026-0007" autoComplete="off" />
            </label>
          </div>
          {error && <ErrorNote text={error} />}
          <div className="row" style={{ marginTop: 20 }}>
            <button className="btn" disabled={busy}>{busy ? "Saving…" : id ? "Save changes" : "Create ID card"}</button>
            <a className="btn ghost" href={id ? `#/staff/${id}` : "#/staff"}>Cancel</a>
          </div>
        </form>
        <aside className="preview-col">
          <p className="muted small">Live preview</p>
          {design && <div style={{ maxWidth: design === "landscape" ? 440 : 300 }}><IdCard s={live} side="front" design={design} /></div>}
        </aside>
      </div>
    </>
  );
}
