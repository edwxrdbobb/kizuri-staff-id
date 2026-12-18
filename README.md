# Kizuri Staff ID

A web app (installable on phones as a PWA) for Kizuri International to:

- **add staff**: photo, name, job title, department, contacts, staff ID number, and issue and expiry dates
- **issue virtual ID cards**: a branded front and a back with a QR code, both downloadable as PNG files for printing or sharing
- **verify cards**: scan the QR code with the app's camera scanner, a photo, or any phone camera. You get a large **VALID** or **NOT VALID** result with the photo to compare
- **manage cards**: suspend, revoke, reactivate, or reissue a lost card (the old QR code then shows as *replaced*)
- **look up staff**: the full record, check history, and a dashboard of cards that are expiring, expired or suspended

Built with **React + Vite** and **Convex** (database, file storage, auth). It's hosted on **Vercel**.

---

## How it works

| Piece | Where |
|---|---|
| Database tables: `staff`, `verifications`, `retiredTokens`, `audit`, `settings`, `users` | `convex/schema.ts` |
| Staff CRUD, card status, reissue, photo upload | `convex/staff.ts` |
| Public QR check, logging every check | `convex/verify.ts` |
| Admin sign-in (one shared password from the `ADMIN_PASSWORD` env var, via Convex Auth) | `convex/auth.ts`, `convex/users.ts` |
| Screens | `src/views/*` |
| The ID card on screen and as PNG | `src/components/ui.tsx`, `src/lib/exportCard.ts` |
| QR scanning (camera, photo, BarcodeDetector or jsQR) | `src/lib/scan.ts` |

### Security model
- The QR code holds only a link: `https://<your-site>/#/v/<token>`. The token is 128 random bits and contains **no personal data**. It can't be guessed, so nobody can find other cards by trying tokens.
- The server decides every check from the database's **current** status. A revoked, suspended, expired or reissued card shows **NOT VALID** even though the printed QR still scans.
- Anyone can open a QR link, but the public page shows only the photo, name, job title and department. Signed-in admins also see the staff ID, dates and status reason.
- Every check is logged in `verifications`, and every admin action in `audit`.
- **Sign-in:** there are no accounts. Every admin signs in with the same password, set as `ADMIN_PASSWORD` on the Convex deployment (at least 8 characters). Changing it changes the password for the next sign-in; sessions already open stay open until they expire. After 10 wrong passwords in 15 minutes, sign-in pauses for everyone until the 15 minutes are up.
- Sessions last at most 12 hours and end after 2 hours of inactivity (see `convex/auth.ts`).

---

## Deploy (Vercel + Convex)

You need a GitHub account, a [Convex](https://convex.dev) account and a [Vercel](https://vercel.com) account. All three have free plans.

1. **Create the Convex project.** On your computer, in this folder:
   ```bash
   npm install
   npx convex dev
   ```
   Log in and create a project called `kizuri-staff-id`. This also regenerates `convex/_generated/`, so commit it. Press Ctrl+C when it says the functions are ready. Then set the admin password for this dev backend (you'll be asked for the value):
   ```bash
   npx convex env set ADMIN_PASSWORD
   ```
2. **Get a production deploy key.** In the Convex dashboard, open the project, go to **Settings → URL & Deploy Key → Generate Production Deploy Key**, and copy it.
3. **Import the repo into Vercel.** Go to **Add New → Project** and pick this GitHub repo. `vercel.json` already sets the build command (`npx convex deploy --cmd 'npm run build'`). Under **Environment Variables**, add:
   - `CONVEX_DEPLOY_KEY` = the key from step 2 (Production environment)
4. **Deploy.** Each push to `main` now deploys the Convex backend and the website together.
5. **Set the production admin password** with `npx convex env set --prod ADMIN_PASSWORD` (you'll be asked for the value), then open the site and sign in with it. Share it only with the admins.
6. **(Optional) Use your own domain.** Add it in Vercel, e.g. `id.kizuri-international.com`, and enter it in **Settings → App web address for QR codes** *before* printing cards.

## Run locally

```bash
npm install
npm run dev            # Convex dev backend + website on http://localhost:5173
npm run dev:demo       # no backend: sample data saved in the browser
```

The camera scanner needs `https://` or `localhost`. To test on a phone, use the Vercel deployment.

## Install on a phone
- **Android (Chrome):** open the site, then **⋮ → Add to Home screen**, or use **Settings → Install the app**.
- **iPhone (Safari):** tap **Share → Add to Home Screen**.

## Commands
| Command | What it does |
|---|---|
| `npm run dev` | Convex dev deployment + Vite dev server |
| `npm run build` | Type-check and build the website into `dist/` |
| `npm run typecheck` | Type-check the frontend and the Convex functions |
| `npm run build:demo` | Build the browser-only demo |

## Ideas for later
- Rate-limit the public check with `@convex-dev/rate-limiter`
- Bulk import staff from a spreadsheet
- Print sheets (several cards per A4 page with crop marks)
- An email-based password reset (Convex Auth's email method + Resend)
