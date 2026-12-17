import { useMemo, useState } from "react";
import { go, useApp, useData, type StaffFilter } from "../app";
import { Avatar, Chip, ErrorNote, Icon, Loading } from "../components/ui";
import { daysUntil } from "../lib/dates";
import type { Staff } from "../backend/types";

const FILTER_LABEL: Record<StaffFilter, string> = {
  all: "All staff",
  active: "Active",
  expiring: "Expiring in 30 days",
  expired: "Expired",
  blocked: "Suspended or revoked",
};

function matches(s: Staff, f: StaffFilter) {
  if (f === "all") return true;
  if (f === "active") return s.result === "valid";
  if (f === "expiring") return s.result === "valid" && daysUntil(s.expires) <= 30;
  if (f === "expired") return s.result === "expired";
  return s.result === "suspended" || s.result === "revoked";
}

export function StaffList({ filter }: { filter: StaffFilter }) {
  const { backend, me } = useApp();
  const { data, error, loading } = useData(() => backend.listStaff(), []);
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("");

  const depts = useMemo(() => [...new Set((data ?? []).map((s) => s.dept))].sort(), [data]);
  const rows = (data ?? []).filter((s) => {
    const needle = q.trim().toLowerCase();
    const hit = !needle || [s.name, s.staffNo, s.title, s.email].some((v) => v.toLowerCase().includes(needle));
    return hit && (!dept || s.dept === dept) && matches(s, filter);
  });

  return (
    <>
      <div className="spread">
        <h1>Staff</h1>
        {me.role === "admin" && <a className="btn" href="#/staff/new"><Icon name="plus" />Add staff</a>}
      </div>
      <div className="tools">
        <input id="staff-search" type="search" placeholder="Search name, staff ID, title or email" aria-label="Search staff"
          value={q} onChange={(e) => setQ(e.target.value)} />
        <select id="staff-filter" aria-label="Card status" value={filter}
          onChange={(e) => go(e.target.value === "all" ? "staff" : `staff/${e.target.value}`)}>
          {Object.entries(FILTER_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select id="staff-dept" aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">All departments</option>
          {depts.map((d) => <option key={d}>{d}</option>)}
        </select>
      </div>
      {error && <ErrorNote text={error} />}
      {loading && !data ? <Loading text="Loading staff…" /> : (
        <>
          <p className="muted small">{rows.length} of {data?.length ?? 0} staff</p>
          {rows.length ? (
            <div className="grid">
              {rows.map((s) => (
                <button key={s.id} className="person" onClick={() => go(`staff/${s.id}`)}>
                  <Avatar name={s.name} url={s.photoUrl} size={56} />
                  <span className="grow">
                    <b>{s.name}</b>
                    <small>{s.title} · {s.dept}</small>
                    <small>{s.staffNo}</small>
                  </span>
                  <Chip result={s.result} expiringSoon={daysUntil(s.expires) <= 30} />
                </button>
              ))}
            </div>
          ) : (
            <div className="panel empty-state">
              <p>{data?.length ? "No staff match these filters." : "No staff yet."}</p>
              {!data?.length && me.role === "admin" && <a className="btn" href="#/staff/new"><Icon name="plus" />Add the first staff member</a>}
            </div>
          )}
        </>
      )}
    </>
  );
}
