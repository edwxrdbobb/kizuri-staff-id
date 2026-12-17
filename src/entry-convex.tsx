import { StrictMode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { ConvexReactClient, useConvexAuth } from "convex/react";
import { ConvexAuthProvider, useAuthActions } from "@convex-dev/auth/react";
import { api } from "../convex/_generated/api";
import { convexBackend } from "./backend/convex";
import type { Backend, Me } from "./backend/types";
import { AppProvider, useRoute } from "./app";
import { Root } from "./Root";
import { Bare } from "./components/Shell";
import { Check } from "./views/Verify";
import { SignIn } from "./views/SignIn";
import { Loading } from "./components/ui";

const GUEST: Me = { id: "", role: "pending", username: "" };

function Gate({ backend }: { backend: Backend }) {
  const route = useRoute();
  const { isLoading, isAuthenticated } = useConvexAuth();
  const { signOut } = useAuthActions();
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) return setMe(null);
    let live = true;
    backend.me().then((m) => live && setMe(m), () => live && setMe(null));
    const off = backend.subscribe(() => backend.me().then((m) => live && setMe(m)));
    return () => { live = false; off(); };
  }, [backend, isLoading, isAuthenticated]);

  // The QR link opens for anyone: guards and the public don't need an account.
  if (route.name === "check" && (!isAuthenticated || me?.role === "pending")) {
    return (
      <AppProvider backend={backend} me={me ?? GUEST}>
        <Bare><Check token={route.token} /></Bare>
      </AppProvider>
    );
  }
  if (isLoading || (isAuthenticated && me === undefined)) return <Bare><Loading /></Bare>;
  if (!isAuthenticated || !me) return <Bare><SignIn /></Bare>;
  if (me.role === "pending") {
    return (
      <Bare>
        <section className="panel narrow">
          <h1>Waiting for approval</h1>
          <p>You're signed in as <b>{me.username || "a new user"}</b>. An admin needs to give your account access in Settings before you can use the app.</p>
          <button className="btn ghost" onClick={() => void signOut()}>Sign out</button>
        </section>
      </Bare>
    );
  }
  return (
    <AppProvider backend={backend} me={me} signOut={() => void signOut()}>
      <Root />
    </AppProvider>
  );
}

function App({ client }: { client: ConvexReactClient }) {
  const backend = useMemo(() => convexBackend(client), [client]);
  return (
    <ConvexAuthProvider
      client={client}
      api={{ refreshSession: api.auth.refreshSession, signOut: api.auth.signOut, isAuthenticated: api.auth.isAuthenticated }}
    >
      <Gate backend={backend} />
    </ConvexAuthProvider>
  );
}

export function start(el: HTMLElement) {
  const client = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);
  createRoot(el).render(
    <StrictMode>
      <App client={client} />
    </StrictMode>,
  );
}
