import { useState } from "react";
import { useSignInWithUsernamePassword, useSignUpWithUsernamePassword } from "@convex-dev/auth/methods/username-password/react";
import { api } from "../../convex/_generated/api";

const MESSAGES: Record<string, string> = {
  USER_NOT_FOUND: "No account with that username.",
  INVALID_CREDENTIALS: "That password isn't right.",
  RATE_LIMITED: "Too many attempts. Wait a minute and try again.",
  USERNAME_TAKEN: "That username is already taken.",
  USERNAME_TOO_SHORT: "Choose a username.",
  USERNAME_TOO_LONG: "That username is too long.",
  USERNAME_HAS_SURROUNDING_WHITESPACE: "Remove the spaces at the start or end of the username.",
  USERNAME_HAS_INVALID_CHARACTERS: "Use letters, numbers, dots, dashes or underscores in the username.",
  PASSWORD_TOO_SHORT: "Use a password of at least 10 characters.",
  PASSWORD_TOO_LONG: "That password is too long.",
  PASSWORD_HAS_SURROUNDING_WHITESPACE: "Remove the spaces at the start or end of the password.",
  PASSWORD_TOO_COMMON: "That password is too common. Choose a less obvious one.",
  OTHER_ERROR: "Something went wrong. Check your connection and try again.",
};

export function SignIn() {
  const { signIn, pending: p1 } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: p2 } = useSignUpWithUsernamePassword(api.auth);
  const [mode, setMode] = useState<"in" | "up">("in");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const pending = p1 || p2;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const creds = { username: username.trim(), password };
    const r = mode === "in" ? await signIn(creds) : await signUp(creds);
    if (r.status !== "complete") {
      const code = (r as { userError?: { error?: string } }).userError?.error ?? "OTHER_ERROR";
      setError(MESSAGES[code] ?? MESSAGES.OTHER_ERROR);
    }
  }

  return (
    <section className="panel narrow">
      <h1>{mode === "in" ? "Sign in" : "Create an account"}</h1>
      <p className="muted">
        {mode === "in"
          ? "For Kizuri admins and verifiers. To check a card, just scan its QR code — no account needed."
          : "The first account becomes the admin. Later accounts wait until an admin approves them."}
      </p>
      <form onSubmit={submit} className="form" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
        <label className="field"><span>Username</span>
          <input id="username" name="username" value={username} onChange={(e) => setUsername(e.target.value)}
            autoComplete="username" autoCapitalize="none" required disabled={pending} /></label>
        <label className="field"><span>Password</span>
          <input id="password" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "in" ? "current-password" : "new-password"} required disabled={pending} />
          {mode === "up" && <small>At least 10 characters.</small>}</label>
        {error && <p className="errbox" role="alert">{error}</p>}
        <button className="btn" disabled={pending}>{pending ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}</button>
      </form>
      <p style={{ marginTop: 16 }}>
        {mode === "in" ? "New here? " : "Already have an account? "}
        <button className="linkbtn" onClick={() => { setMode(mode === "in" ? "up" : "in"); setError(""); }}>
          {mode === "in" ? "Create an account" : "Sign in"}
        </button>
      </p>
    </section>
  );
}
