import { useState } from "react";
import { useMutation } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "../../convex/_generated/api";
import { errorText } from "../backend/types";
import { ErrorNote } from "../components/ui";

/** One shared admin password (the ADMIN_PASSWORD env var on the Convex deployment). */
export function SignIn() {
  const signInWithPassword = useMutation(api.auth.signInWithPassword);
  const { setSession } = useAuthActions();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setPending(true);
    try {
      const r = await signInWithPassword({ password });
      if (r.status === "complete") await setSession(r.tokens);
      else setError(r.message);
    } catch (x) {
      setError(errorText(x));
    }
    setPending(false);
  }

  return (
    <section className="panel narrow">
      <h1>Sign in</h1>
      <p className="muted">For Kizuri admins. To check a card, just scan its QR code — no sign-in needed.</p>
      <form onSubmit={submit} className="form" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
        {/* A hidden username lets password managers save and fill this password. */}
        <input type="text" name="username" autoComplete="username" value="Kizuri admin" readOnly hidden />
        <label className="field"><span>Password</span>
          <input id="password" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password" required autoFocus disabled={pending} /></label>
        {error && <ErrorNote text={error} />}
        <button className="btn" disabled={pending}>{pending ? "Please wait…" : "Sign in"}</button>
      </form>
    </section>
  );
}
