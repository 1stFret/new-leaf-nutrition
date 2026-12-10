# Phase 2 setup: accounts (do these once, in order)

All of these happen in your Supabase dashboard. Nothing here needs a secret key.

1. **Turn off public sign-up.** Authentication -> Sign In / Providers -> turn OFF "Allow new users to sign up". (Email provider stays ON.)
2. **Set the site address.** Authentication -> URL Configuration:
   - Site URL: your live workers.dev address.
   - Redirect URLs: add the live address and your preview address with a wildcard.
3. **Make the email contain a code.** Authentication -> Email Templates -> **Magic Link**. Replace the body with a short message containing `{{ .Token }}`, for example:
   `Your New Leaf sign-in code is: {{ .Token }}`
4. **Create the database tables.** SQL Editor -> New query -> paste all of `phase2-auth.sql` -> Run.
5. **Add accounts.** Authentication -> Users -> Add user -> **Create new user**. Enter the email, leave the password blank if allowed (or set any long random one; it is never used), and **tick "Auto Confirm User"**. Do this for yourself, then for each dietitian.
6. **Make yourself admin.** SQL Editor -> run the commented `update public.profiles ...` statement at the bottom of `phase2-auth.sql`, with your email filled in.
7. **Cloudflare build variables.** `VITE_SUPABASE_URL` (base address, no `/rest/v1/`) and `VITE_SUPABASE_ANON_KEY` (publishable key) under Settings -> Build -> Variables and secrets.

Note: Supabase's built-in email sender is limited to a few messages per hour and is meant for testing. If codes are slow or blocked, add a custom SMTP sender (Authentication -> Emails -> SMTP Settings).

# CEU opportunities setup (optional feed)

1. SQL Editor: run `ceu-opportunities.sql` once.
2. For the automatic helper, follow `functions/fetch-ceu-opportunities/README.md`. Every automatic source starts off. You can use the feed with hand-added listings alone.
