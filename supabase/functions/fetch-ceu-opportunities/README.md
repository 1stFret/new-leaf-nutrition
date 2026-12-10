# fetch-ceu-opportunities (the CEU "helper")

Fills the CEU opportunities feed. A daily scheduled job calls it; it reads each **switched-on** source's public page and saves bare facts (title, dates, hours, link). It never copies descriptions and never touches member data.

## Good-neighbour rules (built in and tested in `logic.ts` / `robots.ts`)
- Every source starts **OFF**. The admin switches one on from CEU -> Find CEU opportunities.
- At most **one page per source per day**; refuses to run again within 20 hours, whoever calls it.
- Reads `robots.txt` first. If it disallows the page, or cannot be read, nothing is fetched.
- Identifies itself: `NewLeafNutritionBot/1.0 (+contact)`, using your `BOT_CONTACT` secret.
- Only contacts the hosts listed for that source. Max 1.5 MB per page, 10-second timeout, https only.
- If the page layout changes it saves nothing and the status row says "No dated events found".
- Events link back to the source. Hours shown are only what the source lists.

## One-time setup (in the Supabase dashboard)
1. SQL Editor: run `supabase/ceu-opportunities.sql`.
2. Edge Functions -> Secrets: add **`CRON_SECRET`** (a long random string, 32+ characters) and **`BOT_CONTACT`** (an email address or web address where a site owner can reach you).
3. Edge Functions -> Deploy a new function, name it `fetch-ceu-opportunities`, paste `fetch-ceu-opportunities.bundle.js`. Leave **Verify JWT** ON.
4. Schedule it (Integrations -> Cron -> new job, type Edge Function, once a day): method POST, add the header `x-cron-secret` with the same value as `CRON_SECRET`.
5. Only when you are ready (and have heard from the source), switch a source on in the app.

The service-role key is Supabase's own environment variable for the function. It is never in the repo, the website or chat. Do not paste `CRON_SECRET` into chat or code.

Regenerate the paste-in file after any change: `npm run bundle:function`.
