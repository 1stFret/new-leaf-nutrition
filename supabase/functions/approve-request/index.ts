// Supabase Edge Function: approve-request
// Lets a signed-in ADMIN approve a pending access request, which creates the member's account.
//
// The service-role key is supplied by Supabase to the function as an environment variable
// (SUPABASE_SERVICE_ROLE_KEY). It is never in the website, the repo, or any chat.
// Leave "Verify JWT" ON for this function in the Supabase dashboard.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { approveRequest, type CreateResult } from './logic.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply(405, { ok: false, message: 'Use POST.' })

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !anonKey || !serviceKey) return reply(500, { ok: false, message: 'The function isn’t configured.' })

  let requestId: unknown
  try {
    requestId = (await req.json())?.requestId
  } catch {
    requestId = undefined
  }

  // Who is calling? Ask Supabase about the token they sent.
  const authHeader = req.headers.get('Authorization') ?? ''
  const asCaller = createClient(url, anonKey, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } })
  const { data: who } = await asCaller.auth.getUser()

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

  const outcome = await approveRequest(requestId, {
    callerId: who?.user?.id ?? null,

    isAdmin: async (id) => {
      const { data } = await admin.from('profiles').select('role').eq('id', id).maybeSingle()
      return data?.role === 'admin'
    },

    loadRequest: async (id) => {
      const { data } = await admin.from('access_requests').select('id, name, email, status').eq('id', id).maybeSingle()
      return data ?? null
    },

    createAccount: async (email, firstName): Promise<CreateResult> => {
      const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true })
      if (error) {
        const exists = (error as { code?: string }).code === 'email_exists' || /already (been )?registered|already exists/i.test(error.message)
        if (!exists) console.error('createUser failed:', error.message)
        return exists ? { kind: 'exists' } : { kind: 'error' }
      }
      // The new-account trigger has already made the profile. Give it their first name (best effort).
      if (firstName && data.user) await admin.from('profiles').update({ display_name: firstName }).eq('id', data.user.id)
      return { kind: 'created' }
    },

    markApproved: async (id) => {
      const { error } = await admin.from('access_requests').update({ status: 'approved' }).eq('id', id)
      return !error
    },
  })

  return reply(outcome.status, outcome.body)
})
