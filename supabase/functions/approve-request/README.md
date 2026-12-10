# approve-request (Edge Function)

Lets a signed-in **admin** approve a pending access request. Approving creates the member's account
(already confirmed, no password) and marks the request approved. The app then shows a ready-to-send
welcome message.

## Safety rules built in (and tested in `src/lib/approveRequest.test.ts`)
- Caller must be signed in AND an admin. Non-admins learn nothing about any request.
- The email address comes only from the saved request, never from the caller.
- The request must still be pending. The account is created BEFORE the request is marked approved.
- The master key is supplied by Supabase as an environment variable. You never copy or paste it.

## Deploy (about five minutes, in the Supabase dashboard)
1. In the repo, run `npm run bundle:function` (only needed if `index.ts` or `logic.ts` changed; the bundle is committed).
2. Supabase -> **Edge Functions** -> **Deploy a new function** -> **Via Editor**.
3. Name it exactly `approve-request`.
4. Replace the sample code with the whole contents of `approve-request.bundle.js`. Deploy.
5. Open the function's settings and make sure **Verify JWT** is ON.
6. Test with a throwaway email: submit a request from the sign-in screen, then approve it from Settings -> Review access requests.

Run `supabase/request-access.sql` first if you haven't (it creates the requests table).


## Required: grants for the function

This project has automatic API grants off, so run `supabase/function-grants.sql` once in the SQL Editor. Without it the function can't read profiles and every approval fails with "Only admins can approve requests."
