import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { demoBackend } from "./backend/demo";
import { AppProvider } from "./app";
import { Root } from "./Root";

export function start(el: HTMLElement) {
  const backend = demoBackend();
  createRoot(el).render(
    <StrictMode>
      <AppProvider backend={backend} me={{ id: "demo", role: "admin", username: "demo admin" }}>
        <Root />
      </AppProvider>
    </StrictMode>,
  );
}
