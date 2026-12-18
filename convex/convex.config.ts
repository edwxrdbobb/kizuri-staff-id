import { defineApp } from "convex/server";
import { v } from "convex/values";
import auth from "@convex-dev/auth/convex.config";

const app = defineApp({
  env: {
    // The one password every admin signs in with. Optional so the app still
    // deploys before it is set; sign-in explains what to do until then.
    // Set it with `npx convex env set ADMIN_PASSWORD` (add `--prod` for production).
    ADMIN_PASSWORD: v.optional(v.string()),
  },
});
// The core must be mounted as `auth` (the default name).
app.use(auth);
export default app;
