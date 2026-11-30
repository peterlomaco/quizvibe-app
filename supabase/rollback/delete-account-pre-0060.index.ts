// ─────────────────────────────────────────────────────────────────────
// delete-account — Edge Function som permanent raderar inloggad user.
// Apple App Store Guideline 5.1.1(v) kräver in-app account deletion.
// Verify JWT-toggle MÅSTE vara AV i Dashboard.
// ─────────────────────────────────────────────────────────────────────

import { createClient } from 'jsr:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const userClient = createClient(SUPABASE_URL, ANON_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '');
  if (!token) {
    return json({ error: 'missing_token' }, 401);
  }

  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData?.user) {
    return json({ error: 'invalid_token', message: userError?.message }, 401);
  }
  const userId = userData.user.id;

  if (userData.user.is_anonymous) {
    return json({ error: 'anonymous_account_cannot_delete' }, 400);
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) {
    console.error('[delete-account] admin.deleteUser failed:', deleteError);
    return json({ error: 'delete_failed', message: deleteError.message }, 500);
  }

  return json({ ok: true }, 200);
});

function json(body: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}