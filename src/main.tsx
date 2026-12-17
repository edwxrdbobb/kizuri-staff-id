import "./styles.css";
import "./lib/install";

const demo = import.meta.env.VITE_DEMO === "true" || !import.meta.env.VITE_CONVEX_URL;

// Load only the code this build needs: the Convex app, or the browser-only demo.
(demo ? import("./entry-demo") : import("./entry-convex")).then((m) => m.start(document.getElementById("root")!));
