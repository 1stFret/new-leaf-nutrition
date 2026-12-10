# New Leaf Nutrition — working rules

These rules apply to every session (human or AI) working in this repo.

## Deploy safety
- `main` is the LIVE site. Cloudflare deploys every push to `main` automatically.
- **Never commit or push to `main` directly.** Do all work on a new branch named for the change (e.g. `titration-day1-total`).
- Push the branch so Cloudflare builds a **preview URL**; share that link for testing.
- Merge to `main` **only** when the owner explicitly says "ship it", "merge", or "merge to main". "Build and preview" never means merge.
- If unsure what a step will change on the live site, ask first.

## Before pushing any branch
1. `npm test` — all tests pass.
2. `npm run build` — zero TypeScript or build errors.
3. Check the changed screens at phone (iPhone-size) and laptop widths.

## Clinical code
- Calculator math lives in `src/lib/calculators.ts` as pure functions with tests in `src/lib/calculators.test.ts`. Add or update tests for any math change, including a worked example.
- Reference values (formulas, thickeners, defaults) live in `src/lib/clinicalData.ts` with a source and "checked" date. Never invent clinical values; cite the source.
- Show the worked math ("Show the math") for every result — the primary user has dyscalculia.

## Privacy (non-negotiable)
- Calculator inputs stay in React state only. Never write them to a server, localStorage, sessionStorage, IndexedDB, cookies, URLs or analytics.
- No patient identifiers (names, DOB, MRN, dates, free-text patient notes) anywhere.
- Only Settings preferences (no patient data) may be saved on the device.
- Exception (approved by the owner): the Supabase auth session token (storage key `newleaf.auth.v1`) may be stored on the device so members stay signed in. It identifies the account only. Calculator inputs may still never be stored.
- Auth uses emailed one-time codes only (no tokens in URLs). Public sign-up stays OFF. Accounts are created either by an admin in Supabase or by the admin-only `approve-request` Edge Function (supabase/functions/approve-request). The service-role key exists only as that function's Supabase-provided environment variable, never in frontend code, the repo or chat. The function takes the email from the saved request, never from the caller, and its decision logic (logic.ts) must keep its tests.
- Every route except `/signin` and `/request-access` requires a signed-in session.
- The access-request form stores only an applicant's name, email and type (no patient information, no free-text box). Only admins can read requests; delete them when handled. Accounts are still created by hand in Supabase.
- CEU data (cycle dates, entry titles, providers, dates, hours) is the member's own professional record, not patient data, so dates are allowed there and only there. It is stored in Supabase under row-level security so each member sees only their own rows. There are no admin rules on it by design. Titles and providers must never contain patient information, and the CEU screens must keep saying so.
- CEU opportunities are public listings (title, provider, date, hours, link), not member data. Members read them; only an admin can add, hide, delete or switch a source on. Links shown must be plain `https` links. "Log this" hands only title, provider, hours and the ethics tag to the member's own CEU form.
- The CEU helper (supabase/functions/fetch-ceu-opportunities) must stay a good neighbour: every source OFF until the owner switches it on, one page per source per day, robots.txt honoured, an honest user-agent with a contact, facts only (never descriptions), hosts allow-listed, and its tests (robots, parser, run rules) kept. Its secrets (`CRON_SECRET`, `BOT_CONTACT`) live only in Supabase, never in the repo or chat. Do not switch on or add a source without the owner saying so.
- Never put a Supabase service_role key or any secret in frontend code.
