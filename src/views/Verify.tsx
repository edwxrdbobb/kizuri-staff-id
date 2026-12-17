import { useEffect, useRef, useState } from "react";
import { useApp } from "../app";
import { errorText, type Method, type VerifyResult } from "../backend/types";
import { Avatar, Icon, Loading, ErrorNote } from "../components/ui";
import { fmtDate, fmtTime } from "../lib/dates";
import { cameraSupported, decodeImageFile, startCamera } from "../lib/scan";
import { parseToken } from "../lib/qr";

const WHY: Record<string, string> = {
  expired: "This card has expired.",
  suspended: "This card is suspended.",
  revoked: "This card has been revoked.",
  replaced: "This card was replaced by a newer one.",
  unknown: "This QR code isn't a Kizuri staff card.",
};

/** The big answer a guard needs: VALID or NOT VALID, with the photo to compare. */
export function ResultView({ r, children }: { r: VerifyResult; children?: React.ReactNode }) {
  const ok = r.result === "valid";
  const s = r.staff;
  return (
    <section className="result" aria-live="assertive">
      <div className={`verdict ${ok ? "ok" : "no"}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{ok ? <><circle cx="12" cy="12" r="10" /><path d="M7 12.5l3.5 3.5L17 9" /></> : <><circle cx="12" cy="12" r="10" /><path d="M8 8l8 8M16 8l-8 8" /></>}</svg>
        <div>
          <b>{ok ? "Valid ID" : "Not valid"}</b>
          <span>{ok ? "Active Kizuri International staff card." : WHY[r.result]}</span>
        </div>
      </div>
      {s && (
        <div className="who">
          <Avatar name={s.name} url={s.photoUrl} size={120} square />
          <div>
            <h2>{s.name}</h2>
            <p style={{ margin: "6px 0 2px", fontWeight: 600, color: "var(--brand)" }}>{s.title}</p>
            <p className="muted" style={{ margin: 0 }}>{s.dept} · Kizuri International</p>
          </div>
        </div>
      )}
      {s && ok && <p className="compare">Check that the photo matches the person in front of you.</p>}
      <dl className="facts">
        {s?.staffNo && <><dt>Staff ID</dt><dd>{s.id ? <a href={`#/staff/${s.id}`}>{s.staffNo}</a> : s.staffNo}</dd></>}
        {s?.expires && <><dt>Expires</dt><dd>{fmtDate(s.expires)}</dd></>}
        {s?.statusReason && !ok && <><dt>Reason</dt><dd>{s.statusReason}</dd></>}
        <dt>Checked</dt><dd>{fmtTime(r.checkedAt)}</dd>
      </dl>
      {children && <div className="row">{children}</div>}
    </section>
  );
}

export function Verify() {
  const { backend } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const handling = useRef(false);
  const [camera, setCamera] = useState<"off" | "starting" | "on">("off");
  const [camError, setCamError] = useState("");
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState("");
  const [error, setError] = useState("");

  const stop = () => {
    stopRef.current?.();
    stopRef.current = null;
    setCamera("off");
  };
  useEffect(() => stop, []);

  async function check(token: string, method: Method) {
    setBusy(true);
    setError("");
    try {
      const r = await backend.verify(token, method);
      setResult(r);
      try { navigator.vibrate?.(r.result === "valid" ? 80 : [120, 80, 120]); } catch { /* not supported */ }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function onText(text: string, method: Method) {
    const token = parseToken(text);
    if (!token) {
      setError("That QR code isn't a Kizuri staff card.");
      return;
    }
    await check(token, method);
  }

  async function startCam() {
    setCamError("");
    setResult(null);
    setCamera("starting");
    try {
      stopRef.current = await startCamera(video.current!, async (text) => {
        if (handling.current) return;
        handling.current = true;
        stop();
        await onText(text, "scan");
        handling.current = false;
      });
      setCamera("on");
    } catch (e) {
      setCamera("off");
      const name = (e as Error)?.name;
      setCamError(
        name === "NotAllowedError" || name === "SecurityError"
          ? "The camera isn't available here. Allow camera access, or take a photo of the QR code instead."
          : "Couldn't start the camera. Take a photo of the QR code instead.",
      );
    }
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setResult(null);
    setBusy(true);
    setError("");
    try {
      const text = await decodeImageFile(file);
      if (!text) {
        setError("No QR code found in that picture. Fill the frame with the code and try again.");
        setBusy(false);
        return;
      }
      await onText(text, "scan");
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  async function onManual(e: React.FormEvent) {
    e.preventDefault();
    const v = manual.trim();
    if (!v) return;
    setResult(null);
    if (parseToken(v)) return onText(v, "manual");
    // A staff ID number: look the person up, then check their current card.
    try {
      setBusy(true);
      const all = await backend.listStaff();
      const hit = all.find((s) => s.staffNo.toUpperCase() === v.toUpperCase());
      if (!hit) {
        setBusy(false);
        setError(`No staff member has the ID ${v.toUpperCase()}.`);
        return;
      }
      await check(hit.token, "manual");
    } catch (err) {
      setBusy(false);
      setError(errorText(err));
    }
  }

  const again = () => {
    setResult(null);
    setError("");
    if (cameraSupported()) startCam();
  };

  return (
    <>
      <h1>Verify a card</h1>
      <div className="scan">
        <section>
          {result ? (
            <ResultView r={result}>
              <button className="btn" onClick={again}><Icon name="scan" />Scan next card</button>
              {result.staff?.id && <a className="btn ghost" href={`#/staff/${result.staff.id}`}>Open staff record</a>}
            </ResultView>
          ) : (
            <div className="viewfinder">
              <video ref={video} hidden={camera === "off"} aria-label="Camera view" />
              {camera !== "off" && <div className="frame" aria-hidden="true" />}
              {camera === "off" && (
                <div className="msg">
                  <Icon name="scan" size={56} />
                  <p>Point the camera at the QR code on the back of the ID card.</p>
                </div>
              )}
              {busy && <div className="msg busy"><Loading text="Checking card…" /></div>}
            </div>
          )}
          {error && <ErrorNote text={error} />}
        </section>

        <section className="how">
          {!result && (camera === "on" ? (
            <button className="btn" onClick={stop}><Icon name="stop" />Stop camera</button>
          ) : (
            <button className="btn" onClick={startCam} disabled={camera === "starting" || !cameraSupported()}>
              <Icon name="camera" />{camera === "starting" ? "Starting camera…" : "Scan with camera"}
            </button>
          ))}
          {camError && <p className="note">{camError}</p>}
          <label className="btn alt file-btn">
            <Icon name="image" />Take or choose a photo of the QR
            <input id="qr-photo" type="file" accept="image/*" capture="environment" onChange={onPhoto} />
          </label>
          <form className="panel" onSubmit={onManual}>
            <label className="field">
              <span>Or type a staff ID or paste a card link</span>
              <div className="manual">
                <input id="manual" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="KZ-2026-0001" autoComplete="off" />
                <button className="btn" disabled={busy}>Check</button>
              </div>
            </label>
          </form>
          <p className="muted small">Every check is logged with the time and result.</p>
        </section>
      </div>
    </>
  );
}

/** Opened from the QR code link (#/v/<token>). Works without signing in. */
export function Check({ token }: { token: string }) {
  const { backend, me } = useApp();
  const [r, setR] = useState<VerifyResult | null>(null);
  const [error, setError] = useState("");
  const once = useRef("");
  useEffect(() => {
    if (once.current === token) return;
    once.current = token;
    backend.verify(token, "link").then(setR, (e) => setError(errorText(e)));
  }, [backend, token]);

  if (error) return <ErrorNote text={error} />;
  if (!r) return <Loading text="Checking card…" />;
  return (
    <>
      <h1 className="center">ID card check</h1>
      <ResultView r={r}>
        {me.role !== "pending" && <a className="btn" href="#/verify"><Icon name="scan" />Scan another card</a>}
      </ResultView>
    </>
  );
}
