import { createClient as createSupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role client for background jobs (the grade-snapshot cron route) that need to
 * write rows for every user, bypassing RLS — never expose this client or its key to the
 * browser. Distinct from src/lib/supabase/{client,server}.ts, which are user-session-scoped
 * and RLS-bound.
 */
export function createServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createSupabaseClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function isServiceClientConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.length && process.env.SUPABASE_SERVICE_ROLE_KEY?.length);
}
