import { useRef, useState } from "react";
import { go, useApp, useData } from "../app";
import { errorText } from "../backend/types";
import { Chip, ErrorNote, Icon, IdCard, Loading } from "../components/ui";
import { daysUntil, fmtDate, fmtTime } from "../lib/dates";
import { canvasToPng, drawBack, drawFront, saveFile } from "../lib/exportCard";
import { verifyLink } from "../lib/qr";
import { fileSafe } from "../lib/text";

export function StaffDetail({ id }: { id: string }) {
  const { backend, me, toast, confirm } = useApp();
  const staff = useData(() => backend.getStaff(id), [id]);
  const settings = useData(() => backend.getSettings(), []);
  const [busy, setBusy] = useState("");
  const cards = useRef<HTMLDivElement>(null);
  const isAdmin = me.role === "admin";

  if (staff.loading && !staff.data) return <Loading />;
  if (staff.error) return <ErrorNote text={staff.error} />;
  const s = staff.data;
  if (!s) return (
    <>
      <a className="back" href="#/staff"><Icon name="back" />Back to staff</a>
      <ErrorNote text="This staff record no longer exists." />
    </>
  );
  const address = settings.data?.address ?? "";
  const publicUrl = settings.data?.publicUrl ?? "";
  const design = settings.data?.design ?? "classic";

  async function run(label: string, fn: () => Promise<unknown>, done: string) {
    setBusy(label);
    try {
      await fn();
      toast(done);
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy("");
    }
  }

  async function download(side: "front" | "back") {
    if (!s) return;
    await run(side, async () => {
      const canvas = side === "front" ? await drawFront(s, design) : await drawBack(s, address, publicUrl, design);
      const r = await saveFile(await canvasToPng(canvas), `${fileSafe(s.name)}-${s.staffNo}-${side}.png`);
      if (r === "declined") throw new Error("Download cancelled");
    }, `${side === "front" ? "Front" : "Back"} of card downloaded`);
  }

  function show(side: number) {
    const el = cards.current?.children[side] as HTMLElement | undefined;
    el?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }

  const link = verifyLink(s.token, publicUrl);
  const days = daysUntil(s.expires);

  return (
    <>
      <a className="back" href="#/staff"><Icon name="back" />Back to staff</a>
      <div className="spread">
        <div>
          <h1>{s.name}</h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>{s.title} · {s.dept}</p>
        </div>
        <Chip result={s.result} expiringSoon={days <= 30} />
      </div>

      <div className="detail">
        <section>
          <div className="side-switch" role="group" aria-label="Card side">
            <button className="btn ghost" onClick={() => show(0)}>Front</button>
            <button className="btn ghost" onClick={() => show(1)}>Back (QR)</button>
          </div>
          {settings.data ? (
            <div className={`cards${design === "landscape" ? " wide" : ""}`} ref={cards}>
              <div><IdCard s={s} side="front" design={design} /></div>
              <div><IdCard s={s} side="back" design={design} address={address} publicUrl={publicUrl} /></div>
            </div>
          ) : <Loading />}
          <div className="row">
            <button className="btn alt" disabled={!!busy || !settings.data} onClick={() => download("front")}><Icon name="download" />{busy === "front" ? "Preparing…" : "Front PNG"}</button>
            <button className="btn alt" disabled={!!busy || !settings.data} onClick={() => download("back")}><Icon name="download" />{busy === "back" ? "Preparing…" : "Back PNG"}</button>
          </div>
        </section>

        <section className="panel">
          <h2>Details</h2>
          <dl className="facts">
            <dt>Staff ID</dt><dd>{s.staffNo}</dd>
            <dt>Job title</dt><dd>{s.title}</dd>
            <dt>Department</dt><dd>{s.dept}</dd>
            <dt>Email</dt><dd>{s.email || "—"}</dd>
            <dt>Phone</dt><dd>{s.phone || "—"}</dd>
            <dt>Issued</dt><dd>{fmtDate(s.issued)}</dd>
            <dt>Expires</dt><dd>{fmtDate(s.expires)}{s.result === "valid" && ` (in ${days} days)`}</dd>
            <dt>Card version</dt><dd>{s.version}{s.version > 1 && " (older cards no longer verify)"}</dd>
            {s.statusReason && <><dt>Reason</dt><dd>{s.statusReason}</dd></>}
          </dl>

          <h3 style={{ marginTop: 22 }}>Verification link</h3>
          <p className="muted small" style={{ margin: "6px 0 10px" }}>This is what the QR code opens. Anyone can open it to see if the card is valid.</p>
          <div className="row">
            <a className="btn ghost" href={`#/v/${s.token}`}>Open check page</a>
            <button className="btn ghost" onClick={() => navigator.clipboard.writeText(link).then(() => toast("Link copied"), () => toast("Couldn't copy here"))}>
              <Icon name="copy" />Copy link
            </button>
          </div>

          {isAdmin && (
            <div className="actions">
              <a className="btn" href={`#/staff/${s.id}/edit`}><Icon name="edit" />Edit</a>
              <button className="btn ghost" disabled={!!busy} onClick={async () => {
                const reason = await confirm({ title: "Reissue this card?", message: "Use this when a card is lost or damaged. A new QR code is made, the dates restart, and the old card will show as replaced.", ok: "Reissue card", reason: true });
                if (reason !== null) run("reissue", () => backend.reissue(s.id, reason), "New card issued — download and share it");
              }}><Icon name="refresh" />Reissue card</button>
              {s.status === "active" ? (
                <button className="btn ghost" disabled={!!busy} onClick={async () => {
                  const reason = await confirm({ title: `Suspend ${s.name}'s card?`, message: "Scans will show NOT VALID until you reactivate it.", ok: "Suspend", reason: true });
                  if (reason !== null) run("suspend", () => backend.setStatus(s.id, "suspended", reason), "Card suspended");
                }}><Icon name="pause" />Suspend</button>
              ) : (
                <button className="btn ghost" disabled={!!busy} onClick={() => run("activate", () => backend.setStatus(s.id, "active"), "Card reactivated")}>
                  <Icon name="play" />Reactivate
                </button>
              )}
              {s.status !== "revoked" && (
                <button className="btn danger" disabled={!!busy} onClick={async () => {
                  const reason = await confirm({ title: `Revoke ${s.name}'s card?`, message: "For staff who have left. Scans will show NOT VALID. You can reactivate it later if needed.", ok: "Revoke card", danger: true, reason: true });
                  if (reason !== null) run("revoke", () => backend.setStatus(s.id, "revoked", reason), "Card revoked");
                }}><Icon name="ban" />Revoke</button>
              )}
              <button className="btn danger" disabled={!!busy} onClick={async () => {
                const ok = await confirm({ title: `Delete ${s.name}?`, message: "This permanently removes the record and photo. Their card will show as not recognised. To keep a record, revoke the card instead.", ok: "Delete", danger: true });
                if (ok !== null) {
                  await run("delete", () => backend.removeStaff(s.id), "Staff record deleted");
                  go("staff");
                }
              }}><Icon name="trash" />Delete</button>
            </div>
          )}
        </section>
      </div>

      <section className="panel" style={{ marginTop: 20 }}>
        <h2>Check history</h2>
        {s.checks.length ? (
          <ul className="list">
            {s.checks.map((c) => (
              <li key={c.id}>
                <div className="grow">
                  <b>{fmtTime(c.at)}</b>
                  <span className="muted small">{c.method === "link" ? "Opened link" : c.method === "manual" ? "Typed in" : "Scanned"}</span>
                </div>
                <Chip result={c.result} />
              </li>
            ))}
          </ul>
        ) : <p className="empty">This card hasn't been checked yet.</p>}
      </section>
    </>
  );
}
