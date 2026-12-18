import { useApp, useData } from "../app";
import { Avatar, Chip, IdCard, Icon, Loading, ErrorNote } from "../components/ui";
import { daysUntil, fmtDate, fmtTime } from "../lib/dates";

export function Home() {
  const { backend, me } = useApp();
  const stats = useData(() => backend.stats(), []);
  const staff = useData(() => backend.listStaff(), []);
  const checks = useData(() => backend.recentChecks(8), []);
  const design = useData(() => backend.getSettings(), []).data?.design;
  const isAdmin = me.role === "admin";

  const sample = staff.data?.find((s) => s.result === "valid") ?? staff.data?.[0];
  const expiring = (staff.data ?? [])
    .filter((s) => s.result === "valid" && daysUntil(s.expires) <= 30)
    .sort((a, b) => a.expires.localeCompare(b.expires))
    .slice(0, 6);

  return (
    <>
      <section className="hero">
        <div>
          <h1>Staff ID cards</h1>
          <p>Create a virtual ID card for every Kizuri staff member, and check any card in seconds by scanning its QR code.</p>
          <div className="row">
            {isAdmin && <a className="btn" href="#/staff/new"><Icon name="plus" />Add staff</a>}
            <a className="btn alt" href="#/verify"><Icon name="scan" />Verify a card</a>
          </div>
        </div>
        {sample && design && (
          <a className={`mini${design === "landscape" ? " wide" : ""}`} href={`#/staff/${sample.id}`} aria-label={`Open ${sample.name}`}>
            <IdCard s={sample} side="front" design={design} />
          </a>
        )}
      </section>

      {stats.error && <ErrorNote text={stats.error} />}
      <div className="stats">
        <a className="stat good" href="#/staff/active"><b>{stats.data?.valid ?? "–"}</b><span>Active cards</span></a>
        <a className="stat warn" href="#/staff/expiring"><b>{stats.data?.expiring ?? "–"}</b><span>Expiring in 30 days</span></a>
        <a className="stat bad" href="#/staff/expired"><b>{stats.data?.expired ?? "–"}</b><span>Expired</span></a>
        <a className="stat bad" href="#/staff/blocked"><b>{stats.data?.blocked ?? "–"}</b><span>Suspended or revoked</span></a>
      </div>

      <div className="cols">
        <section className="panel">
          <div className="spread"><h2>Recent checks</h2><a href="#/verify">Scan a card</a></div>
          {checks.loading && !checks.data ? <Loading /> : checks.data?.length ? (
            <ul className="list">
              {checks.data.map((c) => (
                <li key={c.id}>
                  <div className="grow">
                    {c.staffId ? <a href={`#/staff/${c.staffId}`}><b>{c.name}</b></a> : <b>{c.name}</b>}
                    <span className="muted small">{fmtTime(c.at)} · {c.method === "link" ? "opened link" : c.method === "manual" ? "typed in" : "scanned"}</span>
                  </div>
                  <Chip result={c.result} />
                </li>
              ))}
            </ul>
          ) : <p className="empty">No cards have been checked yet.</p>}
        </section>

        <section className="panel">
          <div className="spread"><h2>Expiring soon</h2><a href="#/staff/expiring">See all</a></div>
          {staff.loading && !staff.data ? <Loading /> : expiring.length ? (
            <ul className="list">
              {expiring.map((s) => (
                <li key={s.id}>
                  <Avatar name={s.name} url={s.photoUrl} size={40} />
                  <div className="grow">
                    <a href={`#/staff/${s.id}`}><b>{s.name}</b></a>
                    <span className="muted small">Expires {fmtDate(s.expires)} · in {daysUntil(s.expires)} days</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="empty">No cards expire in the next 30 days.</p>}
        </section>
      </div>
    </>
  );
}
