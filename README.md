# New Leaf Nutrition

Calm, stateless clinical nutrition calculators for registered dietitians — installable as a phone/laptop app (PWA).

**Phase 1 (this release):** five calculators, Settings, and an app shell with Dashboard / News / CEU / Contacts placeholders.
No logins, no database, no environment variables.

| Tool | What it does |
|---|---|
| Intake & Requirements | kcal / protein / fluid from weight, BMI, % weight change (with timeframe), ventilation-aware kcal/kg defaults |
| Tube Feed Regimen & Flush | continuous, cyclic or bolus regimens; modular protein; free-water flushes (Q4h / Q6h / with feeds) |
| Pump Titration Scheduler | step-by-step schedule, time to goal, day-1 volume and nutrition |
| Refeeding Risk & Initiation Guard | ASPEN 2020 **or** NICE CG32 criteria, conservative day-1 kcal, advancement plan, monitoring reminders |
| IDDSI Thickener Mixing | pumps / packets / scoops per serving and per day for IDDSI drink levels 1–4 |

---

## Privacy rules (built in)

- **Calculator inputs live only in on-screen memory.** They are never written to a server, `localStorage`, `sessionStorage`, IndexedDB, cookies or analytics. They vanish on *Clear / Reset Patient*, navigation, or closing the app.
- No name, DOB, MRN, date or free-text patient fields exist anywhere.
- Inputs use `autocomplete="off"` so browsers don't keep form history.
- **Only Settings preferences** (units, rounding, default standard, kcal/kg defaults, pinned tools) are saved on the device. They contain no patient information.
- No analytics or error-tracking scripts are included.

## ⚠️ Clinical data must be verified before patient use

All formula, thickener and default values are in **`src/lib/clinicalData.ts`**, each with its source and a "checked" date.
Products get reformulated — a dietitian should confirm every value against the current label and update the date.
Clinical formulas are in **`src/lib/calculators.ts`**, with tests in **`src/lib/calculators.test.ts`**.
The best next step is to add a few real worked cases (numbers only) from your practice as extra tests.

---

## Deploy to Cloudflare (free, ~10 minutes, no coding)

1. Create a free account at **dash.cloudflare.com**.
2. In the left menu open **Compute (Workers) → Workers & Pages → Create → Import a repository**.
3. Connect GitHub and pick **`1stFret/new-leaf-nutrition`**.
4. Use these build settings:
   - **Build command:** `npm run build`
   - **Deploy command:** `npx wrangler deploy`
   - Leave everything else as the default. No environment variables are needed.
5. Click **Deploy**. When it finishes you'll get a free address like
   `https://new-leaf-nutrition.<your-account>.workers.dev`.
6. From now on, every push to the `main` branch redeploys automatically.

The `wrangler.jsonc` file tells Cloudflare to serve the built app from `dist/` and send every link to the app, so pages like `/tools/refeeding` work when refreshed or opened directly.

**Optional — keep it private while testing:** in Cloudflare open **Zero Trust → Access → Applications**, add your workers.dev address, and allow only the email addresses you choose. Visitors then get a one-time code by email before the app opens. No code changes needed.

**Optional — custom domain later:** buy one in Cloudflare (**Domain Registration**), then on the Worker open **Settings → Domains & Routes → Add custom domain**.
People who installed the app from the workers.dev address will need to reinstall it from the new domain.

## Install on iPhone

Open the site in **Safari → Share → Add to Home Screen**. It opens full-screen and works offline after the first visit.

---

## Developer commands

```bash
npm install
npm run dev      # local dev server at http://localhost:5173
npm test         # run the vitest suite
npm run build    # type-check + production build into dist/
npm run preview  # serve the production build locally
```

Stack: React 19, TypeScript, Vite, Tailwind CSS v4, vite-plugin-pwa, Vitest. Fonts (Atkinson Hyperlegible for clear numerals, Fraunces for headings) are bundled so the app works offline.

## Project layout

```
src/
  lib/
    calculators.ts        pure, unit-tested clinical math (no I/O)
    calculators.test.ts   vitest suite
    clinicalData.ts       formula / thickener / default values + sources
    units.ts              unit conversion, rounding, number formatting
  tools/                  one screen per calculator + shared field helpers
  pages/                  Dashboard, Tools launcher, Settings, Coming-soon pages
  components/             layout and UI building blocks (steppers, cards, etc.)
  state/settings.tsx      device-saved preferences (never patient data)
wrangler.jsonc            Cloudflare Workers static-assets config
.env.example              empty for Phase 1; Supabase public keys arrive in Phase 2
```

## Roadmap

- **Phase 2:** Supabase invite-only login (public sign-up off), profiles with admin/dietitian roles, `supabase/schema.sql` with Row-Level Security, synced pins/settings.
- **Phase 3:** Dashboard CPEU progress + personal CPEU log (75 per 5-year cycle, ethics/health-equity check).
- **Phase 4:** News — openFDA food enforcement recalls + PubMed E-utilities, cached, with filters and bookmarks.
- **Phase 5:** CEU opportunity catalog with admin-approved submissions.

---

*Clinical decision support only. Results must be verified against your institution’s protocols and current product labels.*
