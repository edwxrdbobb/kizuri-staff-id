import type { ReactNode } from "react";
import type { Result, Staff } from "../backend/types";
import { fmtDate } from "../lib/dates";
import { qrMatrix, qrPath, verifyLink } from "../lib/qr";
import { initials } from "../lib/text";
import { STAMP } from "../lib/exportCard";

// ---------- icons (stroke, inherit colour) ----------
const P: Record<string, ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  users: <><circle cx="9" cy="8" r="4" /><path d="M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M17 4a4 4 0 0 1 0 8M22 21v-1a6 6 0 0 0-3-5.2" /></>,
  scan: <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M7 12h10" />,
  gear: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />,
  download: <path d="M12 3v12M7 10l5 5 5-5M4 21h16" />,
  refresh: <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />,
  pause: <path d="M9 5v14M15 5v14" />,
  play: <path d="M7 4l12 8-12 8z" />,
  ban: <><circle cx="12" cy="12" r="9" /><path d="M5.6 5.6l12.8 12.8" /></>,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  back: <path d="M15 18l-6-6 6-6" />,
  camera: <><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><circle cx="12" cy="13" r="4" /></>,
  image: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-9 9" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  out: <path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h11" />,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
};

export function Icon({ name, size = 20 }: { name: keyof typeof P | string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {P[name]}
    </svg>
  );
}

// ---------- brand ----------
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      <path d="M8 0H92Q100 0 100 8V12L12 100H8Q0 100 0 92V8Q0 0 8 0Z" fill="#F39522" />
      <path d="M27 30L27 97L97 97Z" fill="#622870" stroke="#622870" strokeWidth={6} strokeLinejoin="round" />
    </svg>
  );
}

function CardLogo() {
  return (
    <div className="logo">
      <Mark />
      <div>
        <span className="w1">KIZURI</span>
        <span className="w2">INTERNATIONAL</span>
      </div>
    </div>
  );
}

// ---------- people ----------
export function Avatar({ name, url, size = 48, square }: { name: string; url: string | null; size?: number; square?: boolean }) {
  const style = { width: size, height: size, fontSize: size * 0.36, borderRadius: square ? size * 0.16 : "50%" };
  return url
    ? <img className="avatar" src={url} alt="" style={style} />
    : <span className="initials" style={style} aria-hidden="true">{initials(name)}</span>;
}

export const RESULT_LABEL: Record<Result, string> = {
  valid: "Active",
  expired: "Expired",
  suspended: "Suspended",
  revoked: "Revoked",
  replaced: "Replaced",
  unknown: "Not recognised",
};

export function Chip({ result, expiringSoon }: { result: Result; expiringSoon?: boolean }) {
  if (result === "valid" && expiringSoon) return <span className="chip expiring">Expiring soon</span>;
  const cls = result === "valid" ? "active" : result === "unknown" || result === "replaced" ? "invalid" : result;
  return <span className={`chip ${cls}`}>{RESULT_LABEL[result]}</span>;
}

// ---------- the ID card (sizes in container units, mirrored by lib/exportCard.ts) ----------
export function CardFront({ s }: { s: Staff }) {
  return (
    <div className="idcard" role="img" aria-label={`ID card front: ${s.name}, ${s.title}, ${s.staffNo}`}>
      <CardLogo />
      <div className="band" />
      <div className="tri" />
      <div className="ph">
        {s.photoUrl ? <img src={s.photoUrl} alt="" /> : <div className="ini">{initials(s.name)}</div>}
      </div>
      <div className="nm">
        <b>{s.name}</b>
        <span className="t">{s.title}</span>
        <span className="d">{s.dept}</span>
      </div>
      <div className="info">
        <div><i>Staff ID</i><em>{s.staffNo}</em></div>
        <div><i>Expires</i><em>{fmtDate(s.expires)}</em></div>
      </div>
      <div className="foot">Staff identity card</div>
      {STAMP[s.result] && <div className="stamp">{STAMP[s.result]}</div>}
    </div>
  );
}

export function CardBack({ s, address, publicUrl }: { s: Staff; address: string; publicUrl: string }) {
  const m = qrMatrix(verifyLink(s.token, publicUrl));
  return (
    <div className="idcard backside" role="img" aria-label={`ID card back: QR code to verify ${s.name}`}>
      <CardLogo />
      <div className="qr">
        <svg viewBox={`0 0 ${m.size} ${m.size}`} shapeRendering="crispEdges">
          <path d={qrPath(m)} fill="#3B1647" />
        </svg>
      </div>
      <div className="qrbadge"><Mark /></div>
      <div className="scanlbl">Scan to verify</div>
      <div className="scanno">{s.staffNo} · card {s.version}</div>
      <div className="info">
        <div><i>Issued</i><em>{fmtDate(s.issued)}</em></div>
        <div><i>Expires</i><em>{fmtDate(s.expires)}</em></div>
      </div>
      <div className="ret">This card is the property of Kizuri International. If found, please return it to: {address}.</div>
      <div className="foot">Staff identity card</div>
    </div>
  );
}

export function Loading({ text = "Loading…" }: { text?: string }) {
  return <p className="muted" role="status">{text}</p>;
}

export function ErrorNote({ text }: { text: string }) {
  return <p className="errbox" role="alert">{text}</p>;
}
